// Compares two sets of captures taken by check-site.mjs --shots, and says, per language and width, how many pixels
// differ outside the certifications section.
//
//   node compare-shots.mjs <before-dir> <after-dir> [--diff <dir>]
//
// The after captures carry the certifications section; the before ones may not. Each pair is compared in two bands:
// from the top of the page to where the section starts in the after capture, and, aligned at the bottom, everything
// below the section (which only moved down by the section's height). A pixel differs when any channel differs. With
// --diff, each band that differs is written as a PNG with the differing pixels in magenta.
//
// Blind spots: the section itself (that is what changed, and it is looked at, not compared); a page whose before
// capture already had a certifications section reads its own bands, not the old page's.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [beforeDir, afterDir] = process.argv.slice(2);
const i = process.argv.indexOf('--diff');
const DIFF = i >= 0 ? process.argv[i + 1] : null;
if (!beforeDir || !afterDir) {
  console.error('usage: node compare-shots.mjs <before-dir> <after-dir> [--diff <dir>]');
  process.exit(2);
}
const after = JSON.parse(fs.readFileSync(path.join(afterDir, 'layout.json'), 'utf8'));

async function rgba(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Pixels that differ between rows [aTop, aTop+h) of a and [bTop, bTop+h) of b, over the narrower width. */
async function band(a, aTop, b, bTop, h, name) {
  const w = Math.min(a.width, b.width);
  let diff = 0;
  const out = DIFF ? Buffer.alloc(w * h * 4) : null;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ia = ((aTop + y) * a.width + x) * 4;
      const ib = ((bTop + y) * b.width + x) * 4;
      const same = a.data[ia] === b.data[ib] && a.data[ia + 1] === b.data[ib + 1] && a.data[ia + 2] === b.data[ib + 2];
      if (!same) diff++;
      if (out) {
        const o = (y * w + x) * 4;
        out[o] = same ? b.data[ib] >> 2 : 255;
        out[o + 1] = same ? b.data[ib + 1] >> 2 : 0;
        out[o + 2] = same ? b.data[ib + 2] >> 2 : 255;
        out[o + 3] = 255;
      }
    }
  }
  if (out && diff) {
    fs.mkdirSync(DIFF, { recursive: true });
    await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIFF, `${name}.png`));
  }
  return { diff, total: w * h };
}

let differs = 0;
for (const [key, layout] of Object.entries(after)) {
  const a = await rgba(path.join(beforeDir, `${key}.png`));
  const b = await rgba(path.join(afterDir, `${key}.png`));
  const top = Math.floor(layout.certTop ?? b.height);
  const tail = Math.floor(layout.certBottom ?? b.height);
  // The section adds its own height plus one gap of the column it sits in: what was at row `top` before is at
  // `top + shift` after, and everything below it only moved down by `shift`.
  const shift = b.height - a.height;
  const above = await band(a, 0, b, 0, Math.min(top, a.height), `${key}-above`);
  const h = a.height - top;
  const below = h > 0 && shift >= 0 ? await band(a, top, b, top + shift, h, `${key}-below`) : { diff: 0, total: 0 };
  differs += above.diff + below.diff;
  console.log(`${key}: before ${a.width}×${a.height}, after ${b.width}×${b.height} (section ${top}–${tail}, +${shift} px); `
    + `above ${above.diff} of ${above.total} px differ, below ${below.diff} of ${below.total} px differ`);
}
console.log(differs ? `\n${differs} pixel(s) differ outside the section` : '\nidentical outside the section');
process.exitCode = differs ? 1 : 0;
