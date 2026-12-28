/* ONYX 139: low-jank keyboard handling for mobile forms. */
(function () {
  'use strict';
  const doc = document, root = doc.documentElement, vv = window.visualViewport;
  const editable = el => el instanceof HTMLElement && el.matches(
    'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]),textarea'
  );
  let frame = 0, resizeTimer = 0, active = null;

  function viewportBottom() {
    return vv ? vv.offsetTop + vv.height : window.innerHeight;
  }

  function reveal() {
    frame = 0;
    const field = active;
    if (!field || doc.activeElement !== field || !field.isConnected) return;
    const rect = field.getBoundingClientRect();
    const top = (vv ? vv.offsetTop : 0) + 12;
    const bottom = viewportBottom() - 12;
    let delta = 0;
    if (rect.bottom > bottom) delta = rect.bottom - bottom;
    else if (rect.top < top) delta = rect.top - top;
    // Ignore sub-pixel viewport jitter; it otherwise causes repeated scroll/layout work.
    if (Math.abs(delta) >= 8) window.scrollBy({ top: delta, behavior: 'instant' });
  }

  function schedule() {
    if (!active || frame) return;
    frame = window.requestAnimationFrame(reveal);
  }

  function onViewportResize() {
    // iOS emits a burst of visualViewport resize events while its keyboard animates.
    // Coalesce that burst and never react to visualViewport scroll: our own scroll
    // must not feed back into another layout measurement/scroll cycle.
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(schedule, 90);
  }

  doc.addEventListener('focusin', event => {
    if (!editable(event.target)) return;
    active = event.target;
    root.classList.add('onyx-editing');
    schedule();
  });

  doc.addEventListener('focusout', () => {
    window.setTimeout(() => {
      active = editable(doc.activeElement) ? doc.activeElement : null;
      if (active) schedule();
      else root.classList.remove('onyx-editing');
    }, 0);
  });

  if (vv) vv.addEventListener('resize', onViewportResize, { passive: true });

  window.addEventListener('pageshow', () => {
    active = editable(doc.activeElement) ? doc.activeElement : null;
    root.classList.toggle('onyx-editing', !!active);
    if (active) schedule();
  });

  window.addEventListener('pagehide', () => {
    window.clearTimeout(resizeTimer);
    if (frame && window.cancelAnimationFrame) window.cancelAnimationFrame(frame);
    frame = 0;
  });
})();
