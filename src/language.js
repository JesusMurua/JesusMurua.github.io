// Inlined into the <head> of both pages by tools/build.mjs. It remembers the language the visitor picks with the
// ES / EN links, and sends a visit to the English page to the Spanish one when the visitor saved Spanish, or saved
// nothing and their browser lists Spanish. It never leaves the Spanish page.
(() => {
  const KEY = 'jm-lang';
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // Storage blocked: the choice is not remembered, and the browser's languages decide.
  }

  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[data-lang]') : null;
    if (!link) return;
    try {
      localStorage.setItem(KEY, link.dataset.lang);
    } catch {
      // Storage blocked: the link still goes to its page; the choice won't persist.
    }
  });

  if (document.documentElement.lang !== 'en' || saved === 'en') return;
  const languages = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
  const prefersEs = saved === 'es' || languages.some((l) => String(l).toLowerCase().startsWith('es'));
  // The Spanish page's path comes from its hreflang link above this script, so the path is written once; a link that
  // names this same page must not send the visitor around in a loop.
  const es = document.querySelector('link[rel="alternate"][hreflang="es"]');
  const target = es ? new URL(es.href).pathname : null;
  if (prefersEs && target && target !== location.pathname) location.replace(target);
})();
