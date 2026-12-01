# jesusmurua.github.io

Personal site of **Jesús Murúa**, Senior Full-Stack Developer (Angular · .NET).
Live at **https://jesusmurua.github.io**

## Stack

No frameworks and no build step. GitHub Pages serves the files as they are.

| File | What it does |
|---|---|
| `index.html` | Semantic markup. The English copy lives here. |
| `styles.css` | Native modern CSS: custom properties, nesting, `clamp()`, 8px spacing scale |
| `main.js` | EN/ES switching (detects the browser language and remembers the choice), timeline years and copyright year |
| `favicon.svg`, `assets/` | Logo, favicons, social preview image and the Fino icon |
| `.nojekyll` | Tells GitHub Pages to skip Jekyll and serve files directly |

## Editing copy

- **English:** edit the text directly in `index.html`.
- **Spanish:** edit the matching key in the `ES` object in `main.js`. Each translatable element has a `data-i18n="key"` attribute.

Years update themselves: the chart labels run from 2016 to the current year (from November on they already show the coming year), and the footer year is always current.

## Optional technology icons

Each group in the Stack section has an empty `<span class="stack-group__logos">` slot. It is hidden while empty. To show technology icons, add an icon library to the `<head>` of `index.html` and place the icon elements inside those slots.

## Local preview

```bash
python3 -m http.server 8000
# open http://localhost:8000
```
