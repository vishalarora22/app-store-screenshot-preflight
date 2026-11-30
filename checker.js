"use strict";

// Apple screenshot specifications, checked November 30, 2026.
const slots = [
  { id: "iphone-medium", label: "iPhone · Dynamic Island medium", sizes: [[1179, 2556], [1206, 2622]] },
  { id: "iphone-large", label: "iPhone · Dynamic Island large", sizes: [[1260, 2736], [1290, 2796], [1320, 2868]] },
  { id: "duo-outer", label: "iPhone Duo · outer", sizes: [[1398, 2034]] },
  { id: "duo-inner", label: "iPhone Duo · inner", sizes: [[2007, 2853]] },
  { id: "ipad", label: "iPad · 13-inch", sizes: [[2064, 2752], [2048, 2732]] },
  { id: "face-id-large", label: "iPhone · Face ID large", sizes: [[1284, 2778], [1242, 2688]] },
  { id: "face-id-medium", label: "iPhone · Face ID medium", sizes: [[1170, 2532], [1125, 2436], [1080, 2340]] },
  { id: "home-large", label: "iPhone · Home button large", sizes: [[1242, 2208]] },
  { id: "home-medium", label: "iPhone · Home button medium", sizes: [[750, 1334]] },
  { id: "home-4", label: "iPhone · Home button 4-inch", sizes: [[640, 1096], [640, 1136], [600, 1136]] },
  { id: "home-35", label: "iPhone · Home button 3.5-inch", sizes: [[640, 920], [640, 960], [600, 960]] }
];

function matchingSlot(width, height) {
  const short = Math.min(width, height);
  const long = Math.max(width, height);
  return slots.find(slot => slot.sizes.some(([w, h]) => w === short && h === long));
}

function readImageHeader(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte)) {
    if (bytes.length < 33 || view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) {
      throw new Error("Invalid PNG header");
    }
    const width = view.getUint32(16);
    const height = view.getUint32(20);
    let alpha = bytes[25] === 4 || bytes[25] === 6;
    for (let offset = 33; offset + 12 <= bytes.length;) {
      const length = view.getUint32(offset);
      const type = view.getUint32(offset + 4);
      if (offset + length + 12 > bytes.length) throw new Error("Truncated PNG");
      if (type === 0x74524e53) alpha = true; // tRNS, including indexed PNGs.
      if (type === 0x49444154) break; // Transparency must precede the first IDAT.
      offset += length + 12;
    }
    return { format: "PNG", width, height, alpha };
  }
  if (bytes[0] !== 255 || bytes[1] !== 216) throw new Error("Choose a PNG or JPEG file");

  const frameMarkers = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf];
  for (let offset = 2; offset + 3 < bytes.length;) {
    if (bytes[offset++] !== 255) break;
    while (bytes[offset] === 255) offset++;
    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9 || offset + 2 > bytes.length) break;
    const length = view.getUint16(offset);
    if (length < 2 || offset + length > bytes.length) break;
    if (frameMarkers.includes(marker) && length >= 8) {
      const height = view.getUint16(offset + 3);
      const width = view.getUint16(offset + 5);
      return { format: "JPEG", width, height, alpha: false };
    }
    offset += length;
  }
  throw new Error("Invalid JPEG header");
}

function summarize(rows, required) {
  const present = new Map();
  const valid = new Set();
  for (const row of rows) {
    if (!row.slot) continue;
    present.set(row.slot.id, (present.get(row.slot.id) || 0) + 1);
    if (!row.issues.length) valid.add(row.slot.id);
  }
  const missing = required.filter(slot => !valid.has(slot.id));
  const oversized = slots.filter(slot => present.get(slot.id) > 10);
  return { missing, oversized, passed: rows.filter(row => !row.issues.length).length };
}

const preflight = { slots, matchingSlot, readImageHeader, summarize };
if (typeof module === "object") module.exports = preflight;
