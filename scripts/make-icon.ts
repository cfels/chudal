import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";

// Renders src/assets/Logo.svg into a multi-size Windows icon. Run with
// `bun run icon` after changing the logo.
const root = join(import.meta.dir, "..");
const source = join(root, "src", "assets", "Logo.svg");
const target = join(root, "src", "assets", "chudal.ico");
const sizes = [256, 128, 64, 48, 32, 16] as const;

const svg = await readFile(source, "utf8");
const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/i, "").replace(/<\/svg>\s*$/i, "");

// Square canvas (349x349) with the 349x309 artwork centred in it.
const wrapper = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="349" height="349" viewBox="0 0 349 349">
<svg x="0" y="0" width="349" height="349" viewBox="0 0 349 309" preserveAspectRatio="xMidYMid meet">${inner}</svg>
</svg>`;

const images = sizes.map(size => new Resvg(wrapper, { fitTo: { mode: "width", value: size } }).render().asPng());

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(images.length, 4);

const entries = Buffer.alloc(16 * images.length);
let offset = 6 + entries.length;
images.forEach((png, index) => {
    const entry = entries.subarray(index * 16, index * 16 + 16);
    const size = sizes[index]!;
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // width
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
    entry.writeUInt8(0, 2); // palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
});

await writeFile(target, Buffer.concat([header, entries, ...images]));
console.log(`wrote ${target} (${sizes.join(", ")}px)`);
