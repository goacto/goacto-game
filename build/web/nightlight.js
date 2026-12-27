/**
 * Cozy Nightlight Ambient Mode for the Mindscape web shell.
 * One tap warms the canvas palette and dims glare for evening play.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GoactoNightlight = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'mindscape:nightlight:v1';
  const ON_VALUE = '1';
  const OFF_VALUE = '0';
  const BODY_CLASS = 'nightlight';

  function readNightlight(storage) {
    if (!storage || typeof storage.getItem !== 'function') return false;
    try {
      return storage.getItem(STORAGE_KEY) === ON_VALUE;
    } catch (err) {
      return false;
    }
  }

  function writeNightlight(storage, on) {
    const next = on === true;
    if (!storage || typeof storage.setItem !== 'function') return next;
    try {
      storage.setItem(STORAGE_KEY, next ? ON_VALUE : OFF_VALUE);
    } catch (err) {
      /* localStorage can throw in private modes */
    }
    return next;
  }

  function toggleNightlight(storage) {
    return writeNightlight(storage, !readNightlight(storage));
  }

  function prefersReducedMotion(win) {
    const target = win || (typeof window !== 'undefined' ? window : null);
    if (!target || typeof target.matchMedia !== 'function') return false;
    try {
      return target.matchMedia('(prefers-reduced-motion: reduce)').matches === true;
    } catch (err) {
      return false;
    }
  }

  function applyNightlight(btn, on, doc, win) {
    const enabled = on === true;
    const root = doc || (typeof document !== 'undefined' ? document : null);
    const target = win || (typeof window !== 'undefined' ? window : null);
    if (btn && typeof btn.setAttribute === 'function') {
      btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      btn.setAttribute('aria-label', enabled ? 'Nightlight on' : 'Nightlight off');
      btn.textContent = enabled ? 'Nightlight on' : 'Nightlight off';
    }
    if (root && root.body && root.body.classList) {
      if (enabled) root.body.classList.add(BODY_CLASS);
      else root.body.classList.remove(BODY_CLASS);
      if (root.body.setAttribute) {
        root.body.setAttribute('data-nightlight', enabled ? '1' : '0');
      }
    }
    if (root && root.documentElement && root.documentElement.setAttribute) {
      const reduce = prefersReducedMotion(target);
      root.documentElement.setAttribute('data-nightlight-motion', reduce ? 'reduce' : 'full');
    }
    return enabled;
  }

  function bindNightlight(btn, storage, doc, win) {
    if (!btn || typeof btn.addEventListener !== 'function') {
      applyNightlight(btn, readNightlight(storage), doc, win);
      return readNightlight(storage);
    }
    let on = readNightlight(storage);
    applyNightlight(btn, on, doc, win);
    btn.addEventListener('click', function () {
      on = toggleNightlight(storage);
      applyNightlight(btn, on, doc, win);
    });
    const target = win || (typeof window !== 'undefined' ? window : null);
    if (target && typeof target.addEventListener === 'function') {
      target.addEventListener('mindscape:save-imported', function () {
        on = readNightlight(storage);
        applyNightlight(btn, on, doc, win);
      });
    }
    return on;
  }

  function bindNightlightGroup(root, storage, win) {
    const doc = root || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.querySelectorAll !== 'function') return false;
    const buttons = doc.querySelectorAll('[data-nightlight-toggle]');
    const target = win || (typeof window !== 'undefined' ? window : null);
    function syncAll(on) {
      for (let i = 0; i < buttons.length; i += 1) {
        applyNightlight(buttons[i], on, doc, target);
      }
    }
    let on = readNightlight(storage);
    syncAll(on);
    for (let i = 0; i < buttons.length; i += 1) {
      if (typeof buttons[i].addEventListener !== 'function') continue;
      buttons[i].addEventListener('click', function () {
        on = toggleNightlight(storage);
        syncAll(on);
        if (target && typeof target.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
          target.dispatchEvent(new CustomEvent('mindscape:loop-updated'));
        }
      });
    }
    if (target && typeof target.addEventListener === 'function') {
      target.addEventListener('mindscape:save-imported', function () {
        on = readNightlight(storage);
        syncAll(on);
      });
    }
    return on;
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    ON_VALUE: ON_VALUE,
    OFF_VALUE: OFF_VALUE,
    BODY_CLASS: BODY_CLASS,
    readNightlight: readNightlight,
    writeNightlight: writeNightlight,
    toggleNightlight: toggleNightlight,
    prefersReducedMotion: prefersReducedMotion,
    applyNightlight: applyNightlight,
    bindNightlight: bindNightlight,
    bindNightlightGroup: bindNightlightGroup,
  };
});
