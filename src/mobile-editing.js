/* OSETR: keyboard-aware editing for nested mobile forms and iOS. */
(function () {
  'use strict';
  const doc = document, root = doc.documentElement, vv = window.visualViewport;
  const editable = el => el instanceof HTMLElement && el.matches(
    'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]),textarea,select'
  );
  let settleTimer = 0, frame = 0, active = null, focusVersion = 0;

  function cancelPending() {
    window.clearTimeout(settleTimer);
    if (frame) window.cancelAnimationFrame(frame);
    settleTimer = 0;
    frame = 0;
  }

  function scrollableAncestor(field) {
    for (let node = field.parentElement; node && node !== doc.body; node = node.parentElement) {
      const style = window.getComputedStyle(node);
      const canScroll = /(auto|scroll|overlay)/.test(style.overflowY) &&
        node.scrollHeight > node.clientHeight + 1;
      if (canScroll) return node;
    }
    return null;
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
    let delta = rect.bottom > safeBottom ? rect.bottom - safeBottom :
      rect.top < safeTop ? rect.top - safeTop : 0;
    if (Math.abs(delta) < 12) return;

    // Prefer the nearest scrollable form/panel. Scrolling the document when a
    // modal or drawer owns the scroll position leaves the focused field hidden.
    const container = scrollableAncestor(field);
    if (container) {
      const bounds = container.getBoundingClientRect();
      const top = Math.max(safeTop, bounds.top + 12);
      const bottom = Math.min(safeBottom, bounds.bottom - 12);
      const localDelta = rect.bottom > bottom ? rect.bottom - bottom :
        rect.top < top ? rect.top - top : 0;
      if (Math.abs(localDelta) >= 8) {
        container.scrollTop += localDelta;
        return;
      }
    }
    window.scrollBy(0, delta);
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
    scheduleAfterKeyboardSettles(320);
  }, true);

  // A manual touch/drag after focusing a field means the user is taking
  // control of the page position. Cancel delayed keyboard corrections so they
  // cannot pull the document back to the previously focused input.
  doc.addEventListener('touchstart', event => {
    if (!active || !event.touches || event.touches.length !== 1) return;
    if (editable(event.target)) return;
    focusVersion++;
    cancelPending();
  }, { passive: true, capture: true });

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
    vv.addEventListener('resize', () => scheduleAfterKeyboardSettles(220), { passive: true });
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
