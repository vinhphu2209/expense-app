// Regenerates every app icon from public/icons/icon.svg.
// Usage: pnpm exec node scripts/generate-icons.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const root = new URL("../", import.meta.url);
const source = readFileSync(new URL("public/icons/icon.svg", root));

const PNG_ICONS = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  // Same drawing: it already fits the maskable safe zone (a circle of 40% of the width).
  { file: "icon-maskable-512.png", size: 512 },
  { file: "apple-touch-icon.png", size: 180 },
];
const FAVICON_SIZES = [16, 32, 48];
const FAVICON_CORNER = 0.225;

/** Rendered large, then scaled down, so small sizes stay smooth. */
function render(size) {
  return sharp(source, { density: 144 }).resize(size, size);
}

/** Browser tabs do not round the corners, so the favicon brings its own. */
async function renderFavicon(size) {
  const mask = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * FAVICON_CORNER}"/></svg>`;
  return render(size)
    .ensureAlpha()
    .composite([{ input: Buffer.from(mask), blend: "dest-in" }])
    .png()
    .toBuffer();
}

/** An ICO file is a 6-byte header, a 16-byte entry per image, then the PNG data. */
function toIco(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  let offset = header.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });

  return Buffer.concat([header, ...images.map(({ data }) => data)]);
}

for (const { file, size } of PNG_ICONS) {
  // iOS paints transparent pixels black, so the PNGs have no alpha channel.
  await render(size)
    .removeAlpha()
    .png()
    .toFile(fileURLToPath(new URL(`public/icons/${file}`, root)));
}

const favicons = await Promise.all(
  FAVICON_SIZES.map(async (size) => ({ size, data: await renderFavicon(size) })),
);
writeFileSync(new URL("src/app/favicon.ico", root), toIco(favicons));
