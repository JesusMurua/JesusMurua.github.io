/**
 * @file Keeps the year-based content of the personal site current, starts an animated screen only once it is seen,
 * fits the gallery strip to the slide in view and counts it, and opens its screens in a viewer. Each language is its own page (/ and /es/,
 * generated from src/ by tools/build.mjs), so nothing here translates; the language choice lives in src/language.js.
 */

(() => {
  'use strict';

  /** Year the career timeline starts. */
  const START_YEAR = 2016;

  /**
   * Renders the year labels under the chart, from START_YEAR to the end year in steps of two.
   * From November on, the timeline already shows the coming year.
   */
  function renderYears() {
    const container = document.getElementById('years');
    if (!container) return;
    const now = new Date();
    const endYear = now.getFullYear() + (now.getMonth() >= 10 ? 1 : 0);

    const years = [];
    for (let y = START_YEAR; y < endYear; y += 2) years.push(y);
    if (years[years.length - 1] !== endYear) years.push(endYear);

    container.replaceChildren(
      ...years.map((y) => {
        const span = document.createElement('span');
        span.textContent = String(y);
        return span;
      })
    );
  }

  /** Keeps the copyright year current. */
  function renderCopyrightYear() {
    const el = document.getElementById('year');
    if (el) el.textContent = String(new Date().getFullYear());
  }

  /**
   * Swaps each image that carries data-animated-src from its still (its src) to its animation the first time it comes
   * into view, so only a visitor who reaches it downloads the animation (1.4 MB). A visitor who asked for less motion,
   * or whose browser runs no script, keeps the still.
   */
  function animateWhenSeen() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const images = document.querySelectorAll('img[data-animated-src]');
    if (!images.length || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        entry.target.src = entry.target.dataset.animatedSrc;
      }
    });
    images.forEach((img) => observer.observe(img));
  }

  /**
   * Follows the slide nearest the strip's centre: the strip takes that slide's height, so a short screen is not framed
   * by the tallest one's, and the «1 of 3» under it shows its number. Without a script the strip keeps the tallest
   * slide's height and the counter stays hidden; where the gallery is not a strip (wider screens, no scroll snap), the
   * height is left to the layout and CSS hides the counter.
   */
  function followSlides() {
    const strip = document.querySelector('[data-gallery]');
    const counter = document.querySelector('[data-gallery-count]');
    if (!strip || !counter) return;
    const slides = [...strip.children];
    const current = counter.querySelector('[data-gallery-current]');
    counter.querySelector('[data-gallery-total]').textContent = String(slides.length);
    strip.dataset.fit = '';
    const update = () => {
      const middle = strip.scrollLeft + strip.clientWidth / 2;
      let nearest = 0;
      slides.forEach((slide, i) => {
        const distance = (s) => Math.abs(s.offsetLeft + s.offsetWidth / 2 - middle);
        if (distance(slide) < distance(slides[nearest])) nearest = i;
      });
      current.textContent = String(nearest + 1);
      if (getComputedStyle(strip).scrollSnapType === 'none') {
        strip.style.removeProperty('height');
        return;
      }
      // The slide's height plus whatever the strip's own scrollbar takes, in pixels.
      strip.style.height = `${slides[nearest].offsetHeight + strip.offsetHeight - strip.clientHeight}px`;
    };
    strip.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    strip.querySelectorAll('img').forEach((img) => img.addEventListener('load', update));
    update();
    counter.hidden = false;
  }

  /**
   * Opens a gallery link in the viewer dialog instead of on its own: its file, or the image's animation when motion is
   * allowed, with the image's alt. ← and → (and the buttons) move through the gallery, Esc closes, and the focus goes
   * back to the link that opened it. The large file is requested only when shown.
   */
  function openInViewer() {
    const dialog = document.querySelector('[data-viewer]');
    const links = [...document.querySelectorAll('[data-gallery] a[href]')];
    if (!dialog || !links.length || typeof dialog.showModal !== 'function') return;
    const image = dialog.querySelector('img');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0;
    let opener = null;

    const show = (i) => {
      index = (i + links.length) % links.length;
      const thumbnail = links[index].querySelector('img');
      const animation = thumbnail?.dataset.animatedSrc;
      image.src = animation && !reduce.matches ? animation : links[index].href;
      image.alt = thumbnail?.alt ?? '';
    };

    links.forEach((link, i) => link.addEventListener('click', (event) => {
      event.preventDefault();
      opener = link;
      show(i);
      dialog.showModal();
    }));
    dialog.querySelector('[data-viewer-prev]').addEventListener('click', () => show(index - 1));
    dialog.querySelector('[data-viewer-next]').addEventListener('click', () => show(index + 1));
    dialog.querySelector('[data-viewer-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') show(index - 1);
      else if (event.key === 'ArrowRight') show(index + 1);
    });
    dialog.addEventListener('close', () => {
      image.removeAttribute('src');
      opener?.focus();
    });
  }

  renderYears();
  renderCopyrightYear();
  animateWhenSeen();
  followSlides();
  openInViewer();
})();
