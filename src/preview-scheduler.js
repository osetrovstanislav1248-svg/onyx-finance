/* ONYX 132: coalesce expensive previews; never defer financial writes. */
(function () {
  'use strict';
  function debounce(fn, delay) {
    let timer;
    return function () {
      clearTimeout(timer);
      timer = setTimeout(fn, delay);
    };
  }
  function bindPreview(id, fn, delay) {
    const field = document.getElementById(id);
    if (!field) return;
    const run = debounce(fn, delay);
    let composing = false;
    field.addEventListener('compositionstart', () => { composing = true; });
    field.addEventListener('compositionend', () => { composing = false; run(); });
    field.addEventListener('input', () => { if (!composing) run(); });
  }
  function init() {
    bindPreview('historySearch', () => window.renderHistory(), 220);
    ['simCapital','simIncome','simExpense','simReturn','simInflation'].forEach(id =>
      bindPreview(id, () => window.renderSimulator(), 180));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();