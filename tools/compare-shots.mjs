// Compares two sets of captures taken by check-site.mjs --shots, and says, per language and width, how many pixels
// differ outside one region of the page: the certifications section by default, or the one --region names.
//
//   node compare-shots.mjs <before-dir> <after-dir> [--region certifications|fino] [--diff <dir>]
//
// Each pair is compared in two bands: from the top of the page to where the region starts, and everything below the
// region, aligned at its bottom edge (what is below only moved by however much the region grew or shrank). When the
// before captures recorded the region too (layout.json's `regions`), each side is cut at its own edges; when they did
// not (the region is new, like the certifications section was), the region is taken as added: the band below starts
// where the region starts in the before capture. A pixel differs when any channel differs. With --diff, each band that
// differs is written as a PNG with the differing pixels in magenta.
//
// Blind spots: the region itself (that is what changed, and it is looked at, not compared); two regions that both
// changed (only the one named is left out); a layout.json without the region named reads as a region that was added.
// And it counts pixels, not meaning: when the region's height changes by a fraction of a pixel (layout.json keeps the
// exact edges), everything below sits at another subpixel offset and its text antialiases differently, so the band
// below differs with nothing moved; and two captures of the same tree can differ in the antialiasing of large text.
// Look at the --diff images before reading a count as a change.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const [beforeDir, afterDir] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const DIFF = flag('--diff');
const REGION = flag('--region') ?? 'certifications';
if (!beforeDir || !afterDir) {
  console.error('usage: node compare-shots.mjs <before-dir> <after-dir> [--region certifications|fino] [--diff <dir>]');
  process.exit(2);
}
const readLayout = (dir) => {
  const file = path.join(dir, 'layout.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
};
const before = readLayout(beforeDir);
const after = readLayout(afterDir);

/** Where the region is in one capture's layout, or null when that layout did not record it. */
function region(layout) {
  const r = layout?.regions?.[REGION];
  if (r) return r;
  if (REGION === 'certifications' && layout?.certTop != null) return { top: layout.certTop, bottom: layout.certBottom };
  return null;
}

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
  const rb = region(layout);
  const ra = region(before[key]);
  const top = Math.floor(rb?.top ?? b.height);
  const bottom = Math.floor(rb?.bottom ?? b.height);
  // Below the region: from its bottom edge on each side when both recorded it; when only the after did, the region was
  // added, and what was at its top before is at its bottom now.
  const aBelow = ra ? Math.floor(ra.bottom) : top;
  const h = Math.min(a.height - aBelow, b.height - bottom);
  const lengthsAgree = a.height - aBelow === b.height - bottom;
  const above = await band(a, 0, b, 0, Math.min(ra ? Math.floor(ra.top) : top, top, a.height), `${key}-above`);
  const below = h > 0 ? await band(a, aBelow, b, bottom, h, `${key}-below`) : { diff: 0, total: 0 };
  // Content below that is longer or shorter on one side is a difference too, not something to leave uncompared.
  const extra = lengthsAgree ? 0 : Math.abs((a.height - aBelow) - (b.height - bottom)) * Math.min(a.width, b.width);
  differs += above.diff + below.diff + extra;
  console.log(`${key}: before ${a.width}×${a.height}, after ${b.width}×${b.height} (${REGION} ${top}–${bottom}`
    + `${ra ? `, before ${Math.floor(ra.top)}–${Math.floor(ra.bottom)}` : ', added'}); `
    + `above ${above.diff} of ${above.total} px differ, below ${below.diff} of ${below.total} px differ`
    + `${lengthsAgree ? '' : `, and the page below the ${REGION} is ${a.height - aBelow} px before, ${b.height - bottom} after`}`);
}
console.log(differs ? `\n${differs} pixel(s) differ outside the ${REGION}` : `\nidentical outside the ${REGION}`);
process.exitCode = differs ? 1 : 0;
