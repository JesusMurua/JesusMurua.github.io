// Generates the site's served files from src/, and writes them to the repository root, where GitHub Pages serves them
// as they are.
//
//   node build.mjs
//
// The sources:
//   src/index.html   the markup, with the English copy. Every element whose text changes with the language carries
//                    data-i18n="<key>" and holds only text; a tag whose content attribute changes carries
//                    data-i18n-content="<key>", and an image whose alt changes carries data-i18n-alt="<key>".
//                    {{name}} marks a value the build fills in.
//   src/es.json      the Spanish copy, by the same keys. It must hold exactly the keys the markup uses.
//   src/site.json    the site's address, the analytics token, the Search Console file, the person and their links:
//                    the one place each of them is written.
//   src/language.js  the script that keeps the visitor's language, inlined into the <head> of both pages.
//
// The output: index.html (English, at /), es/index.html (Spanish, at /es/), robots.txt and sitemap.xml. Nothing else
// is written or deleted, so files that live at the root as they are (the Search Console file, assets/) are untouched.
// tools/check-site.mjs renders again through render() and is red when a file on disk differs.
//
// A source that does not match the format is refused with the reason, never filled with a default: an element with
// data-i18n that holds markup, a data-i18n-content or data-i18n-alt on a tag without exactly one such attribute, an
// empty alt marked for translation, a key one language has and the other lacks, a {{name}} the build does not know.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const read = (file) => fs.readFileSync(path.join(SRC, file), 'utf8').replace(/\r\n/g, '\n');

const TEXT = /<([a-zA-Z][\w-]*)((?:\s[^>]*?)?)\sdata-i18n="([^"]+)"([^>]*)>([^<]*)<\/\1>/g;
const CONTENT = /<[a-zA-Z][^>]*\sdata-i18n-content="([^"]+)"[^>]*>/g;
const CONTENT_ATTR = /\scontent="([^"]*)"/g;
const ALT = /<[a-zA-Z][^>]*\sdata-i18n-alt="([^"]+)"[^>]*>/g;
const ALT_ATTR = /\salt="([^"]*)"/g;
const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';

const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&amp;/g, '&');
const escapeText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s) => escapeText(s).replace(/"/g, '&quot;');

/** Throws when `pattern` does not match `source` exactly `times` times. */
function requireCount(source, pattern, times, what) {
  const n = (source.match(pattern) || []).length;
  if (n !== times) throw new Error(`${what}: found ${n}, expected ${times}`);
}

/**
 * The English copy, read from the markup: `en` is key → text, and `altKeys` the keys whose copy is an alt attribute.
 * A key used twice must carry the same text both times.
 */
function english(template) {
  const en = {};
  const put = (key, value, where) => {
    if (key in en && en[key] !== value) throw new Error(`data-i18n="${key}" holds two different texts (${where})`);
    en[key] = value;
  };
  let texts = 0;
  for (const m of template.matchAll(TEXT)) {
    put(m[3], decode(m[5].trim()), 'text');
    texts++;
  }
  // Every data-i18n must be a text-only element: one that holds markup would be silently left in English.
  const declared = (template.match(/\sdata-i18n="/g) || []).length;
  if (declared !== texts) {
    const holders = [...template.matchAll(/\sdata-i18n="([^"]+)"/g)].map((m) => m[1]);
    const read = new Set([...template.matchAll(TEXT)].map((m) => m[3]));
    throw new Error(`data-i18n on an element that holds markup: ${holders.filter((k) => !read.has(k)).join(', ')}`);
  }
  for (const m of template.matchAll(CONTENT)) {
    const attrs = [...m[0].matchAll(CONTENT_ATTR)];
    if (attrs.length !== 1) throw new Error(`data-i18n-content="${m[1]}" on a tag without exactly one content attribute`);
    put(m[1], decode(attrs[0][1]), 'content');
  }
  // An image's description changes with the language too; an empty one would be translated into nothing.
  const altKeys = new Set();
  const declaredAlts = (template.match(/\sdata-i18n-alt="/g) || []).length;
  let alts = 0;
  for (const m of template.matchAll(ALT)) {
    const attrs = [...m[0].matchAll(ALT_ATTR)];
    if (attrs.length !== 1) throw new Error(`data-i18n-alt="${m[1]}" on a tag without exactly one alt attribute`);
    if (!attrs[0][1].trim()) throw new Error(`data-i18n-alt="${m[1]}" on an empty alt`);
    put(m[1], decode(attrs[0][1]), 'alt');
    altKeys.add(m[1]);
    alts++;
  }
  if (alts !== declaredAlts) throw new Error(`data-i18n-alt outside a tag the build can read: found ${declaredAlts}, read ${alts}`);
  return { en, altKeys: [...altKeys] };
}

/** The markup with every data-i18n text, data-i18n-content attribute and data-i18n-alt attribute taken from `dict`. */
function translate(template, dict) {
  return template
    .replace(ALT, (tag, key) => tag.replace(ALT_ATTR, () => ` alt="${escapeAttr(dict[key])}"`))
    .replace(TEXT, (all, tag, before, key, after, text) => {
      const lead = text.match(/^\s*/)[0];
      const trail = text.match(/\s*$/)[0];
      return `<${tag}${before} data-i18n="${key}"${after}>${lead}${escapeText(dict[key])}${trail}</${tag}>`;
    })
    .replace(CONTENT, (tag, key) => tag.replace(CONTENT_ATTR, () => ` content="${escapeAttr(dict[key])}"`));
}

/**
 * The schema.org description of the page and its person, in the page's language. The English page, served at the
 * site's address, also describes the site itself: search engines read a site's name only from its home page.
 */
function jsonLd(config, lang, pageUrl, dict) {
  const p = config.person;
  const website = {
    '@type': 'WebSite',
    '@id': `${config.url}#website`,
    name: p.name,
    alternateName: [p.alternateName, new URL(config.url).host],
    url: config.url,
  };
  const profile = {
    '@type': 'ProfilePage',
    '@id': pageUrl,
    url: pageUrl,
    name: dict.metaTitle,
    inLanguage: lang,
    mainEntity: {
      '@type': 'Person',
      '@id': `${config.url}#person`,
      name: p.name,
      alternateName: p.alternateName,
      jobTitle: dict.jobTitle,
      url: config.url,
      address: { '@type': 'PostalAddress', addressLocality: p.locality, addressRegion: p.region, addressCountry: p.country },
      sameAs: Object.values(config.links),
    },
  };
  const data = { '@context': 'https://schema.org', '@graph': lang === 'en' ? [website, profile] : [profile] };
  return JSON.stringify(data, null, 2).replace(/</g, '\\u003c');
}

/** Loads the sources and checks the Spanish copy has exactly the markup's keys. */
function sources() {
  const config = JSON.parse(read('site.json'));
  if (!/^https:\/\/[^/]+\/$/.test(config.url)) throw new Error(`site.json url must be https://<host>/: ${config.url}`);
  const template = read('index.html');
  const { en, altKeys } = english(template);
  const es = JSON.parse(read('es.json'));
  const missing = Object.keys(en).filter((k) => !(k in es));
  const extra = Object.keys(es).filter((k) => !(k in en));
  if (missing.length || extra.length) {
    throw new Error(`src/es.json does not match the markup's keys — missing: ${missing.join(', ') || 'none'}; `
      + `not in the markup: ${extra.join(', ') || 'none'}`);
  }
  for (const [k, v] of Object.entries(es)) if (typeof v !== 'string' || !v.trim()) throw new Error(`src/es.json "${k}" is empty`);
  return { config, template, en, es, altKeys, script: read('language.js').trim() };
}

/** One page: the template in `lang`, with its own address, its language link marked and its values filled in. */
function page(src, lang) {
  const { config, template, en, es, script } = src;
  const dict = lang === 'es' ? es : en;
  const urls = { en: config.url, es: `${config.url}es/` };
  const values = {
    lang,
    pageUrl: urls[lang],
    enUrl: urls.en,
    esUrl: urls.es,
    ogImage: `${config.url}assets/og.png`,
    siteName: escapeAttr(config.person.name),
    jsonLd: jsonLd(config, lang, urls[lang], dict),
    languageScript: `\n${script.replace(/^/gm, '    ')}\n  `,
    linkedin: config.links.linkedin,
    github: config.links.github,
    analytics: config.cloudflareToken
      ? `<script type='module' src='${BEACON}' data-cf-beacon='{"token": "${config.cloudflareToken}"}'></script>`
      : '',
  };

  let html = lang === 'es' ? translate(template, es) : template;

  const templateOnly = /^[ \t]*<[^>]*\sdata-template-only[^>]*>\n/gm;
  requireCount(html, templateOnly, 1, 'template-only tags');
  html = html.replace(templateOnly, '');

  const current = new RegExp(` data-lang="${lang}"`, 'g');
  requireCount(html, current, 1, `language link data-lang="${lang}"`);
  html = html.replace(current, ` data-lang="${lang}" aria-current="page"`);

  html = html.replace(/\{\{(\w+)\}\}/g, (all, name) => {
    if (!(name in values)) throw new Error(`unknown {{${name}}} in src/index.html`);
    return values[name];
  });

  requireCount(html, /^<!doctype html>\n/i, 1, 'doctype on the first line');
  return html.replace(/^<!doctype html>\n/i, (d) => `${d}<!-- Generated by tools/build.mjs from src/: edit src/index.html (English) `
    + 'or src/es.json (Spanish), then run node tools/build.mjs. -->\n');
}

function robots(config) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${config.url}sitemap.xml\n`;
}

function sitemap(config) {
  const urls = { en: config.url, es: `${config.url}es/` };
  const alternates = [
    ...Object.entries(urls).map(([lang, href]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>`),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${urls.en}"/>`,
  ].join('\n');
  const entries = Object.values(urls).map((loc) => `  <url>\n    <loc>${loc}</loc>\n${alternates}\n  </url>`).join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
    + `${entries}\n</urlset>\n`;
}

/** Every generated file, by its path from the repository root, with its content. */
export function render() {
  const src = sources();
  return {
    files: {
      'index.html': page(src, 'en'),
      'es/index.html': page(src, 'es'),
      'robots.txt': robots(src.config),
      'sitemap.xml': sitemap(src.config),
    },
  };
}

/**
 * The copy of each language, key → plain text: English from the markup, Spanish from src/es.json; and `altKeys`, the
 * keys whose copy is an image's alt rather than text on the page.
 */
export function dictionaries() {
  const { en, es, altKeys } = sources();
  return { en, es, altKeys };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [file, content] of Object.entries(render().files)) {
    const abs = path.join(ROOT, file);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
    console.log(`wrote ${file} (${Buffer.byteLength(content)} bytes)`);
  }
}
