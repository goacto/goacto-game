/**
 * Five unlockable Focus Badges for the Mindscape web shell.
 * Unlocks persist in localStorage and travel inside MSC1. Save Codes.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GoactoFocusBadges = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'mindscape:badges:v1';
  const DAILY_KEY = 'mindscape:daily:v1';
  const NIGHT_KEY = 'mindscape:nightlight:v1';
  const SHELF_TITLE = 'Focus Badges';

  const BADGES = [
    {
      id: 'quiet-ring',
      name: 'Quiet Ring',
      hint: 'Complete 1 Breath Ring.',
    },
    {
      id: 'warm-lantern',
      name: 'Warm Lantern',
      hint: 'Infuse 1 Lantern Stage.',
    },
    {
      id: 'daily-light',
      name: 'Daily Light',
      hint: 'Complete the Daily Contribution Challenge.',
    },
    {
      id: 'seven-lanterns',
      name: 'Seven Lanterns',
      hint: 'Light all 7 lanterns on our streak.',
    },
    {
      id: 'evening-glow',
      name: 'Evening Glow',
      hint: 'Turn on Nightlight Ambient Mode.',
    },
  ];

  function emptyState() {
    return { unlocked: {} };
  }

  function readBadges(storage) {
    if (!storage || typeof storage.getItem !== 'function') return emptyState();
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || !data.unlocked || typeof data.unlocked !== 'object') {
        return emptyState();
      }
      const unlocked = {};
      BADGES.forEach(function (badge) {
        if (data.unlocked[badge.id]) unlocked[badge.id] = String(data.unlocked[badge.id]);
      });
      return { unlocked: unlocked };
    } catch (err) {
      return emptyState();
    }
  }

  function writeBadges(storage, state) {
    if (!storage || typeof storage.setItem !== 'function') return state;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      /* localStorage can throw in private modes */
    }
    return state;
  }

  function readDailySnapshot(storage) {
    if (!storage || typeof storage.getItem !== 'function') return {};
    try {
      const raw = storage.getItem(DAILY_KEY);
      if (!raw) return {};
      const data = JSON.parse(raw);
      return data && typeof data === 'object' ? data : {};
    } catch (err) {
      return {};
    }
  }

  function nightlightOn(storage) {
    if (!storage || typeof storage.getItem !== 'function') return false;
    try {
      return storage.getItem(NIGHT_KEY) === '1';
    } catch (err) {
      return false;
    }
  }

  function earnedNow(storage) {
    const daily = readDailySnapshot(storage);
    const earned = {};
    if (daily.breathRing === true) earned['quiet-ring'] = true;
    if (daily.lanternStage === true) earned['warm-lantern'] = true;
    if (daily.completedToday === true) earned['daily-light'] = true;
    if (Number(daily.streak) >= 7) earned['seven-lanterns'] = true;
    if (nightlightOn(storage)) earned['evening-glow'] = true;
    return earned;
  }

  function evaluateBadges(storage, now) {
    const prev = readBadges(storage);
    const earned = earnedNow(storage);
    const stamp = (now instanceof Date ? now : new Date()).toISOString();
    const unlocked = {};
    BADGES.forEach(function (badge) {
      if (prev.unlocked[badge.id]) unlocked[badge.id] = prev.unlocked[badge.id];
      else if (earned[badge.id]) unlocked[badge.id] = stamp;
    });
    return writeBadges(storage, { unlocked: unlocked });
  }

  function unlockedCount(state) {
    const data = state && state.unlocked ? state.unlocked : {};
    return BADGES.filter(function (badge) { return !!data[badge.id]; }).length;
  }

  function badgeById(id) {
    for (let i = 0; i < BADGES.length; i += 1) {
      if (BADGES[i].id === id) return BADGES[i];
    }
    return null;
  }

  function applyBadgeShelf(root, state) {
    if (!root || typeof root.querySelectorAll !== 'function') return state;
    const unlocked = state && state.unlocked ? state.unlocked : {};
    const buttons = root.querySelectorAll('[data-badge]');
    for (let i = 0; i < buttons.length; i += 1) {
      const btn = buttons[i];
      const id = btn.getAttribute('data-badge');
      const badge = badgeById(id);
      const on = !!(badge && unlocked[id]);
      if (typeof btn.setAttribute === 'function') {
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.setAttribute('data-unlocked', on ? '1' : '0');
        if (badge) {
          btn.setAttribute('aria-label', on ? (badge.name + ', unlocked') : (badge.name + ', locked. ' + badge.hint));
        }
      }
    }
    const countEl = root.querySelector ? root.querySelector('[data-badge-count]') : null;
    if (countEl) countEl.textContent = SHELF_TITLE + ': ' + unlockedCount(state) + ' of ' + BADGES.length;
    return state;
  }

  function bindFocusBadges(doc, storage, win) {
    const root = doc || (typeof document !== 'undefined' ? document : null);
    if (!root) return null;
    const target = win || (typeof window !== 'undefined' ? window : null);
    const shelves = root.querySelectorAll ? root.querySelectorAll('[data-badge-shelf]') : [];

    function refresh() {
      const state = evaluateBadges(storage);
      for (let i = 0; i < shelves.length; i += 1) applyBadgeShelf(shelves[i], state);
      return state;
    }

    const buttons = root.querySelectorAll ? root.querySelectorAll('[data-badge]') : [];
    for (let i = 0; i < buttons.length; i += 1) {
      if (typeof buttons[i].addEventListener !== 'function') continue;
      buttons[i].addEventListener('click', function () {
        const id = buttons[i].getAttribute('data-badge');
        const badge = badgeById(id);
        const state = readBadges(storage);
        const status = root.querySelector ? root.querySelector('[data-badge-status]') : null;
        if (!badge || !status) return;
        status.textContent = state.unlocked[id]
          ? (badge.name + ' is ours. ' + badge.hint)
          : (badge.name + ' is waiting. ' + badge.hint);
      });
    }

    if (target && typeof target.addEventListener === 'function') {
      target.addEventListener('mindscape:save-imported', refresh);
      target.addEventListener('mindscape:loop-updated', refresh);
    }

    refresh();
    return { refresh: refresh, evaluateBadges: function () { return evaluateBadges(storage); } };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    SHELF_TITLE: SHELF_TITLE,
    BADGES: BADGES,
    emptyState: emptyState,
    readBadges: readBadges,
    writeBadges: writeBadges,
    evaluateBadges: evaluateBadges,
    unlockedCount: unlockedCount,
    badgeById: badgeById,
    applyBadgeShelf: applyBadgeShelf,
    bindFocusBadges: bindFocusBadges,
  };
});
