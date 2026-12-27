/**
 * Daily Contribution Challenge and 7-Day Lantern Streak for the Mindscape web shell.
 * A forgiving mini-goal lives in localStorage and travels inside MSC1. Save Codes.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GoactoDailyChallenge = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'mindscape:daily:v1';
  const GOAL_TEXT = 'Complete 1 Breath Ring or Infuse 1 Lantern Stage today';
  const TITLE_TEXT = 'Daily Contribution Challenge';
  const STREAK_LABEL = '7-Day Lantern Streak';
  const LANTERN_COUNT = 7;
  const GRACE_GAP_DAYS = 2;

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function localDay(date) {
    const d = date instanceof Date ? date : new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseDay(day) {
    const parts = String(day || '').split('-');
    if (parts.length !== 3) return null;
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    const d = Number(parts[2]);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  }

  function daysBetween(fromDay, toDay) {
    const a = parseDay(fromDay);
    const b = parseDay(toDay);
    if (!a || !b) return null;
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function emptyState(today) {
    return {
      day: today || localDay(),
      breathRing: false,
      lanternStage: false,
      completedToday: false,
      lastCompletedDay: '',
      streak: 0,
      completedDays: [],
    };
  }

  function uniqueDays(list) {
    const seen = {};
    const out = [];
    (list || []).forEach(function (day) {
      const key = String(day || '');
      if (!key || seen[key]) return;
      seen[key] = true;
      out.push(key);
    });
    return out.slice(-14);
  }

  function normalizeState(raw, today) {
    const day = today || localDay();
    const base = emptyState(day);
    if (!raw || typeof raw !== 'object') return base;
    const lastCompletedDay = typeof raw.lastCompletedDay === 'string' ? raw.lastCompletedDay : '';
    const streak = Math.max(0, Math.floor(Number(raw.streak) || 0));
    const completedDays = uniqueDays(Array.isArray(raw.completedDays) ? raw.completedDays : []);
    const sameDay = raw.day === day;
    return {
      day: day,
      breathRing: sameDay && raw.breathRing === true,
      lanternStage: sameDay && raw.lanternStage === true,
      completedToday: sameDay && raw.completedToday === true,
      lastCompletedDay: lastCompletedDay,
      streak: streak,
      completedDays: completedDays,
    };
  }

  function readDaily(storage, now) {
    const today = localDay(now);
    if (!storage || typeof storage.getItem !== 'function') return emptyState(today);
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return emptyState(today);
      return normalizeState(JSON.parse(raw), today);
    } catch (err) {
      return emptyState(today);
    }
  }

  function writeDaily(storage, state) {
    if (!storage || typeof storage.setItem !== 'function') return state;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      /* localStorage can throw in private modes */
    }
    return state;
  }

  function nextStreak(prev, today) {
    const last = prev.lastCompletedDay;
    const current = Math.max(0, Math.floor(Number(prev.streak) || 0));
    if (!last) return 1;
    if (last === today) return Math.max(1, current);
    const gap = daysBetween(last, today);
    if (gap === 1) return current + 1;
    if (gap === GRACE_GAP_DAYS) return current + 1;
    return 1;
  }

  function lanternsLit(state) {
    const streak = Math.max(0, Math.floor(Number(state && state.streak) || 0));
    return Math.min(LANTERN_COUNT, streak);
  }

  function streakPaused(state, now) {
    const today = localDay(now);
    if (!state || !state.lastCompletedDay) return false;
    if (state.completedToday) return false;
    const gap = daysBetween(state.lastCompletedDay, today);
    return gap != null && gap >= 1;
  }

  function completeAction(storage, action, now) {
    const today = localDay(now);
    const prev = readDaily(storage, now);
    const next = {
      day: today,
      breathRing: prev.breathRing || action === 'breath',
      lanternStage: prev.lanternStage || action === 'lantern',
      completedToday: prev.completedToday,
      lastCompletedDay: prev.lastCompletedDay,
      streak: prev.streak,
      completedDays: prev.completedDays.slice(),
    };
    if (!next.completedToday && (next.breathRing || next.lanternStage)) {
      next.completedToday = true;
      next.streak = nextStreak(prev, today);
      next.lastCompletedDay = today;
      next.completedDays = uniqueDays(next.completedDays.concat([today]));
    }
    return writeDaily(storage, next);
  }

  function completeBreathRing(storage, now) {
    return completeAction(storage, 'breath', now);
  }

  function infuseLanternStage(storage, now) {
    return completeAction(storage, 'lantern', now);
  }

  function statusCopy(state, now) {
    const lit = lanternsLit(state);
    if (state && state.completedToday) {
      return 'Today is lit. Our lanterns remember the days we showed up.';
    }
    if (streakPaused(state, now)) {
      return 'Welcome back. One quiet action lights today. Our streak waits with us.';
    }
    if (lit > 0) {
      return 'Our lanterns remember the days we showed up.';
    }
    return GOAL_TEXT;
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

  function setText(el, text) {
    if (el) el.textContent = text || '';
  }

  function renderLanterns(root, state) {
    if (!root || typeof root.querySelectorAll !== 'function') return lanternsLit(state);
    const lit = lanternsLit(state);
    const nodes = root.querySelectorAll('[data-lantern]');
    for (let i = 0; i < nodes.length; i += 1) {
      const on = i < lit;
      nodes[i].setAttribute('data-lit', on ? '1' : '0');
      nodes[i].setAttribute('aria-label', on ? ('Lantern ' + (i + 1) + ' lit') : ('Lantern ' + (i + 1) + ' waiting'));
    }
    return lit;
  }

  function applyDailyView(root, state, now) {
    if (!root) return state;
    const title = root.querySelector ? root.querySelector('[data-daily-title]') : null;
    const goal = root.querySelector ? root.querySelector('[data-daily-goal]') : null;
    const status = root.querySelector ? root.querySelector('[data-daily-status]') : null;
    const streak = root.querySelector ? root.querySelector('[data-daily-streak]') : null;
    const breathBtn = root.querySelector ? root.querySelector('[data-breath-ring]') : null;
    const lanternBtn = root.querySelector ? root.querySelector('[data-infuse-lantern]') : null;
    setText(title, TITLE_TEXT);
    setText(goal, GOAL_TEXT);
    setText(status, statusCopy(state, now));
    setText(streak, STREAK_LABEL + ': ' + lanternsLit(state) + ' of ' + LANTERN_COUNT);
    renderLanterns(root, state);
    if (breathBtn && typeof breathBtn.setAttribute === 'function') {
      breathBtn.setAttribute('aria-pressed', state.breathRing ? 'true' : 'false');
    }
    if (lanternBtn && typeof lanternBtn.setAttribute === 'function') {
      lanternBtn.setAttribute('aria-pressed', state.lanternStage ? 'true' : 'false');
    }
    if (root.setAttribute) {
      root.setAttribute('data-complete', state.completedToday ? '1' : '0');
    }
    return state;
  }

  function bindDailyChallenge(doc, storage, win) {
    const root = doc || (typeof document !== 'undefined' ? document : null);
    if (!root) return null;
    const target = win || (typeof window !== 'undefined' ? window : null);
    const cards = root.querySelectorAll ? root.querySelectorAll('[data-daily-card]') : [];
    const overlay = root.querySelector ? root.querySelector('#breath-ring-overlay') : null;
    const ring = root.querySelector ? root.querySelector('#breath-ring-visual') : null;
    const phaseEl = root.querySelector ? root.querySelector('#breath-ring-phase') : null;
    const closeBtn = root.querySelector ? root.querySelector('#breath-ring-close') : null;
    let cycleTimer = null;

    function refresh() {
      const state = readDaily(storage);
      for (let i = 0; i < cards.length; i += 1) applyDailyView(cards[i], state);
      const hud = root.querySelector ? root.querySelector('#play-hud') : null;
      if (hud) applyDailyView(hud, state);
      if (target && typeof target.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        target.dispatchEvent(new CustomEvent('mindscape:loop-updated'));
      }
      return state;
    }

    function hideOverlay() {
      if (cycleTimer) {
        clearTimeout(cycleTimer);
        cycleTimer = null;
      }
      if (overlay) overlay.hidden = true;
    }

    function finishBreath() {
      completeBreathRing(storage);
      hideOverlay();
      refresh();
    }

    function startBreathRing() {
      if (!overlay) {
        finishBreath();
        return;
      }
      overlay.hidden = false;
      const reduce = prefersReducedMotion(target);
      if (ring) {
        ring.setAttribute('data-motion', reduce ? 'reduce' : 'full');
      }
      if (reduce) {
        setText(phaseEl, 'Hold this quiet pause, then tap Done.');
        return;
      }
      setText(phaseEl, 'Breathe in with the ring.');
      cycleTimer = setTimeout(function () {
        setText(phaseEl, 'Hold softly.');
        cycleTimer = setTimeout(function () {
          setText(phaseEl, 'Breathe out with the ring.');
          cycleTimer = setTimeout(finishBreath, 1600);
        }, 900);
      }, 1600);
    }

    function onBreathClick() {
      startBreathRing();
    }

    function onLanternClick() {
      infuseLanternStage(storage);
      refresh();
    }

    const breathButtons = root.querySelectorAll ? root.querySelectorAll('[data-breath-ring]') : [];
    const lanternButtons = root.querySelectorAll ? root.querySelectorAll('[data-infuse-lantern]') : [];
    for (let i = 0; i < breathButtons.length; i += 1) {
      if (typeof breathButtons[i].addEventListener === 'function') {
        breathButtons[i].addEventListener('click', onBreathClick);
      }
    }
    for (let j = 0; j < lanternButtons.length; j += 1) {
      if (typeof lanternButtons[j].addEventListener === 'function') {
        lanternButtons[j].addEventListener('click', onLanternClick);
      }
    }
    if (closeBtn && typeof closeBtn.addEventListener === 'function') {
      closeBtn.addEventListener('click', function () {
        finishBreath();
      });
    }
    if (target && typeof target.addEventListener === 'function') {
      target.addEventListener('mindscape:save-imported', refresh);
    }

    refresh();
    return {
      refresh: refresh,
      completeBreathRing: function () { return completeBreathRing(storage); },
      infuseLanternStage: function () { return infuseLanternStage(storage); },
    };
  }

  function showPlayHud(doc) {
    const root = doc || (typeof document !== 'undefined' ? document : null);
    if (!root || typeof root.getElementById !== 'function') return false;
    const hud = root.getElementById('play-hud');
    if (!hud) return false;
    hud.hidden = false;
    return true;
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    GOAL_TEXT: GOAL_TEXT,
    TITLE_TEXT: TITLE_TEXT,
    STREAK_LABEL: STREAK_LABEL,
    LANTERN_COUNT: LANTERN_COUNT,
    GRACE_GAP_DAYS: GRACE_GAP_DAYS,
    localDay: localDay,
    daysBetween: daysBetween,
    emptyState: emptyState,
    readDaily: readDaily,
    writeDaily: writeDaily,
    nextStreak: nextStreak,
    lanternsLit: lanternsLit,
    streakPaused: streakPaused,
    completeBreathRing: completeBreathRing,
    infuseLanternStage: infuseLanternStage,
    statusCopy: statusCopy,
    prefersReducedMotion: prefersReducedMotion,
    applyDailyView: applyDailyView,
    bindDailyChallenge: bindDailyChallenge,
    showPlayHud: showPlayHud,
  };
});
