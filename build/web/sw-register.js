/**
 * Safe service worker registration helper for the Mindscape web shell.
 * Registers /sw.js only when the browser supports service workers.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GoactoServiceWorker = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SW_URL = '/sw.js';
  const SW_SCOPE = '/';

  function supportsServiceWorker(nav) {
    return !!(
      nav &&
      'serviceWorker' in nav &&
      nav.serviceWorker &&
      typeof nav.serviceWorker.register === 'function'
    );
  }

  function registerServiceWorker(win) {
    const target = win || (typeof window !== 'undefined' ? window : null);
    if (!target) return Promise.resolve(null);
    const nav = target.navigator;
    if (!supportsServiceWorker(nav)) return Promise.resolve(null);
    try {
      return Promise.resolve(nav.serviceWorker.register(SW_URL, { scope: SW_SCOPE })).catch(function () {
        return null;
      });
    } catch (err) {
      return Promise.resolve(null);
    }
  }

  function registerOnWindowLoad(win) {
    const target = win || (typeof window !== 'undefined' ? window : null);
    if (!target) return Promise.resolve(null);

    const run = function () {
      if (!supportsServiceWorker(target.navigator)) return Promise.resolve(null);
      return registerServiceWorker(target);
    };

    if (target.document && target.document.readyState === 'complete') {
      return Promise.resolve().then(run);
    }

    return new Promise(function (resolve) {
      const onLoad = function () {
        if (typeof target.removeEventListener === 'function') {
          target.removeEventListener('load', onLoad);
        }
        resolve(run());
      };
      if (typeof target.addEventListener === 'function') {
        target.addEventListener('load', onLoad);
      } else {
        resolve(run());
      }
    });
  }

  return {
    SW_URL: SW_URL,
    SW_SCOPE: SW_SCOPE,
    supportsServiceWorker: supportsServiceWorker,
    registerServiceWorker: registerServiceWorker,
    registerOnWindowLoad: registerOnWindowLoad,
  };
});
