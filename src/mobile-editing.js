/* ONYX 142: stable, keyboard-aware editing shared by every form and category. */
(function () {
  'use strict';
  const doc = document, root = doc.documentElement, vv = window.visualViewport;
  const editable = el => el instanceof HTMLElement && el.matches(
    'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]),textarea,select'
  );
  let settleTimer = 0, frame = 0, active = null, focusVersion = 0;

  function cancelPending() {
    window.clearTimeout(settleTimer);
    if (frame && window.cancelAnimationFrame) window.cancelAnimationFrame(frame);
    settleTimer = 0;
    frame = 0;
  }

  function revealFocusedField(version) {
    frame = 0;
    const field = active;
    if (version !== focusVersion || !field || doc.activeElement !== field || !field.isConnected) return;
    const viewportTop = vv ? vv.offsetTop : 0;
    const viewportBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    const rect = field.getBoundingClientRect();
    const safeTop = viewportTop + 14;
    const safeBottom = viewportBottom - 18;
    let delta = 0;
    if (rect.bottom > safeBottom) delta = rect.bottom - safeBottom;
    else if (rect.top < safeTop) delta = rect.top - safeTop;
    // One correction after the keyboard settles; never chase every animation frame.
    if (Math.abs(delta) >= 12) window.scrollBy(0, delta);
  }

  function scheduleAfterKeyboardSettles(delay) {
    if (!active) return;
    window.clearTimeout(settleTimer);
    const version = focusVersion;
    settleTimer = window.setTimeout(() => {
      settleTimer = 0;
      if (version !== focusVersion || !active) return;
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => revealFocusedField(version));
    }, delay);
  }

  doc.addEventListener('focusin', event => {
    if (!editable(event.target)) return;
    active = event.target;
    focusVersion++;
    root.classList.add('onyx-editing');
    // Let iOS finish presenting the keyboard before measuring or scrolling.
    scheduleAfterKeyboardSettles(320);
  }, true);

  doc.addEventListener('focusout', () => {
    window.setTimeout(() => {
      const next = editable(doc.activeElement) ? doc.activeElement : null;
      if (next) {
        active = next;
        focusVersion++;
        scheduleAfterKeyboardSettles(180);
      } else {
        active = null;
        focusVersion++;
        cancelPending();
        root.classList.remove('onyx-editing');
      }
    }, 0);
  }, true);

  if (vv) {
    vv.addEventListener('resize', () => {
      // Keyboard resize events arrive in bursts. Wait for the final frame instead
      // of repeatedly scrolling while the viewport is animating.
      scheduleAfterKeyboardSettles(220);
    }, { passive: true });
    // Deliberately do not listen to visualViewport.scroll: scrolling the field
    // must never trigger another measurement/scroll feedback loop.
  }

  window.addEventListener('pageshow', () => {
    active = editable(doc.activeElement) ? doc.activeElement : null;
    root.classList.toggle('onyx-editing', !!active);
    if (active) {
      focusVersion++;
      scheduleAfterKeyboardSettles(260);
    }
  });

  window.addEventListener('pagehide', () => {
    focusVersion++;
    cancelPending();
  });
})();
