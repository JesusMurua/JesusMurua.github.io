// Checks the served site the way a crawler and a visitor without a session see it, and exits 1 naming every
// assertion that fails.
//
//   node check-site.mjs [--url <base>] [--shots <dir>]
//
// --url is the base the site is served at: a local server before publishing (`node serve.mjs`, then
// http://localhost:8000/), the published site after. It defaults to the site's address in ../src/site.json, the one
// place that address is written. --shots writes a full-page capture per language and width (1440×900, 390×844) to
// <dir>, as <lang>-<width>.png, plus layout.json with each page's height and where the certifications section starts,
// which compare-shots.mjs reads.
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
//   es-raw-html             with JavaScript off, /es/ shows every Spanish string of src/es.json and not the English lead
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
//
// It also prints the weight of / (bytes on the wire: encoded bodies plus response headers, every response of the
// first load at 1440 in English). That line is a measurement, not an assertion.
//
// Blind spots: how Google ranks or renders the pages (this reads what it would read, not what it decides); the
// credential pages are fetched with a browser's user agent and only their status is read, not their content; the
// look of the site is compared by compare-shots.mjs, not here; generated-fresh and the source scans read the working
// tree, not the served copy.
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
        h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.replace(/\s+/g, ' ').trim()),
        jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent),
        text: document.body.textContent.replace(/\s+/g, ' '),
        certLinks: certs ? [...certs.querySelectorAll('a[href]')].map((a) => a.href) : [],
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
          const data = JSON.parse(text);
          const nodes = [data, data.mainEntity, ...(data['@graph'] ?? [])].filter(Boolean);
          person = nodes.find((n) => n['@type'] === 'Person') ?? person;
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
      const missing = bodyKeys.filter((k) => !r.text.includes(es[k].replace(/\s+/g, ' ')));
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

  // weight of /, and the captures
  {
    const ctx = await context({ locale: LOCALES.en, viewport: VIEWPORTS[1440] });
    const page = await ctx.newPage();
    const responses = [];
    page.on('response', (r) => responses.push(r));
    await page.goto(served('/'), { waitUntil: 'networkidle', timeout: 60_000 });
    let bytes = 0;
    for (const r of responses) {
      const s = await r.request().sizes().catch(() => null);
      if (s) bytes += s.responseBodySize + s.responseHeadersSize;
    }
    console.log(`weight: ${served('/')} — ${bytes} bytes in ${responses.length} responses (encoded bodies + headers)`);
    await ctx.close();
  }
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const layout = {};
    for (const p of PAGES) {
      for (const [w, viewport] of Object.entries(VIEWPORTS)) {
        const ctx = await context({ locale: LOCALES[p.lang], viewport });
        const page = await ctx.newPage();
        // Opening / with the language's browser is how a visitor reaches each language, on the old site and the new.
        await page.goto(served('/'), { waitUntil: 'networkidle', timeout: 60_000 });
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        const file = path.join(SHOTS, `${p.lang}-${w}.png`);
        await page.screenshot({ path: file, fullPage: true, animations: 'disabled' });
        layout[`${p.lang}-${w}`] = await page.evaluate(() => {
          const s = document.getElementById('certifications');
          const r = s?.getBoundingClientRect();
          return { url: location.pathname, height: document.documentElement.scrollHeight, certTop: r ? r.top + scrollY : null, certBottom: r ? r.bottom + scrollY : null };
        });
        console.log(`capture: ${path.resolve(file)}`);
        await ctx.close();
      }
    }
    fs.writeFileSync(path.join(SHOTS, 'layout.json'), `${JSON.stringify(layout, null, 2)}\n`);
  }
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
