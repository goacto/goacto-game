/**
 * Return-loop helpers for the Mindscape web shell.
 * Local progress lives in localStorage so a returning visitor can resume in one tap.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GoactoResumeProgress = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'mindscape:progress:v1';
  const RESUME_LABEL = 'Continue where you left off';

  function readProgress(storage) {
    if (!storage || typeof storage.getItem !== 'function') return null;
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return null;
      if (data.started !== true && data.saved !== true) return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  function hasLocalProgress(storage) {
    return readProgress(storage) !== null;
  }

  function markLocalProgress(storage, extra) {
    if (!storage || typeof storage.setItem !== 'function') return null;
    const prev = readProgress(storage) || {};
    const next = {
      started: true,
      saved: extra && extra.saved === true ? true : prev.saved === true,
      savedAt: Date.now(),
      spot: (extra && extra.spot) || prev.spot || 'play-gate',
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  }

  function applyResumeCta(playBtn, continueBtn, storage) {
    const resume = hasLocalProgress(storage);
    if (continueBtn) {
      continueBtn.hidden = !resume;
      if (continueBtn.style) continueBtn.style.display = resume ? '' : 'none';
    }
    if (playBtn) {
      playBtn.hidden = resume;
      if (playBtn.style) playBtn.style.display = resume ? 'none' : '';
    }
    return resume;
  }

  function requestResume(win) {
    const target = win || (typeof window !== 'undefined' ? window : null);
    if (!target) return false;
    target.mindscapeResumeRequested = true;
    try {
      if (target.sessionStorage) target.sessionStorage.setItem('mindscape:resume', '1');
    } catch (err) {
      /* sessionStorage can throw in private modes */
    }
    return true;
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    RESUME_LABEL: RESUME_LABEL,
    readProgress: readProgress,
    hasLocalProgress: hasLocalProgress,
    markLocalProgress: markLocalProgress,
    applyResumeCta: applyResumeCta,
    requestResume: requestResume,
  };
});
