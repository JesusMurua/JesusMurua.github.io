/**
 * @file Keeps the year-based content of the personal site current. Each language is its own page (/ and /es/,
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

  renderYears();
  renderCopyrightYear();
})();
