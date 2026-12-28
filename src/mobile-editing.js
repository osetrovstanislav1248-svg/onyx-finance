/* ONYX 131: keyboard-safe mobile editing. No financial data is stored here. */
(function () {
  'use strict';
  const doc = document, root = doc.documentElement, vv = window.visualViewport;
  const editable = el => el instanceof HTMLElement && el.matches('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]),textarea');
  let frame = 0, active = null;
  function viewportBottom() { return vv ? vv.offsetTop + vv.height : window.innerHeight; }
  function reveal() {
    frame = 0;
    if (!active || doc.activeElement !== active || !active.isConnected) return;
    const rect = active.getBoundingClientRect(), bottom = viewportBottom() - 16;
    const top = (vv ? vv.offsetTop : 0) + 16;
    const delta = rect.bottom > bottom ? rect.bottom - bottom : rect.top < top ? rect.top - top : 0;
    if (Math.abs(delta) > 1) window.scrollBy({top:delta, behavior:'instant'});
  }
  function schedule() {
    if (!active || frame) return;
    frame = window.requestAnimationFrame(reveal);
  }
  doc.addEventListener('focusin', e => {
    if (!editable(e.target)) return;
    active = e.target;
    root.classList.add('onyx-editing');
    schedule();
  });
  doc.addEventListener('focusout', () => {
    window.setTimeout(() => {
      active = editable(doc.activeElement) ? doc.activeElement : null;
      if (active) schedule(); else root.classList.remove('onyx-editing');
    }, 0);
  });
  if (vv) { vv.addEventListener('resize', schedule); vv.addEventListener('scroll', schedule); }
  window.addEventListener('pageshow', () => {
    active = editable(doc.activeElement) ? doc.activeElement : null;
    root.classList.toggle('onyx-editing', !!active);
    if (active) schedule();
  });
})();