// Copyright (c) 2026 Connascent. MIT licence: see LICENSE.
// Builds the extension icons from the Connascent vector logo (transparent background).
// Needs sharp, which this repo does not install. Run it with Node or Bun from a folder where
// sharp is installed (for example a scratch folder after `npm install sharp`):
//   node <this repo>/scripts/make-icons.js <logo.svg> <this repo>/icons <this repo>/store-icon-128.png
// Then copy icons/icon{16,32,48,128}.png into standalone-extension/icons/.
// Resolve sharp from the current folder, so the script can live in this repo without it.
const sharp = require(require.resolve('sharp', { paths: [process.cwd()] }));
const path = require('path');
const [src, outDir, storePath] = process.argv.slice(2);
const T = { r: 0, g: 0, b: 0, alpha: 0 };
// Render the vector mark large, trim to its artwork, then fit it into a square with the given padding.
async function render(size, pad) {
  const inner = size - pad * 2;
  const big = await sharp(src, { density: 1200 }).resize(2048, 2048, { fit: 'contain', background: T }).png().toBuffer();
  const trimmed = await sharp(big).trim().png().toBuffer();
  const art = await sharp(trimmed).resize(inner, inner, { fit: 'contain', background: T, kernel: 'lanczos3' }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: T } })
    .composite([{ input: art, left: pad, top: pad }]).png({ compressionLevel: 9 }).toBuffer();
}
async function main() {
  const pads = { 16: 0, 32: 1, 48: 2, 128: 6 };
  for (const [s, p] of Object.entries(pads)) {
    const buf = await render(+s, p);
    await sharp(buf).toFile(path.join(outDir, `icon${s}.png`));
    console.log('wrote', `icon${s}.png`, (await sharp(buf).metadata()).width);
  }
  // Store icon: 96x96 artwork centred in a 128x128 transparent canvas (16px padding), per Chrome Web Store guidance.
  await sharp(await render(128, 16)).toFile(storePath);
  console.log('wrote', storePath);
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
