// Checks the served site the way a crawler and a visitor without a session see it, and exits 1 naming every
// assertion that fails.
//
//   node check-site.mjs [--url <base>] [--shots <dir>]
//
// --url is the base the site is served at: a local server before publishing (`node serve.mjs`, then
// http://localhost:8000/), the published site after. It defaults to the site's address in ../src/site.json, the one
// place that address is written. --shots writes a full-page capture per language and width (1440×900, 390×844) to
// <dir>, as <lang>-<width>.png, with reduced motion (so an animation shows its still) and after scrolling the page
// through so lazy images are in it; the Fino card alone, as fino-<lang>-<width>.png; the viewer open on the second
// image, as viewer-<lang>-<width>.png; and layout.json with each page's height and where the certifications section
// and the Fino card start and end, which compare-shots.mjs reads.
//
// The pages are / (English) and /es/ (Spanish). Their markup is read twice: as raw HTML (fetch), and in Chromium with
// JavaScript disabled, which is what a crawler reads before it runs any script. The visitor's behaviour is read in
// Chromium with JavaScript on. Every browser context aborts the requests to cloudflareinsights.com, so a run of this
// check is never counted as a visit.
//
//   robots-txt              /robots.txt answers 200, disallows nothing and names the sitemap at the site's address
//   sitemap                 /sitemap.xml answers 200 and its <loc>s are exactly the two pages
//   page-identity           each page: <html lang> is its language, its canonical is itself, its hreflang links (en,
//                           es, x-default → en) are the same on both pages, and its title and description are the ones
//                           of its language
//   h1-name                 each page has exactly one <h1>, and it contains «Jesús Murúa»
//   json-ld-person          each page's JSON-LD parses, and its Person has the name, the site's address and exactly the
//                           LinkedIn and GitHub links of site.json in sameAs
//   site-name               the JSON-LD of / holds exactly one WebSite node, whose name is the person's name of site.json,
//                           whose url is the site's address and whose alternateName holds the person's unaccented name of
//                           site.json and the host of that address; /es/ holds no WebSite node (search engines read it
//                           only on the home page); both pages carry og:site_name with that same name
//   search-icon             each page declares at least one <link rel="icon"> to a PNG that answers 200 as image/png when
//                           asked with Googlebot-Image's user agent, whose real dimensions (read from the file, not the
//                           attribute) are square and a multiple of 48, and whose sizes says those same dimensions; and
//                           every icon the page declares (icon and apple-touch-icon) answers 200
//   es-raw-html             with JavaScript off, /es/ shows every Spanish string of src/es.json (an alt key's string as an
//                           alt attribute) and not the English lead
//   certification-links     each page links exactly 11 credentials inside #certifications, the same on both, and each
//                           answers 200 without a session
//   analytics-beacon        each page loads the Cloudflare beacon exactly once, as a module, with the token of
//                           site.json; no source file other than site.json writes that token
//   generated-fresh         the files tools/build.mjs generates are on disk exactly as it renders them from src/
//   one-site-address        no absolute URL on a site host differs from the site's address, in the served pages,
//                           robots.txt and sitemap.xml; and no source file but site.json writes that address
//   google-verification     the Search Console file named in site.json answers 200 with its one line
//   language-choice         a first visit to / with a Spanish browser lands on /es/; an English browser stays on /;
//                           a saved choice of English stays on /; /es/ never sends anyone to /; the EN and ES links
//                           are links, and the choice they make is kept on the next visit to /
//   template-not-indexable  src/index.html, which GitHub Pages also serves, asks not to be indexed
//   fino-gallery            on each page the Fino card (the article.card titled «Fino») holds exactly 3 product images
//                           (every <img> but its icon), exactly 1 of them with an animation (data-animated-src); each
//                           has an alt that is its language's copy of its data-i18n-alt key and differs from the other
//                           page's, numeric width and height, loading="lazy" and decoding="async"; every file it serves
//                           without a script (src, each srcset candidate, each <source>) is a still that answers 200
//                           within 100 KB, and the animation is an animated WebP that answers 200 within its measured
//                           1,414,952 bytes; each image is a link to its whole file (its widest candidate), never to an
//                           animation. In Chromium: (1) the first load of each page, at 1440 and at 390, without
//                           scrolling, downloads no animation and no file only the viewer shows; (2) scrolled to the
//                           image with motion allowed, the animation downloads and the image shows it; (3) scrolled
//                           through with reduced motion, every product image loads and no animation downloads; (4) at
//                           390 the images are one strip ([data-gallery]) that scrolls sideways with mandatory x snap,
//                           every slide snaps, its counter reads 1 at the start and 3 at the end, the strip is as tall
//                           as the slide in view (±2 px) on the first and on the last, and the page is never wider than
//                           the window; at 1440 there is no strip and no counter; (5) at 1440 a click on each
//                           image opens dialog[data-viewer] with its link's file (the animation instead when motion is
//                           allowed) and the same alt, → and «next» reach the third, ← comes back, Esc and «close» close
//                           it and the focus returns to the image's link; with reduced motion the viewer never shows or
//                           downloads the animation
//
// It also prints the weight of / twice (bytes on the wire: encoded bodies plus response headers, at 1440 in English):
// every response of the first load, and every response once the page has been scrolled to the bottom, which adds what
// loads lazily. Those lines are measurements, not assertions; neither counts the analytics beacon, which every
// context aborts, nor what a browser at another width or density would pick from a srcset.
//
// Blind spots: how Google ranks or renders the pages (this reads what it would read, not what it decides); the
// credential pages are fetched with a browser's user agent and only their status is read, not their content; the
// look of the site is compared by compare-shots.mjs, not here; generated-fresh and the source scans read the working
// tree, not the served copy. fino-gallery does not judge what an image shows or whether its alt describes it (that is
// the captures and a person's eyes), recognizes only WebP animation (an animated GIF or PNG would pass as a still),
// weighs files as the server sends them (uncompressed on the local server), reads which srcset candidate Chromium
// picks only at density 1, reads (2), (3) and (5) only at 1440 and the strip only by scrolling it with a script (not
// with a finger), does not see a browser without IntersectionObserver or <dialog> (it keeps the still, and the link
// opens the file), does not judge the viewer's look or a screen reader's reading of it, and finds the card by its
// title, so a card renamed away from «Fino» reads as missing. site-name reads what the pages declare, not the name
// Google decides to show (it may still pick another), and only JSON-LD in script tags, not microdata or RDFa.
// search-icon reads only PNG icons (an ICO, GIF or JPEG icon Google would accept does not count), does not judge what
// the icon draws or that it matches favicon.svg, sends Googlebot-Image's user agent but not from Google's addresses (a
// server that answers Google by its IP is not seen), and does not read /favicon.ico, which no page declares.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const failures = [];
const passes = [];
const record = (name, where, ok, detail) => {
  const line = `${name} [${where}]${detail ? ` — ${detail}` : ''}`;
  (ok ? passes : failures).push(line);
};

const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'site.json'), 'utf8'));
const SITE = CONFIG.url;
const BASE = flag('--url') ?? SITE;
const SHOTS = flag('--shots');
const PAGES = [{ lang: 'en', path: '/' }, { lang: 'es', path: '/es/' }];
const VIEWPORTS = { 1440: { width: 1440, height: 900 }, 390: { width: 390, height: 844 } };
const LOCALES = { en: 'en-US', es: 'es-MX' };
// The credentials the certifications section links: HackerRank 1, Talently 6, Platzi 4.
const CERTIFICATION_LINKS = 11;
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const BEACON = 'static.cloudflareinsights.com/beacon.min.js';
const NAME = CONFIG.person.name;
// The Fino card's gallery: three screens of the product, each file at most STILL_CEILING, except the one animation.
const GALLERY_IMAGES = 3;
const STILL_CEILING = 100 * 1024;
// The restaurant animation copied from the GitHub profile (760×475, 176 frames) weighs this, measured on 2026-12-05.
// It is the only file allowed past STILL_CEILING, and only as a data-animated-src that main.js loads once the image is
// seen by a visitor who allows motion; a heavier file is another file, red until someone measures it and writes down why.
const ANIMATED_CEILING = 1_414_952;
// The agent Google's image crawler sends when it fetches the icon a search result shows.
const GOOGLEBOT_IMAGE_UA = 'Googlebot-Image/1.0';
// Google asks for a square icon and recommends a side that is a multiple of 48 px.
const ICON_STEP = 48;

const served = (p) => new URL(p.replace(/^\//, ''), BASE).href;
const canonicalOf = (p) => new URL(p.replace(/^\//, ''), SITE).href;

/** GET `url` without a session; never throws: a network error is status 0 with its message as the text. */
async function get(url, headers = {}) {
  try {
    const res = await fetch(url, { redirect: 'follow', headers, signal: AbortSignal.timeout(30_000) });
    return { status: res.status, text: await res.text() };
  } catch (e) {
    return { status: 0, text: String(e?.message ?? e) };
  }
}

/** GET `url` as bytes, with its content type; a network error is status 0 with no bytes. */
async function getBytes(url, headers = {}) {
  try {
    const res = await fetch(url, { redirect: 'follow', headers, signal: AbortSignal.timeout(30_000) });
    return { status: res.status, type: res.headers.get('content-type') ?? '', bytes: Buffer.from(await res.arrayBuffer()) };
  } catch {
    return { status: 0, type: '', bytes: Buffer.alloc(0) };
  }
}

/** The width and height a PNG's IHDR chunk declares, or null when `buf` is not a PNG. */
function pngSize(buf) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(signature) || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** Every node with an @type in a parsed JSON-LD value, however deep: a @graph, a mainEntity, an array. */
function ldNodes(value) {
  if (Array.isArray(value)) return value.flatMap(ldNodes);
  if (!value || typeof value !== 'object') return [];
  const own = value['@type'] ? [value] : [];
  return [...own, ...Object.values(value).flatMap(ldNodes)];
}

/** True when `buf` is an animated WebP: a RIFF/WEBP file whose VP8X chunk sets the animation flag. */
function animatedWebp(buf) {
  return buf.length > 21 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP'
    && buf.toString('ascii', 12, 16) === 'VP8X' && (buf[20] & 0x02) !== 0;
}

/** The build's view of the sources, or null when tools/build.mjs does not exist yet. */
async function loadBuild() {
  const file = path.join(ROOT, 'tools', 'build.mjs');
  if (!fs.existsSync(file)) return null;
  return import(pathToFileURL(file).href);
}

/** Every file under `dir` (relative to ROOT), skipping node_modules and .git. */
function walk(dir) {
  const out = [];
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return out;
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(rel));
    else out.push(rel);
  }
  return out;
}

/** The source files a value written "once" must not appear in: everything authored, except site.json and docs. */
function sourceFiles() {
  const generated = new Set(['index.html', path.join('es', 'index.html'), 'robots.txt', 'sitemap.xml']);
  return [...walk('src'), ...walk('tools'), 'main.js', 'styles.css']
    .filter((f) => fs.existsSync(path.join(ROOT, f)))
    .filter((f) => !generated.has(f) && f !== path.join('src', 'site.json') && !f.endsWith('.md')
      && !f.endsWith('package-lock.json') && !/\.(png|jpe?g|webp|ico)$/i.test(f));
}

const build = await loadBuild();
const render = build ? build.render() : null;

const raw = {};
for (const p of PAGES) raw[p.lang] = await get(served(p.path));
const robots = await get(served('/robots.txt'));
const sitemap = await get(served('/sitemap.xml'));

// robots-txt
{
  const sitemapLine = robots.text.match(/^\s*Sitemap:\s*(\S+)\s*$/im)?.[1];
  const disallows = [...robots.text.matchAll(/^\s*Disallow:\s*(\S+)\s*$/gim)].map((m) => m[1]);
  const ok = robots.status === 200 && sitemapLine === `${SITE}sitemap.xml` && disallows.length === 0;
  record('robots-txt', '/robots.txt', ok,
    `HTTP ${robots.status}, Sitemap: ${sitemapLine ?? 'none'}${disallows.length ? `, disallows ${disallows.join(' ')}` : ''}`);
}

// sitemap
{
  const locs = [...sitemap.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
  const want = PAGES.map((p) => canonicalOf(p.path));
  const ok = sitemap.status === 200 && locs.length === want.length && want.every((w) => locs.includes(w));
  record('sitemap', '/sitemap.xml', ok, `HTTP ${sitemap.status}, <loc>: ${locs.join(', ') || 'none'}`);
}

const browser = await chromium.launch();
/** A fresh context with no session that never reaches the analytics host. */
async function context(options = {}) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...options });
  await ctx.route(/cloudflareinsights\.com/, (route) => route.abort());
  return ctx;
}

/** What a crawler reads of each page, with JavaScript off. */
async function readPages() {
  const ctx = await context({ javaScriptEnabled: false });
  const read = {};
  for (const p of PAGES) {
    const page = await ctx.newPage();
    const res = await page.goto(served(p.path), { waitUntil: 'domcontentloaded', timeout: 60_000 });
    read[p.lang] = await page.evaluate((beacon) => {
      const attr = (sel, a) => document.querySelector(sel)?.getAttribute(a) ?? null;
      const alternates = {};
      document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((l) => {
        alternates[l.getAttribute('hreflang')] = l.getAttribute('href');
      });
      const certs = document.getElementById('certifications');
      return {
        lang: document.documentElement.getAttribute('lang'),
        canonical: [...document.querySelectorAll('link[rel="canonical"]')].map((l) => l.getAttribute('href')),
        alternates,
        title: document.title,
        description: attr('meta[name="description"]', 'content'),
        ogUrl: attr('meta[property="og:url"]', 'content'),
        ogImage: attr('meta[property="og:image"]', 'content'),
        ogSiteNames: [...document.querySelectorAll('meta[property="og:site_name"]')].map((m) => m.getAttribute('content')),
        // Every icon the page declares: rel="icon" (and "shortcut icon"), and apple-touch-icon.
        icons: [...document.querySelectorAll('link[rel]')]
          .filter((l) => l.getAttribute('rel').toLowerCase().split(/\s+/).some((t) => t === 'icon' || t === 'apple-touch-icon'))
          .map((l) => ({
            rel: l.getAttribute('rel').toLowerCase(),
            href: new URL(l.getAttribute('href'), location.href).href,
            sizes: l.getAttribute('sizes'),
            type: l.getAttribute('type'),
          })),
        h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.replace(/\s+/g, ' ').trim()),
        jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent),
        text: document.body.textContent.replace(/\s+/g, ' '),
        certLinks: certs ? [...certs.querySelectorAll('a[href]')].map((a) => a.href) : [],
        alts: [...document.querySelectorAll('[alt]')].map((e) => e.getAttribute('alt')),
        gallery: (() => {
          const fino = [...document.querySelectorAll('article.card')]
            .find((a) => a.querySelector('.card__title')?.textContent.trim() === 'Fino');
          if (!fino) return null;
          const abs = (u) => new URL(u, location.href).href;
          const candidates = (srcset) => (srcset ?? '').split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean).map(abs);
          return [...fino.querySelectorAll('img:not(.card__icon)')].map((img) => {
            const pic = img.parentElement?.tagName === 'PICTURE' ? img.parentElement : null;
            return {
              alt: img.getAttribute('alt'),
              key: img.getAttribute('data-i18n-alt'),
              width: img.getAttribute('width'),
              height: img.getAttribute('height'),
              loading: img.getAttribute('loading'),
              decoding: img.getAttribute('decoding'),
              // What the browser can fetch without any script: src, each srcset candidate, each <source>.
              files: [...new Set([img.getAttribute('src') ? abs(img.getAttribute('src')) : null,
                ...candidates(img.getAttribute('srcset')),
                ...(pic ? [...pic.querySelectorAll('source')].flatMap((s) => candidates(s.getAttribute('srcset'))) : [])]
                .filter(Boolean))],
              animation: img.getAttribute('data-animated-src') ? abs(img.getAttribute('data-animated-src')) : null,
              href: img.closest('a[href]')?.href ?? null,
              // The widest srcset candidate by its w descriptor, or src when there is no srcset.
              widest: (() => {
                const ws = (img.getAttribute('srcset') ?? '').split(',').map((s) => s.trim().split(/\s+/))
                  .filter(([u, w]) => u && /^\d+w$/.test(w ?? '')).sort((a, b) => parseInt(b[1], 10) - parseInt(a[1], 10));
                const best = ws[0]?.[0] ?? img.getAttribute('src');
                return best ? abs(best) : null;
              })(),
            };
          });
        })(),
        beacons: [...document.querySelectorAll('script[src]')]
          .filter((s) => s.getAttribute('src').includes(beacon))
          .map((s) => ({ type: s.getAttribute('type'), defer: s.defer, async: s.async, data: s.getAttribute('data-cf-beacon') })),
      };
    }, BEACON);
    read[p.lang].status = res?.status() ?? 0;
    await page.close();
  }
  await ctx.close();
  return read;
}

/**
 * Where the page ended after `steps` ran in a fresh context with `locale`, as a path; or, when the page keeps
 * navigating (a redirect to itself), `loop` with the count, never a crash that hides the other assertions.
 */
async function landing(locale, steps, init) {
  const ctx = await context({ locale });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  let navigations = 0;
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) navigations++; });
  let failed = null;
  try {
    await steps(page);
    await page.waitForTimeout(800);
  } catch (e) {
    failed = String(e?.message ?? e).split('\n')[0];
  }
  const where = navigations > 6 ? `loop (${navigations} navigations)` : failed ?? new URL(page.url()).pathname;
  await ctx.close();
  return where;
}

async function checkBrowser() {
  const read = await readPages();
  const dicts = build ? build.dictionaries() : null;

  for (const p of PAGES) {
    const r = read[p.lang];
    const other = read[p.lang === 'en' ? 'es' : 'en'];
    const where = p.path;

    // page-identity
    const self = canonicalOf(p.path);
    const wantAlternates = { en: canonicalOf('/'), es: canonicalOf('/es/'), 'x-default': canonicalOf('/') };
    const altOk = Object.keys(wantAlternates).length === Object.keys(r.alternates).length
      && Object.entries(wantAlternates).every(([k, v]) => r.alternates[k] === v)
      && JSON.stringify(r.alternates, Object.keys(r.alternates).sort()) === JSON.stringify(other.alternates, Object.keys(r.alternates).sort());
    const meta = dicts?.[p.lang];
    const metaOk = !!meta && r.title === meta.metaTitle && r.description === meta.metaDescription;
    record('page-identity', where, r.status === 200 && r.lang === p.lang && r.canonical.length === 1
      && r.canonical[0] === self && altOk && metaOk,
      `HTTP ${r.status}, lang=${r.lang}, canonical=${r.canonical.join(' ') || 'none'}, hreflang ${JSON.stringify(r.alternates)}`
      + `${altOk ? '' : ' (not the pair en/es/x-default, or not the same on both pages)'}`
      + `${meta ? (metaOk ? '' : `, title/description not ${p.lang}'s: «${r.title}»`) : ', no dictionary (tools/build.mjs missing)'}`);

    // h1-name
    record('h1-name', where, r.status === 200 && r.h1.length === 1 && r.h1[0].includes(NAME),
      `${r.h1.length} <h1>: ${r.h1.map((h) => `«${h}»`).join(' ') || 'none'}`);

    // json-ld-person
    {
      let person = null;
      let problem = r.jsonLd.length ? '' : 'no JSON-LD';
      for (const text of r.jsonLd) {
        try {
          person = ldNodes(JSON.parse(text)).find((n) => n['@type'] === 'Person') ?? person;
        } catch (e) {
          problem = `JSON-LD does not parse: ${e.message}`;
        }
      }
      const sameAs = person?.sameAs ?? [];
      const want = Object.values(CONFIG.links);
      const ok = !problem && !!person && person.name === NAME && person.url === SITE
        && sameAs.length === want.length && want.every((w) => sameAs.includes(w));
      record('json-ld-person', where, ok, problem || (person
        ? `Person «${person.name}» (${person.alternateName ?? 'no alternate'}), url ${person.url}, sameAs ${JSON.stringify(sameAs)}`
        : 'no Person'));
    }

    // site-name
    {
      const sites = [];
      let parsed = true;
      for (const text of r.jsonLd) {
        try { sites.push(...ldNodes(JSON.parse(text)).filter((n) => n['@type'] === 'WebSite')); } catch { parsed = false; }
      }
      const problems = [];
      if (!parsed) problems.push('JSON-LD does not parse');
      if (p.path === '/') {
        if (sites.length !== 1) problems.push(`${sites.length} WebSite node(s), want 1`);
        const s = sites[0];
        if (s) {
          const alternates = [s.alternateName ?? []].flat();
          const wantAlternates = [CONFIG.person.alternateName, new URL(SITE).host];
          if (s.name !== NAME) problems.push(`WebSite name «${s.name}», want «${NAME}»`);
          if (s.url !== SITE) problems.push(`WebSite url ${s.url}, want ${SITE}`);
          for (const a of wantAlternates) if (!alternates.includes(a)) problems.push(`WebSite alternateName lacks «${a}»`);
        }
      } else if (sites.length) problems.push(`${sites.length} WebSite node(s) off the home page, want 0`);
      if (r.ogSiteNames.length !== 1 || r.ogSiteNames[0] !== NAME) {
        problems.push(`og:site_name ${r.ogSiteNames.length ? r.ogSiteNames.map((n) => `«${n}»`).join(' ') : 'missing'}, want «${NAME}»`);
      }
      record('site-name', where, problems.length === 0, problems.length ? problems.join('; ')
        : `${sites.length ? `WebSite «${sites[0].name}» (${[sites[0].alternateName].flat().join(', ')}), ` : 'no WebSite, '}`
          + `og:site_name «${r.ogSiteNames[0]}»`);
    }

    // search-icon
    {
      const answers = [];
      for (const icon of r.icons) {
        const f = await getBytes(icon.href, { 'user-agent': GOOGLEBOT_IMAGE_UA });
        answers.push({ ...icon, status: f.status, served: f.type, size: pngSize(f.bytes) });
      }
      const short = (u) => new URL(u).pathname;
      const describe = (a) => `${short(a.href)} HTTP ${a.status} ${a.served || '(no type)'}`
        + `${a.size ? ` ${a.size.width}×${a.size.height}` : ''}, sizes=${a.sizes ?? 'none'}`;
      const qualifies = (a) => a.rel.split(/\s+/).includes('icon') && a.status === 200 && a.served.startsWith('image/png')
        && !!a.size && a.size.width === a.size.height && a.size.width % ICON_STEP === 0
        && a.sizes === `${a.size.width}x${a.size.height}`;
      const good = answers.filter(qualifies);
      const broken = answers.filter((a) => a.status !== 200);
      record('search-icon', where, good.length > 0 && broken.length === 0,
        `${good.length ? `square PNG icon(s) a multiple of ${ICON_STEP}: ${good.map(describe).join(', ')}`
          : `no rel="icon" PNG that is square, a multiple of ${ICON_STEP} and whose sizes says so, among: `
            + `${answers.filter((a) => a.rel.split(/\s+/).includes('icon')).map(describe).join(', ') || 'none'}`}`
        + `${broken.length ? `; not 200: ${broken.map(describe).join(', ')}` : ''}`);
    }

    // analytics-beacon
    {
      const b = r.beacons;
      let token = null;
      try { token = b[0] ? JSON.parse(b[0].data).token : null; } catch { token = 'unparsable data-cf-beacon'; }
      const ok = b.length === 1 && b[0].type === 'module' && token === CONFIG.cloudflareToken;
      record('analytics-beacon', where, ok,
        `${b.length} beacon(s)${b[0] ? `, type=${b[0].type}, token ${token === CONFIG.cloudflareToken ? 'from site.json' : `«${token}»`}` : ''}`);
    }
  }

  // analytics-beacon: the token is written in one place
  {
    const holders = CONFIG.cloudflareToken
      ? sourceFiles().filter((f) => fs.readFileSync(path.join(ROOT, f), 'utf8').includes(CONFIG.cloudflareToken))
      : [];
    record('analytics-beacon', 'sources', !!CONFIG.cloudflareToken && holders.length === 0,
      CONFIG.cloudflareToken ? (holders.length ? `token also written in ${holders.join(', ')}` : 'token written only in src/site.json')
        : 'no cloudflareToken in src/site.json');
  }

  // es-raw-html
  {
    const r = read.es;
    const es = dicts?.es;
    if (!es) record('es-raw-html', '/es/', false, `HTTP ${r.status}, no Spanish dictionary (tools/build.mjs missing)`);
    else {
      const bodyKeys = Object.keys(es).filter((k) => !k.startsWith('meta'));
      const altKeys = new Set(dicts.altKeys ?? []);
      // An image's description is in its alt, not in the page's text.
      const missing = bodyKeys.filter((k) => (altKeys.has(k)
        ? !r.alts.includes(es[k])
        : !r.text.includes(es[k].replace(/\s+/g, ' '))));
      const englishLead = dicts.en.lead;
      const ok = r.status === 200 && missing.length === 0 && !r.text.includes(englishLead);
      record('es-raw-html', '/es/', ok, `HTTP ${r.status}, ${bodyKeys.length - missing.length} of ${bodyKeys.length} Spanish strings in the raw HTML`
        + `${missing.length ? `; missing: ${missing.join(', ')}` : ''}${r.text.includes(englishLead) ? '; the English lead is there' : ''}`);
    }
  }

  // certification-links
  {
    const en = read.en.certLinks;
    const es = read.es.certLinks;
    const same = en.length === es.length && en.every((l, i) => l === es[i]);
    record('certification-links', 'pages', en.length === CERTIFICATION_LINKS && same,
      `${en.length} on /, ${es.length} on /es/, ${same ? 'the same' : 'not the same'} (want ${CERTIFICATION_LINKS})`);
    const answers = await Promise.all(en.map(async (url) => ({ url, status: (await get(url, { 'user-agent': BROWSER_UA })).status })));
    for (const a of answers) record('certification-links', a.url, a.status === 200, `HTTP ${a.status}`);
  }

  await checkGallery(read, dicts);

  // one-site-address
  {
    const slots = [];
    for (const p of PAGES) {
      const r = read[p.lang];
      slots.push(...r.canonical, r.ogUrl, r.ogImage, ...Object.values(r.alternates));
      for (const text of r.jsonLd) {
        try {
          const walkLd = (n) => {
            if (!n || typeof n !== 'object') return;
            for (const [k, v] of Object.entries(n)) {
              if ((k === 'url' || k === '@id') && typeof v === 'string') slots.push(v);
              else if (typeof v === 'object') walkLd(v);
            }
          };
          walkLd(JSON.parse(text));
        } catch { /* json-ld-person already names an unparsable block */ }
      }
    }
    slots.push(...[...sitemap.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]));
    slots.push(...[...sitemap.text.matchAll(/href="([^"]+)"/g)].map((m) => m[1]));
    const robotsSitemap = robots.text.match(/^\s*Sitemap:\s*(\S+)\s*$/im)?.[1];
    if (robotsSitemap) slots.push(robotsSitemap);
    const badSlots = slots.filter((s) => s != null && !s.startsWith(SITE));

    const texts = { '/': raw.en.text, '/es/': raw.es.text, '/robots.txt': robots.text, '/sitemap.xml': sitemap.text };
    const strays = [];
    for (const [where, text] of Object.entries(texts)) {
      for (const m of text.matchAll(/https?:\/\/[^\s"'<>()\\]+/g)) {
        let host;
        try { host = new URL(m[0]).hostname; } catch { continue; }
        if (/jesusmurua/i.test(host) && !m[0].startsWith(SITE)) strays.push(`${where}: ${m[0]}`);
      }
    }
    const siteHost = new URL(SITE).hostname;
    const writers = sourceFiles().filter((f) => fs.readFileSync(path.join(ROOT, f), 'utf8').includes(siteHost));
    record('one-site-address', 'served', badSlots.length === 0 && strays.length === 0,
      `${slots.filter(Boolean).length} address slot(s) read`
      + `${badSlots.length ? `; not on ${SITE}: ${badSlots.join(', ')}` : ''}${strays.length ? `; stray: ${strays.join(', ')}` : ''}`);
    record('one-site-address', 'sources', writers.length === 0,
      writers.length ? `${siteHost} also written in ${writers.join(', ')}` : `${siteHost} written only in src/site.json`);
  }

  // language-choice
  {
    const prefersEs = await landing(LOCALES.es, (page) => page.goto(served('/')));
    record('language-choice', 'first visit es-MX to /', prefersEs === '/es/', `landed on ${prefersEs}`);
    const prefersEn = await landing(LOCALES.en, (page) => page.goto(served('/')));
    record('language-choice', 'first visit en-US to /', prefersEn === '/', `landed on ${prefersEn}`);
    const keptEn = await landing(LOCALES.es, (page) => page.goto(served('/')),
      () => { try { localStorage.setItem('jm-lang', 'en'); } catch { /* opaque origin */ } });
    record('language-choice', 'es-MX with English saved, to /', keptEn === '/', `landed on ${keptEn}`);
    const esStays = await landing(LOCALES.en, (page) => page.goto(served('/es/')),
      () => { try { localStorage.setItem('jm-lang', 'en'); } catch { /* opaque origin */ } });
    record('language-choice', 'en-US with English saved, to /es/', esStays === '/es/', `landed on ${esStays}`);
    const clickEn = await landing(LOCALES.es, async (page) => {
      await page.goto(served('/es/'));
      await Promise.all([page.waitForURL((u) => u.pathname === '/', { timeout: 10_000 }),
        page.click('.lang a[hreflang="en"]', { timeout: 5_000 })]);
    });
    record('language-choice', 'es-MX clicks EN on /es/', clickEn === '/', `landed on ${clickEn}`);
    const clickEs = await landing(LOCALES.en, async (page) => {
      await page.goto(served('/'));
      await Promise.all([page.waitForURL((u) => u.pathname === '/es/', { timeout: 10_000 }),
        page.click('.lang a[hreflang="es"]', { timeout: 5_000 })]);
      await page.goto(served('/'));
    });
    record('language-choice', 'en-US clicks ES, then opens /', clickEs === '/es/', `landed on ${clickEs}`);
  }

  // weight of /: the first load, then the same page scrolled to the bottom, so what loads lazily is counted too
  {
    const ctx = await context({ locale: LOCALES.en, viewport: VIEWPORTS[1440] });
    const page = await ctx.newPage();
    const responses = [];
    page.on('response', (r) => responses.push(r));
    const weigh = async (list) => {
      let bytes = 0;
      for (const r of list) {
        const s = await r.request().sizes().catch(() => null);
        if (s) bytes += s.responseBodySize + s.responseHeadersSize;
      }
      return bytes;
    };
    await page.goto(served('/'), { waitUntil: 'networkidle', timeout: 60_000 });
    const first = responses.length;
    console.log(`weight: ${served('/')} — ${await weigh(responses.slice(0, first))} bytes in ${first} responses `
      + '(first load; encoded bodies + headers)');
    await scrollThrough(page);
    console.log(`weight: ${served('/')} — ${await weigh(responses)} bytes in ${responses.length} responses `
      + '(scrolled to the bottom; encoded bodies + headers)');
    await ctx.close();
  }
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const layout = {};
    for (const p of PAGES) {
      for (const [w, viewport] of Object.entries(VIEWPORTS)) {
        // Reduced motion: an animation would make each capture a different frame, so the page shows its stills.
        const ctx = await context({ locale: LOCALES[p.lang], viewport, reducedMotion: 'reduce' });
        const page = await ctx.newPage();
        // Opening / with the language's browser is how a visitor reaches each language, on the old site and the new.
        await page.goto(served('/'), { waitUntil: 'networkidle', timeout: 60_000 });
        await page.waitForLoadState('networkidle');
        // A full-page capture does not scroll, so what loads lazily would be blank without this.
        await scrollThrough(page);
        await page.evaluate(() => document.fonts.ready);
        const file = path.join(SHOTS, `${p.lang}-${w}.png`);
        await page.screenshot({ path: file, fullPage: true, animations: 'disabled' });
        layout[`${p.lang}-${w}`] = await page.evaluate(() => {
          const box = (el) => {
            const r = el?.getBoundingClientRect();
            return r ? { top: r.top + scrollY, bottom: r.bottom + scrollY } : null;
          };
          const cert = box(document.getElementById('certifications'));
          const fino = [...document.querySelectorAll('article.card')]
            .find((a) => a.querySelector('.card__title')?.textContent.trim() === 'Fino');
          return {
            url: location.pathname,
            height: document.documentElement.scrollHeight,
            certTop: cert?.top ?? null,
            certBottom: cert?.bottom ?? null,
            regions: { certifications: cert, fino: box(fino) },
          };
        });
        console.log(`capture: ${path.resolve(file)}`);
        const card = page.locator('article.card', { has: page.locator('.card__title', { hasText: /^Fino$/ }) });
        if (await card.count() === 1) {
          const cardFile = path.join(SHOTS, `fino-${p.lang}-${w}.png`);
          await card.screenshot({ path: cardFile, animations: 'disabled' });
          console.log(`capture: ${path.resolve(cardFile)}`);
          const second = card.locator('[data-gallery] a').nth(1);
          if (await second.count() === 1) {
            await second.scrollIntoViewIfNeeded();
            await second.click();
            await page.waitForTimeout(800);
            const viewerFile = path.join(SHOTS, `viewer-${p.lang}-${w}.png`);
            await page.screenshot({ path: viewerFile, animations: 'disabled' });
            console.log(`capture: ${path.resolve(viewerFile)}`);
            await page.keyboard.press('Escape');
          }
        }
        await ctx.close();
      }
    }
    fs.writeFileSync(path.join(SHOTS, 'layout.json'), `${JSON.stringify(layout, null, 2)}\n`);
  }
}

/**
 * fino-gallery: the markup of the Fino card's product images on both pages, every file each of them can serve, and
 * what Chromium does with them: what the first load downloads, the animation when seen and with reduced motion, the
 * strip at 390, and the viewer a click opens.
 */
async function checkGallery(read, dicts) {
  const files = new Map();
  const file = async (url) => {
    if (!files.has(url)) {
      const r = await getBytes(url);
      files.set(url, { status: r.status, size: r.bytes.length, animated: animatedWebp(r.bytes) });
    }
    return files.get(url);
  };
  const short = (url) => new URL(url).pathname;
  const animations = new Set();
  // What the viewer opens: each image's link. None of these may download before a visitor asks for it.
  const viewerFiles = new Set();

  for (const p of PAGES) {
    const where = p.path;
    const images = read[p.lang].gallery;
    const other = read[p.lang === 'en' ? 'es' : 'en'].gallery ?? [];
    if (!images) {
      record('fino-gallery', where, false, 'no Fino card (an article.card titled «Fino»)');
      continue;
    }
    let animatedImages = 0;
    for (const [i, img] of images.entries()) {
      const at = `${where} image ${i + 1}`;
      const problems = [];
      const dict = dicts?.[p.lang];
      if (!img.alt?.trim()) problems.push('empty alt');
      else {
        if (other[i]?.alt === img.alt) problems.push('same alt on both pages');
        if (!img.key) problems.push('alt not translated by the build (no data-i18n-alt)');
        else if (!dict || dict[img.key] !== img.alt) problems.push(`alt is not ${p.lang}'s «${img.key}»`);
      }
      for (const a of ['width', 'height']) if (!/^[1-9]\d*$/.test(img[a] ?? '')) problems.push(`${a}=${img[a] ?? 'none'}`);
      if (img.loading !== 'lazy') problems.push(`loading=${img.loading ?? 'none'}`);
      if (img.decoding !== 'async') problems.push(`decoding=${img.decoding ?? 'none'}`);

      // Every file the markup serves without a script is a still: an animation there downloads with the page.
      if (!img.files.length) problems.push('no src');
      for (const url of img.files) {
        const f = await file(url);
        if (f.status !== 200) problems.push(`${short(url)} HTTP ${f.status}`);
        else if (f.size > STILL_CEILING) problems.push(`${short(url)} ${f.size} bytes > ${STILL_CEILING}`);
        if (f.animated) problems.push(`${short(url)} is animated and served without waiting for the visitor`);
      }
      if (img.animation) {
        animatedImages++;
        animations.add(img.animation);
        const f = await file(img.animation);
        if (f.status !== 200) problems.push(`${short(img.animation)} HTTP ${f.status}`);
        else if (f.size > ANIMATED_CEILING) problems.push(`${short(img.animation)} ${f.size} bytes > ${ANIMATED_CEILING}`);
        if (!f.animated) problems.push(`${short(img.animation)} is not an animated WebP`);
      }
      // Without a script, the image is a link to its whole file, the widest candidate, and never to an animation: a
      // browser that opens an animated WebP by itself does not ask whether the visitor wants less motion.
      if (!img.href) problems.push('not inside a link');
      else {
        viewerFiles.add(img.href);
        if (img.href !== img.widest) problems.push(`links to ${short(img.href)}, not its whole file ${img.widest ? short(img.widest) : '(none)'}`);
        if ((await file(img.href)).animated) problems.push(`links to the animation ${short(img.href)}`);
      }
      record('fino-gallery', at, problems.length === 0,
        `${img.files.map(short).join(' ')}${img.animation ? ` → ${short(img.animation)} when seen` : ''}`
        + `${img.href ? `, links to ${short(img.href)}` : ''}${problems.length ? ` — ${problems.join('; ')}` : ''}`);
    }
    record('fino-gallery', where, images.length === GALLERY_IMAGES && animatedImages === 1,
      `${images.length} product image(s) in the Fino card (want ${GALLERY_IMAGES}), ${animatedImages} with an animation (want 1)`);
  }
  // An image with one file shows that file on the page, so its link opening the same file adds no download; an image
  // with a srcset shows a narrower candidate, and its widest file is the viewer's alone.
  for (const p of PAGES) for (const img of read[p.lang].gallery ?? []) if (img.files.length === 1) viewerFiles.delete(img.files[0]);

  /**
   * Opens `p` at `width` and runs `act(page)`; returns what it returned, the animations and viewer files downloaded,
   * and `error`, the first line of what it threw: a step that cannot be driven is that step's red, never a crash that
   * hides the steps after it.
   */
  const visit = async (p, width, reducedMotion, act) => {
    const ctx = await context({ locale: LOCALES[p.lang], viewport: VIEWPORTS[width], reducedMotion });
    const page = await ctx.newPage();
    const fetched = [];
    page.on('response', (r) => fetched.push(r.url()));
    let result;
    let error = null;
    try {
      await page.goto(served(p.path), { waitUntil: 'networkidle', timeout: 60_000 });
      await page.waitForTimeout(500);
      result = await act(page);
    } catch (e) {
      error = String(e?.message ?? e).split('\n')[0];
    } finally {
      await ctx.close();
    }
    const animated = [];
    const viewer = [];
    for (const url of new Set(fetched)) {
      if (animations.has(url) || (/\.webp(\?|$)/i.test(url) && (await file(url)).animated)) animated.push(short(url));
      if (viewerFiles.has(url)) viewer.push(short(url));
    }
    return { result, error, animated, viewer };
  };
  const undriven = (where, error) => record('fino-gallery', where, false, `could not drive the page: ${error}`);
  /** The product images as shown, in the page. */
  const shownImages = (page) => page.evaluate(() => {
    const fino = [...document.querySelectorAll('article.card')]
      .find((a) => a.querySelector('.card__title')?.textContent.trim() === 'Fino');
    return fino ? [...fino.querySelectorAll('img:not(.card__icon)')].map((img) => ({
      src: img.currentSrc,
      animation: img.getAttribute('data-animated-src') ? new URL(img.getAttribute('data-animated-src'), location.href).href : null,
      loaded: img.complete && img.naturalWidth > 0,
    })) : [];
  });
  const GALLERY = 'article.card:has(.card__title) [data-gallery]';

  // (1) The first load, without scrolling, downloads no animation and nothing only the viewer shows.
  for (const p of PAGES) {
    for (const width of Object.keys(VIEWPORTS)) {
      const { animated, viewer, error } = await visit(p, width, 'no-preference', async () => {});
      if (error) { undriven(`${p.path} first load at ${width}`, error); continue; }
      const early = [...animated, ...viewer.filter((v) => !animated.includes(v))];
      record('fino-gallery', `${p.path} first load at ${width}`, early.length === 0,
        early.length ? `downloaded ${early.join(', ')} before the visitor asked` : 'no animation and no viewer file downloaded');
    }
  }
  // (2) Scrolled to it with motion allowed, the animation downloads and replaces the still.
  for (const p of PAGES) {
    const { result: shown, animated, error } = await visit(p, 1440, 'no-preference', async (page) => {
      await page.locator('img[data-animated-src]').first().scrollIntoViewIfNeeded({ timeout: 5_000 }).catch(() => {});
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(800);
      return shownImages(page);
    });
    if (error) { undriven(`${p.path} seen, motion allowed`, error); continue; }
    const target = shown.find((s) => s.animation);
    const ok = !!target && target.loaded && target.src === target.animation && animated.length === 1;
    record('fino-gallery', `${p.path} seen, motion allowed`, ok, target
      ? `shows ${short(target.src || 'about:blank')}${target.loaded ? '' : ' (not loaded)'}, downloaded ${animated.join(', ') || 'no animation'}`
      : 'no image with data-animated-src');
  }
  // (3) Scrolled through with reduced motion, no animation ever downloads, and every image shows its still.
  for (const p of PAGES) {
    const { result: shown, animated, error } = await visit(p, 1440, 'reduce', async (page) => {
      await scrollThrough(page);
      return shownImages(page);
    });
    if (error) { undriven(`${p.path} scrolled through, reduced motion`, error); continue; }
    const broken = shown.filter((s) => !s.loaded || !s.src).map((s) => (s.src ? short(s.src) : '(no source)'));
    record('fino-gallery', `${p.path} scrolled through, reduced motion`,
      shown.length > 0 && broken.length === 0 && animated.length === 0,
      `${shown.length} shown${broken.length ? `; not loaded: ${broken.join(', ')}` : ''}`
      + `${animated.length ? `; downloaded ${animated.join(', ')}` : ', no animation downloaded'}`);
  }
  // (4) At 390 the images are one strip that scrolls sideways and snaps, with its «1 of 3», and the page never scrolls
  // sideways; at 1440 there is no strip and no counter.
  const layoutOf = (page) => page.evaluate((selector) => {
    const g = document.querySelector(selector);
    if (!g) return null;
    const cs = getComputedStyle(g);
    const counter = document.querySelector('[data-gallery-count]');
    const current = counter?.querySelector('[data-gallery-current]');
    return {
      overflowX: cs.overflowX,
      snapType: cs.scrollSnapType,
      scrollWidth: g.scrollWidth,
      clientWidth: g.clientWidth,
      scrollLeft: g.scrollLeft,
      aligns: [...g.children].map((c) => getComputedStyle(c).scrollSnapAlign),
      // The strip's height without its scrollbar, and each slide's, in CSS pixels.
      height: g.clientHeight,
      slideHeights: [...g.children].map((c) => c.getBoundingClientRect().height),
      items: g.children.length,
      pageWidth: document.documentElement.scrollWidth,
      windowWidth: window.innerWidth,
      counter: counter && counter.offsetParent !== null ? counter.textContent.replace(/\s+/g, ' ').trim() : null,
      current: current ? Number(current.textContent) : null,
    };
  }, GALLERY);
  for (const p of PAGES) {
    const { result, error } = await visit(p, 390, 'no-preference', async (page) => {
      await page.locator(GALLERY).scrollIntoViewIfNeeded({ timeout: 5_000 }).catch(() => {});
      const start = await layoutOf(page);
      await page.evaluate((selector) => {
        const g = document.querySelector(selector);
        g?.scrollTo({ left: g.scrollWidth, behavior: 'instant' });
      }, GALLERY);
      await page.waitForTimeout(600);
      return { start, end: await layoutOf(page) };
    });
    if (error) { undriven(`${p.path} strip at 390`, error); continue; }
    const { start, end } = result;
    if (!start) {
      record('fino-gallery', `${p.path} strip at 390`, false, 'no [data-gallery] in the Fino card');
      continue;
    }
    const problems = [];
    if (!['auto', 'scroll'].includes(start.overflowX)) problems.push(`overflow-x ${start.overflowX}`);
    if (!/x/.test(start.snapType) || !/mandatory/.test(start.snapType)) problems.push(`scroll-snap-type «${start.snapType}»`);
    if (start.scrollWidth <= start.clientWidth) problems.push(`does not scroll (${start.scrollWidth} ≤ ${start.clientWidth})`);
    if (start.aligns.some((a) => a === 'none')) problems.push(`snap-align ${start.aligns.join(' ')}`);
    if (start.current !== 1 || !start.counter) problems.push(`counter at the start «${start.counter ?? 'not shown'}»`);
    if (!(end.scrollLeft > 0)) problems.push('did not scroll');
    if (end.current !== start.items) problems.push(`counter at the end «${end.counter ?? 'not shown'}» (want ${start.items})`);
    record('fino-gallery', `${p.path} strip at 390`, problems.length === 0,
      `${start.items} slide(s), ${start.scrollWidth} px in ${start.clientWidth}, «${start.counter}» → «${end.counter}»`
      + `${problems.length ? ` — ${problems.join('; ')}` : ''}`);
    // The strip is as tall as the slide in view (±2 px), on the first slide and on the last.
    const fitted = (l) => {
      const slide = l.slideHeights[(l.current ?? 1) - 1];
      return { slide, ok: slide != null && Math.abs(l.height - slide) <= 2 };
    };
    const [a, b] = [fitted(start), fitted(end)];
    record('fino-gallery', `${p.path} strip height at 390`, a.ok && b.ok,
      `strip ${start.height} px on slide ${start.current} (${Math.round(a.slide ?? 0)} px), `
      + `${end.height} px on slide ${end.current} (${Math.round(b.slide ?? 0)} px)`);
    record('fino-gallery', `${p.path} page width at 390`, start.pageWidth === start.windowWidth && end.pageWidth === end.windowWidth,
      `page ${Math.max(start.pageWidth, end.pageWidth)} px wide in a ${start.windowWidth} px window`);
  }
  for (const p of PAGES) {
    const { result: l, error } = await visit(p, 1440, 'no-preference', async (page) => layoutOf(page));
    if (error) { undriven(`${p.path} no strip at 1440`, error); continue; }
    record('fino-gallery', `${p.path} no strip at 1440`,
      !!l && l.scrollWidth <= l.clientWidth && l.counter === null && l.pageWidth === l.windowWidth,
      l ? `${l.scrollWidth} px in ${l.clientWidth}, counter ${l.counter === null ? 'hidden' : `«${l.counter}» shown`}, page ${l.pageWidth} px`
        : 'no [data-gallery] in the Fino card');
  }
  // (5) A click on an image opens the viewer with its whole file and the same alt; the arrows and the buttons move it;
  // Esc closes it and the focus returns to the image's link; nothing else downloads.
  const viewerState = (page) => page.evaluate(() => {
    const d = document.querySelector('dialog[data-viewer]');
    const img = d?.querySelector('img');
    return {
      open: !!d?.open,
      src: img?.currentSrc || img?.getAttribute('src') || null,
      alt: img?.getAttribute('alt') ?? null,
      loaded: !!img && img.complete && img.naturalWidth > 0,
      focus: document.activeElement?.closest('a')?.href ?? document.activeElement?.tagName ?? null,
    };
  });
  for (const [p, reducedMotion] of [[PAGES[0], 'no-preference'], [PAGES[1], 'no-preference'], [PAGES[0], 'reduce']]) {
    const where = `${p.path} viewer, ${reducedMotion === 'reduce' ? 'reduced motion' : 'motion allowed'}`;
    const { result: steps, animated, error } = await visit(p, 1440, reducedMotion, async (page) => {
      const links = page.locator(`${GALLERY} a`);
      const n = await links.count();
      const out = [];
      for (let i = 0; i < n; i++) {
        const link = links.nth(i);
        const href = await link.evaluate((a) => a.href);
        const animation = await link.evaluate((a) => {
          const src = a.querySelector('img')?.getAttribute('data-animated-src');
          return src ? new URL(src, location.href).href : null;
        });
        const alt = await link.locator('img').getAttribute('alt');
        await link.scrollIntoViewIfNeeded();
        await link.click();
        await page.waitForTimeout(600);
        const opened = await viewerState(page);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        const closed = await viewerState(page);
        out.push({ href, animation, alt, opened, closed });
      }
      // Moving: from the first, → and the «next» button reach the third; ← comes back to the second.
      let moved = null;
      if (n === GALLERY_IMAGES && out.every((s) => s.opened.open)) {
        await links.nth(0).click();
        await page.waitForTimeout(300);
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(300);
        const second = await viewerState(page);
        await page.locator('dialog[data-viewer] [data-viewer-next]').click({ timeout: 5_000 });
        await page.waitForTimeout(300);
        const third = await viewerState(page);
        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(300);
        const back = await viewerState(page);
        await page.locator('dialog[data-viewer] [data-viewer-close]').click({ timeout: 5_000 });
        await page.waitForTimeout(200);
        moved = { second, third, back, closed: await viewerState(page) };
      }
      return { out, moved };
    });
    if (error) { undriven(where, error); continue; }
    const problems = [];
    // The viewer shows the link's file, or the image's animation when motion is allowed.
    const wantOf = (s) => (reducedMotion !== 'reduce' && s.animation ? s.animation : s.href);
    for (const [i, s] of steps.out.entries()) {
      const want = wantOf(s);
      if (!s.opened.open) problems.push(`image ${i + 1}: the click did not open the viewer`);
      else {
        if (s.opened.src !== want) problems.push(`image ${i + 1}: viewer shows ${s.opened.src ? short(s.opened.src) : 'nothing'}, want ${short(want)}`);
        if (!s.opened.loaded) problems.push(`image ${i + 1}: viewer image not loaded`);
        if (s.opened.alt !== s.alt) problems.push(`image ${i + 1}: viewer alt differs`);
      }
      if (s.closed.open) problems.push(`image ${i + 1}: Esc did not close it`);
      else if (s.closed.focus !== s.href) problems.push(`image ${i + 1}: focus went to ${s.closed.focus}, not its link`);
    }
    if (steps.moved) {
      const hrefs = steps.out.map(wantOf);
      const m = steps.moved;
      if (m.second.src !== hrefs[1]) problems.push('→ did not show the second');
      if (m.third.src !== hrefs[2]) problems.push('«next» did not show the third');
      if (m.back.src !== hrefs[1]) problems.push('← did not come back to the second');
      if (m.closed.open) problems.push('«close» did not close it');
    }
    if (reducedMotion === 'reduce' && animated.length) problems.push(`downloaded ${animated.join(', ')} with reduced motion`);
    record('fino-gallery', where, steps.out.length === GALLERY_IMAGES && problems.length === 0,
      `${steps.out.length} image link(s) clicked${problems.length ? ` — ${problems.join('; ')}` : ''}`);
  }
}

/** Scrolls `page` to the bottom one viewport at a time, waits for what that loaded, and returns to the top. */
async function scrollThrough(page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const step = page.viewportSize().height;
  for (let y = 0; y < height; y += step) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(150);
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
}

// A run that throws has no verdict on the assertions it did not reach, so it is red by name, never a bare crash.
try {
  await checkBrowser();
} catch (e) {
  record('check-crashed', 'run', false, String(e?.message ?? e).split('\n')[0]);
}
await browser.close();

// generated-fresh
if (!render) record('generated-fresh', 'tools/build.mjs', false, 'no build: nothing generates the pages');
else {
  for (const [file, content] of Object.entries(render.files)) {
    const abs = path.join(ROOT, file);
    const onDisk = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
    record('generated-fresh', file, onDisk === content,
      onDisk == null ? 'missing: run node tools/build.mjs' : onDisk === content ? 'as rendered' : 'stale: run node tools/build.mjs');
  }
}

// google-verification
if (!CONFIG.googleVerification) record('google-verification', 'site.json', false, 'no googleVerification in src/site.json');
else {
  const g = await get(served(`/${CONFIG.googleVerification}`));
  const want = `google-site-verification: ${CONFIG.googleVerification}`;
  record('google-verification', `/${CONFIG.googleVerification}`, g.status === 200 && g.text.trim() === want, `HTTP ${g.status}`);
}

// template-not-indexable
{
  const t = await get(served('/src/index.html'));
  const noindex = /<meta\s+name="robots"\s+content="noindex"/i.test(t.text);
  record('template-not-indexable', '/src/index.html', t.status !== 200 || noindex,
    t.status === 200 ? (noindex ? 'served, with noindex' : 'served and indexable') : `HTTP ${t.status}`);
}

console.log(`checked ${BASE} against ${SITE}`);
for (const p of passes) console.log(`  ok    ${p}`);
for (const f of failures) console.log(`  FAIL  ${f}`);
const failed = [...new Set(failures.map((f) => f.split(' ')[0]))];
if (failed.length) {
  console.log(`\nred: ${failed.join(', ')}`);
  // exitCode, not exit(): exiting while fetch's socket closes trips a libuv assertion on Windows (exit 127).
  process.exitCode = 1;
} else {
  console.log('\ngreen: every assertion holds');
}
