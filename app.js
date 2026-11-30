"use strict";

(() => {
  const get = id => document.getElementById(id);
  const targetList = get("targets");
  const report = get("report");
  const status = get("status");
  const { slots, matchingSlot, readImageHeader, summarize } = preflight;
  let rows = [];
  let previous = new Map();
  let inspection = 0;
  let comparison = 0;
  let sampleStage = "";

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  for (const slot of slots) {
    const label = element("label", "", "target");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = slot.id;
    input.checked = slot.id === "iphone-medium";
    const caption = element("span", slot.label);
    if (slot.id.startsWith("duo-")) {
      caption.append(element("small", slot.sizes[0].join(" × ") + " px"));
    }
    label.append(input, caption);
    targetList.append(label);
  }

  function chosenSlots() {
    const chosen = new Set([...targetList.querySelectorAll(":checked")].map(input => input.value));
    return slots.filter(slot => chosen.has(slot.id));
  }

  function render() {
    report.hidden = rows.length === 0;
    if (!rows.length) return;
    const { missing, oversized, passed } = summarize(rows, chosenSlots());
    const failures = rows.length - passed;
    get("summary").textContent =
      `${rows.length} checked · ${passed} pass · ${failures} need fixes · ${missing.length} target sets missing`;
    get("fixed-sample").hidden = sampleStage !== "before";

    const setIssues = get("set-issues");
    setIssues.replaceChildren(
      ...missing.map(slot => element("li", `Missing a valid screenshot for ${slot.label}.`)),
      ...oversized.map(slot => element("li", `${slot.label} has more than 10 screenshots.`))
    );
    setIssues.hidden = !setIssues.childElementCount;

    get("file-results").replaceChildren(...rows.map(row => {
      const tr = document.createElement("tr");
      const name = element("td", row.name);
      const size = element("td", row.width ? `${row.width} × ${row.height}` : "—");
      const slot = element("td", row.slot?.label || "—");
      const result = element("td");
      const label = row.issues.length ? row.issues.join(". ") : "Pass";
      result.append(element("strong", label, row.issues.length ? "fail" : "pass"));
      if (row.hash && previous.has(row.hash)) {
        const oldName = previous.get(row.hash);
        result.append(element("small", `Matches previous file ${oldName}`, "review-hint"));
      }
      tr.append(name, size, slot, result);
      return tr;
    }));
  }

  async function hash(buffer) {
    if (!globalThis.crypto?.subtle) return "";
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
  }

  async function inspect(file) {
    const name = file.webkitRelativePath || file.name;
    const issues = [];
    try {
      const buffer = await file.arrayBuffer();
      const { format, width, height, alpha } = readImageHeader(buffer);
      const slot = matchingSlot(width, height);
      if (!slot) issues.push("Size does not match a supported slot");
      if (alpha) issues.push("PNG contains an alpha channel or transparency");
      try {
        const bitmap = await createImageBitmap(file);
        bitmap.close();
      } catch {
        issues.push("Image cannot be decoded");
      }
      if ((format === "PNG" && !/\.png$/i.test(name)) ||
          (format === "JPEG" && !/\.jpe?g$/i.test(name))) {
        issues.push(`Use the correct file extension for ${format}`);
      }
      return { name, width, height, slot, issues, hash: await hash(buffer) };
    } catch (error) {
      return { name, issues: [error.message || "Could not read this file"] };
    }
  }

  async function checkFiles(files, stage = "") {
    const selected = [...files].filter(file => !file.name.startsWith("."));
    if (!selected.length) return;
    const run = ++inspection;
    sampleStage = stage;
    rows = [];
    status.textContent = "Checking files…";
    report.hidden = true;
    const checked = [];
    for (const file of selected) {
      checked.push(await inspect(file));
      if (run !== inspection) return;
    }
    rows = checked;
    render();
    status.textContent = "Screenshot checks complete.";
  }

  async function compareFiles(files) {
    if (!files.length) return;
    const run = ++comparison;
    previous = new Map();
    get("clear-previous").hidden = false;
    get("previous-label").textContent = "Reading previous files…";
    if (!globalThis.crypto?.subtle) {
      get("previous-label").textContent = "Open this page as a local file or over HTTPS to compare previous files.";
      render();
      return;
    }
    const hashes = new Map();
    let unreadable = 0;
    for (const file of files) {
      try {
        hashes.set(await hash(await file.arrayBuffer()), file.name);
      } catch {
        unreadable++;
      }
      if (run !== comparison) return;
    }
    previous = hashes;
    const read = files.length - unreadable;
    const skipped = unreadable ? ` · ${unreadable} could not be read` : "";
    get("previous-label").textContent = `${read} previous ${read === 1 ? "file" : "files"}${skipped}`;
    render();
  }

  function choose(button, input, process) {
    get(button).addEventListener("click", () => get(input).click());
    get(input).addEventListener("change", event => {
      process([...event.target.files]);
      event.target.value = "";
    });
  }

  choose("choose-files", "files", checkFiles);
  choose("choose-folder", "folder", checkFiles);
  choose("choose-previous", "previous", compareFiles);
  get("clear-previous").addEventListener("click", () => {
    comparison++;
    previous = new Map();
    get("previous-label").textContent = "";
    get("clear-previous").hidden = true;
    render();
  });
  targetList.addEventListener("change", render);

  const zone = get("drop-zone");
  zone.addEventListener("dragover", event => {
    event.preventDefault();
    zone.classList.add("dragging");
  });
  zone.addEventListener("dragleave", event => {
    if (!zone.contains(event.relatedTarget)) zone.classList.remove("dragging");
  });
  zone.addEventListener("drop", event => {
    event.preventDefault();
    zone.classList.remove("dragging");
    if (!event.dataTransfer.files.length) {
      status.textContent = "Drop image files or use Choose folder.";
      return;
    }
    checkFiles(event.dataTransfer.files);
  });

  function sampleFile(name, width, height, alpha = false) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha });
    const inset = Math.round(width * .09);
    ctx.fillStyle = "#edf3fb";
    ctx.fillRect(inset, inset, width - 2 * inset, height - 2 * inset);
    ctx.fillStyle = "#1e5197";
    ctx.fillRect(inset, inset, width - 2 * inset, inset);
    ctx.fillStyle = "#152744";
    ctx.font = `700 ${Math.round(width * .075)}px system-ui`;
    ctx.fillText("Trail Log", inset * 2, inset * 3.5);
    ctx.font = `${Math.round(width * .035)}px system-ui`;
    ctx.fillText("Your hikes this month", inset * 2, inset * 4.5);
    for (let row = 0; row < 4; row++) {
      ctx.fillStyle = ["#a6c4ed", "#729ccc", "#446ea6", "#1e5197"][row];
      ctx.fillRect(inset * 2, inset * (6 + row), (width - 4 * inset) * (.4 + row * .16), inset * .46);
    }
    return new Promise((resolve, reject) => canvas.toBlob(blob => {
      if (!blob) {
        reject(new Error("Could not create a sample image"));
        return;
      }
      resolve(new File([blob], name, { type: "image/png" }));
    }, "image/png"));
  }

  async function loadSample(corrected) {
    const run = ++inspection;
    rows = [];
    status.textContent = "Preparing sample files…";
    report.hidden = true;
    try {
      const tasks = [
        sampleFile("duo-outer.png", 1398, 2034),
        corrected
          ? sampleFile("duo-inner.png", 2007, 2853)
          : sampleFile("duo-inner-wrong-size.png", 1400, 2100)
      ];
      if (!corrected) tasks.push(sampleFile("duo-outer-alpha.png", 1398, 2034, true));
      const files = await Promise.all(tasks);
      if (run !== inspection) return;
      for (const input of targetList.querySelectorAll("input")) {
        input.checked = input.value.startsWith("duo-");
      }
      await checkFiles(files, corrected ? "after" : "before");
    } catch (error) {
      if (run === inspection) status.textContent = error.message;
    }
  }

  get("sample").addEventListener("click", () => loadSample(false));
  get("fixed-sample").addEventListener("click", () => loadSample(true));
})();
