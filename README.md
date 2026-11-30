# App Store Screenshot Preflight

A free browser tool for checking finished App Store screenshots before uploading them. It reads PNG and JPEG files locally.

## Run it

1. Download the repository and open `index.html` in a current browser. All the source files should be in the same folder.
2. Select the iPhone or iPad target slots you intend to upload. Choose one locale’s screenshots, choose a folder, or drop image files onto the page.
3. Review file dimensions, slot matches, PNG alpha or transparency, and missing target sets. The report also flags more than 10 files matching one slot.
4. Use **Compare with previous files** to flag exact byte-for-byte copies, including renamed files. Use **Try sample files** to see both a draft release and its corrected version.

The checker covers the iPhone slots and the iPad 13-inch slot in [Apple’s screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/), including both orientations of the iPhone Duo displays. It matches pixel dimensions as stored in each file. The tool checks the files and targets you choose. App Store Connect handles final submission, localization, scaling, and review.

Files stay on your device, and the tool has no remote dependencies. Comparison uses the browser’s built-in cryptography, available when opened directly from disk or served over HTTPS or localhost.

Built by [Arora Builds](https://x.com/arorabuilds). MIT licensed.
