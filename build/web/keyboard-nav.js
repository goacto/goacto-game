/**
 * Keyboard navigation across Mindscape web shell stations.
 * Arrow keys move within a station group. Tab, Enter, and Space stay native.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GoactoKeyboardNav = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STATION_SELECTOR = '[data-station]';
  const GROUP_SELECTOR = '[data-station-group]';
  const ARROW_KEYS = {
    ArrowLeft: -1,
    ArrowUp: -1,
    ArrowRight: 1,
    ArrowDown: 1,
  };

  function isEditable(el) {
    if (!el) return false;
    const tag = String(el.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'input' || tag === 'select') return true;
    return el.isContentEditable === true;
  }

  function isVisibleStation(el) {
    if (!el) return false;
    if (el.hidden === true) return false;
    if (el.disabled === true) return false;
    if (typeof el.getAttribute === 'function') {
      if (el.getAttribute('hidden') != null) return false;
      if (el.getAttribute('aria-hidden') === 'true') return false;
      if (el.getAttribute('disabled') != null) return false;
    }
    if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;
    return true;
  }

  function listStations(root, group) {
    const scope = group || root;
    if (!scope || typeof scope.querySelectorAll !== 'function') return [];
    const nodes = scope.querySelectorAll(STATION_SELECTOR);
    const out = [];
    for (let i = 0; i < nodes.length; i += 1) {
      if (isVisibleStation(nodes[i])) out.push(nodes[i]);
    }
    return out;
  }

  function closestGroup(el) {
    if (!el) return null;
    if (typeof el.closest === 'function') return el.closest(GROUP_SELECTOR);
    let node = el;
    while (node) {
      if (node.getAttribute && node.getAttribute('data-station-group') != null) return node;
      node = node.parentNode;
    }
    return null;
  }

  function nextStationIndex(current, length, delta) {
    if (!length) return -1;
    if (current < 0) return delta > 0 ? 0 : length - 1;
    return (current + delta + length) % length;
  }

  function moveStationFocus(stations, active, delta) {
    if (!stations || !stations.length) return null;
    const current = stations.indexOf(active);
    const next = stations[nextStationIndex(current, stations.length, delta)];
    if (next && typeof next.focus === 'function') next.focus();
    return next || null;
  }

  function isActivationKey(key) {
    return key === 'Enter' || key === ' ' || key === 'Spacebar';
  }

  function handleStationKey(event, root) {
    if (!event) return false;
    const key = event.key;
    const target = event.target;
    if (isEditable(target)) return false;
    if (key === 'Tab') return false;
    if (isActivationKey(key)) return false;
    const delta = ARROW_KEYS[key];
    if (!delta) return false;
    const group = closestGroup(target) || root;
    const stations = listStations(root, group);
    if (stations.length < 2) return false;
    if (typeof event.preventDefault === 'function') event.preventDefault();
    moveStationFocus(stations, target, delta);
    return true;
  }

  function markStations(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return 0;
    const ids = [
      '#play-btn',
      '#continue-btn',
      '#breath-ring-btn',
      '#infuse-lantern-btn',
      '#sound-toggle',
      '#nightlight-toggle',
      '#save-code-btn',
      '#save-code-export',
      '#save-code-import',
      '#save-code-input',
      '#book-guide',
      '#ecosystem-games',
      '#hud-breath-ring',
      '#hud-infuse-lantern',
      '#hud-nightlight',
      '#breath-ring-close',
    ];
    let marked = 0;
    ids.forEach(function (selector) {
      const el = root.querySelector(selector);
      if (!el || typeof el.setAttribute !== 'function') return;
      el.setAttribute('data-station', '');
      if (!el.getAttribute('aria-label') && el.textContent) {
        el.setAttribute('aria-label', String(el.textContent).trim());
      }
      marked += 1;
    });
    const badges = root.querySelectorAll('[data-badge]');
    for (let i = 0; i < badges.length; i += 1) {
      badges[i].setAttribute('data-station', '');
      marked += 1;
    }
    return marked;
  }

  function bindKeyboardNav(doc, win) {
    const root = doc || (typeof document !== 'undefined' ? document : null);
    if (!root || typeof root.addEventListener !== 'function') return false;
    markStations(root);
    root.addEventListener('keydown', function (event) {
      handleStationKey(event, root);
    });
    const target = win || (typeof window !== 'undefined' ? window : null);
    if (target && target.document === root) {
      root.documentElement && root.documentElement.setAttribute('data-keyboard-nav', '1');
    }
    return true;
  }

  return {
    STATION_SELECTOR: STATION_SELECTOR,
    GROUP_SELECTOR: GROUP_SELECTOR,
    isEditable: isEditable,
    isVisibleStation: isVisibleStation,
    listStations: listStations,
    closestGroup: closestGroup,
    nextStationIndex: nextStationIndex,
    moveStationFocus: moveStationFocus,
    isActivationKey: isActivationKey,
    handleStationKey: handleStationKey,
    markStations: markStations,
    bindKeyboardNav: bindKeyboardNav,
  };
});
