/**
 * Muted-by-default Sound toggle for the Mindscape web shell.
 * Preference lives in localStorage. Unmuted taps play a short Web Audio tone.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GoactoSoundToggle = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'mindscape:sound:v1';
  const MUTED_VALUE = '1';
  const UNMUTED_VALUE = '0';

  let audioContext = null;

  function readMuted(storage) {
    if (!storage || typeof storage.getItem !== 'function') return true;
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw === UNMUTED_VALUE || raw === 'unmuted') return false;
      return true;
    } catch (err) {
      return true;
    }
  }

  function writeMuted(storage, muted) {
    const next = muted !== false;
    if (!storage || typeof storage.setItem !== 'function') return next;
    try {
      storage.setItem(STORAGE_KEY, next ? MUTED_VALUE : UNMUTED_VALUE);
    } catch (err) {
      /* localStorage can throw in private modes */
    }
    return next;
  }

  function toggleMuted(storage) {
    return writeMuted(storage, !readMuted(storage));
  }

  function applySoundToggle(btn, muted) {
    if (!btn) return muted !== false;
    const soundOn = muted === false;
    if (typeof btn.setAttribute === 'function') {
      btn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
      btn.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off');
    }
    btn.textContent = soundOn ? 'Sound on' : 'Sound off';
    return !soundOn;
  }

  function getAudioContext(win) {
    const target = win || (typeof window !== 'undefined' ? window : null);
    if (!target) return null;
    const Ctor = target.AudioContext || target.webkitAudioContext;
    if (typeof Ctor !== 'function') return null;
    try {
      if (!audioContext) audioContext = new Ctor();
      if (audioContext.state === 'suspended' && typeof audioContext.resume === 'function') {
        audioContext.resume();
      }
      return audioContext;
    } catch (err) {
      return null;
    }
  }

  function playMicroSound(win, kind) {
    const ctx = getAudioContext(win);
    if (!ctx || typeof ctx.createOscillator !== 'function') return false;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime || 0;
      osc.type = 'sine';
      osc.frequency.value = kind === 'tap' ? 520 : 660;
      gain.gain.setValueAtTime(0.035, now);
      if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      }
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
      return true;
    } catch (err) {
      return false;
    }
  }

  function bindSoundToggle(btn, storage, win) {
    if (!btn || typeof btn.addEventListener !== 'function') return readMuted(storage);
    let muted = readMuted(storage);
    applySoundToggle(btn, muted);
    btn.addEventListener('click', function () {
      muted = toggleMuted(storage);
      applySoundToggle(btn, muted);
      if (!muted) playMicroSound(win, 'on');
    });
    return muted;
  }

  function playTapIfUnmuted(storage, win) {
    if (readMuted(storage)) return false;
    return playMicroSound(win, 'tap');
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    MUTED_VALUE: MUTED_VALUE,
    UNMUTED_VALUE: UNMUTED_VALUE,
    readMuted: readMuted,
    writeMuted: writeMuted,
    toggleMuted: toggleMuted,
    applySoundToggle: applySoundToggle,
    playMicroSound: playMicroSound,
    bindSoundToggle: bindSoundToggle,
    playTapIfUnmuted: playTapIfUnmuted,
  };
});
