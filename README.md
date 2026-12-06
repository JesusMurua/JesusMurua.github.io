# jesusmurua.github.io

Personal site of **Jesús Murúa**, Senior Full-Stack Developer (Angular · .NET).
Live at **<https://jesusmurua.github.io>** (English) and **<https://jesusmurua.github.io/es/>** (Spanish).

## How it is made

No framework. GitHub Pages serves the repository root as it is, so the pages it serves are committed. Two of them, and
the files that tell search engines about them, are **generated** from `src/` by `tools/build.mjs`:

| File | What it is |
| --- | --- |
| `src/index.html` | The markup, with the English copy. **Edit the English here.** |
| `src/es.json` | The Spanish copy, by key. **Edit the Spanish here.** |
| `src/site.json` | The one place the site's address is written, with the analytics token, the Search Console file name, the person (for search results: their name is also the site's name, in the home page's `WebSite` JSON-LD and in both pages' `og:site_name`) and the LinkedIn and GitHub links. Moving the site to another address is this file's `url` and a build. |
| `src/language.js` | Keeps the visitor's language: inlined into both pages by the build. |
| `index.html`, `es/index.html`, `robots.txt`, `sitemap.xml` | **Generated. Do not edit:** the next build overwrites them, and the check is red while they differ from what the build renders. |
| `styles.css`, `main.js` | Served as they are. `main.js` keeps the timeline and copyright years current, and swaps an image with `data-animated-src` from its still to its animation once a visitor who allows motion scrolls to it. |
| `favicon.svg`, `assets/` | Logo, favicons (`assets/favicon-96.png` is the one a search result can show: Google does not take SVG and wants a square side that is a multiple of 48; it is `favicon.svg` rendered at 96×96 by the Chromium in `tools/`, and the commit that added it has the command), social preview image, the Fino icon, the Fino card's screens (`assets/fino/`, copied from Fino's landing page and the GitHub profile, never linked to them) and the certification issuers' logos (`assets/logos/`). |
| `google4773cba5e3b5e824.html` | Google Search Console's ownership file. Served as it is; the build never touches it. |
| `.nojekyll` | Tells GitHub Pages to skip Jekyll and serve files directly |

## Editing copy

Every element whose text changes with the language carries `data-i18n="key"` in `src/index.html` and holds only
text; `src/es.json` has the Spanish for the same key. A tag whose `content` attribute changes (the description and the
social preview) carries `data-i18n-content="key"`, and an image whose `alt` changes (the screens in the Fino card)
carries `data-i18n-alt="key"` next to its English `alt`. After editing, from `tools/`:

```bash
node build.mjs
```

The build refuses, naming the reason, when the two languages do not have the same keys, when a `data-i18n` element
holds markup, when a `data-i18n-content` or `data-i18n-alt` sits on a tag without exactly one `content` or `alt`, when
a translated `alt` is empty, or when the markup uses a `{{value}}` it does not know.

A first visit to `/` from a browser that lists Spanish goes to `/es/`; the ES / EN links remember the choice. `/es/`
never sends anyone back.

Years update themselves: the chart labels run from 2016 to the current year (from November on they already show the
coming year), and the footer year is always current.

## Checking

Set up once, from `tools/`: `npm ci`, then `npx playwright install chromium`.

| Script | What it does |
| --- | --- |
| `node serve.mjs [--port 8000]` | Serves the repository root like GitHub Pages, at `http://localhost:8000/` |
| `node check-site.mjs [--url <base>] [--shots <dir>]` | Reads the served site as a crawler and as a visitor, and exits 1 naming each assertion that fails. `--url` defaults to the published site; point it at the local server before publishing. Its header lists the assertions and the blind spots. Its browser never reaches Cloudflare's analytics, so a run is not a visit. |
| `node compare-shots.mjs <before> <after>` | Compares two `--shots` folders pixel by pixel outside the certifications section |

## Optional technology icons

Each group in the Stack section has an empty `<span class="stack-group__logos">` slot. It is hidden while empty. To show
technology icons, add an icon library to the `<head>` of `src/index.html` and place the icon elements inside those
slots.
