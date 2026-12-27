/**
 * Portable Mindscape save-code export and import.
 * Packs localStorage keys that start with mindscape: into a versioned base64 code.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GoactoSaveCode = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FORMAT = 'mindscape-save-code';
  const VERSION = 1;
  const PREFIX = 'MSC1.';
  const KEY_PREFIX = 'mindscape:';
  const EXPORT_LABEL = 'Save Code';

  function listKeys(storage) {
    if (!storage) return [];
    if (typeof storage.length === 'number' && typeof storage.key === 'function') {
      const keys = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key) keys.push(key);
      }
      return keys;
    }
    if (storage._data instanceof Map) return Array.from(storage._data.keys());
    if (typeof storage.getItem === 'function' && storage._keys) return storage._keys.slice();
    return [];
  }

  function collectState(storage) {
    const data = {};
    if (!storage || typeof storage.getItem !== 'function') return data;
    const keys = listKeys(storage);
    if (keys.length === 0 && typeof storage.getItem === 'function') {
      ['mindscape:progress:v1', 'mindscape:sound:v1', 'mindscape:daily:v1', 'mindscape:nightlight:v1', 'mindscape:badges:v1'].forEach(function (key) {
        const value = storage.getItem(key);
        if (value != null) data[key] = String(value);
      });
      return data;
    }
    keys.forEach(function (key) {
      if (String(key).indexOf(KEY_PREFIX) !== 0) return;
      const value = storage.getItem(key);
      if (value != null) data[key] = String(value);
    });
    return data;
  }

  function encodeBase64(text) {
    const raw = String(text);
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(raw, 'utf8').toString('base64');
    }
    return btoa(unescape(encodeURIComponent(raw)));
  }

  function decodeBase64(text) {
    const raw = String(text);
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(raw, 'base64').toString('utf8');
    }
    return decodeURIComponent(escape(atob(raw)));
  }

  function buildPayload(storage) {
    return {
      format: FORMAT,
      version: VERSION,
      savedAt: Date.now(),
      data: collectState(storage),
    };
  }

  function encodeSaveCode(payload) {
    return PREFIX + encodeBase64(JSON.stringify(payload));
  }

  function exportSaveCode(storage) {
    return encodeSaveCode(buildPayload(storage));
  }

  function parseSaveCode(code) {
    const raw = String(code || '').trim();
    if (!raw) return { ok: false, error: 'empty' };
    let jsonText = raw;
    if (raw.indexOf(PREFIX) === 0) {
      try {
        jsonText = decodeBase64(raw.slice(PREFIX.length));
      } catch (err) {
        return { ok: false, error: 'decode' };
      }
    }
    let payload;
    try {
      payload = JSON.parse(jsonText);
    } catch (err) {
      return { ok: false, error: 'json' };
    }
    if (!payload || typeof payload !== 'object') return { ok: false, error: 'shape' };
    if (payload.format !== FORMAT) return { ok: false, error: 'format' };
    if (payload.version !== VERSION) return { ok: false, error: 'version' };
    if (!payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
      return { ok: false, error: 'data' };
    }
    const clean = {};
    const keys = Object.keys(payload.data);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      if (String(key).indexOf(KEY_PREFIX) !== 0) return { ok: false, error: 'key' };
      const value = payload.data[key];
      if (typeof value !== 'string') return { ok: false, error: 'value' };
      clean[key] = value;
    }
    return { ok: true, payload: { format: FORMAT, version: VERSION, savedAt: payload.savedAt, data: clean } };
  }

  function importSaveCode(storage, code) {
    const parsed = parseSaveCode(code);
    if (!parsed.ok) return parsed;
    if (!storage || typeof storage.setItem !== 'function') {
      return { ok: false, error: 'storage' };
    }
    const incoming = parsed.payload.data;
    const existing = listKeys(storage);
    existing.forEach(function (key) {
      if (String(key).indexOf(KEY_PREFIX) !== 0) return;
      if (!Object.prototype.hasOwnProperty.call(incoming, key) && typeof storage.removeItem === 'function') {
        storage.removeItem(key);
      }
    });
    Object.keys(incoming).forEach(function (key) {
      storage.setItem(key, incoming[key]);
    });
    return { ok: true, data: incoming };
  }

  function downloadSaveCode(code, doc) {
    const documentRef = doc || (typeof document !== 'undefined' ? document : null);
    if (!documentRef || typeof documentRef.createElement !== 'function') return false;
    try {
      const blob = new Blob([String(code)], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = documentRef.createElement('a');
      a.href = url;
      a.download = 'mindscape-save-code.txt';
      a.rel = 'noopener';
      documentRef.body.appendChild(a);
      a.click();
      documentRef.body.removeChild(a);
      URL.revokeObjectURL(url);
      return true;
    } catch (err) {
      return false;
    }
  }

  function copySaveCode(code, nav) {
    const clipboard = nav && nav.clipboard;
    if (!clipboard || typeof clipboard.writeText !== 'function') {
      return Promise.resolve(false);
    }
    return Promise.resolve(clipboard.writeText(String(code))).then(function () {
      return true;
    }).catch(function () {
      return false;
    });
  }

  function setStatus(el, text) {
    if (el) el.textContent = text || '';
  }

  function bindSaveCode(root, storage, win) {
    if (!root) return null;
    const toggle = root.querySelector ? root.querySelector('#save-code-btn') : null;
    const panel = root.querySelector ? root.querySelector('#save-code-panel') : null;
    const exportBtn = root.querySelector ? root.querySelector('#save-code-export') : null;
    const importBtn = root.querySelector ? root.querySelector('#save-code-import') : null;
    const input = root.querySelector ? root.querySelector('#save-code-input') : null;
    const status = root.querySelector ? root.querySelector('#save-code-status') : null;
    const target = win || (typeof window !== 'undefined' ? window : null);

    function openPanel(open) {
      if (!panel || !toggle) return;
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function runExport() {
      const code = exportSaveCode(storage);
      if (input) input.value = code;
      downloadSaveCode(code, target && target.document);
      return copySaveCode(code, target && target.navigator).then(function (copied) {
        setStatus(status, copied ? 'Save code copied.' : 'Save code ready.');
        return code;
      });
    }

    if (toggle && typeof toggle.addEventListener === 'function') {
      toggle.addEventListener('click', function () {
        const opening = panel ? panel.hidden !== false : true;
        openPanel(opening);
        if (opening) runExport();
      });
    }

    if (exportBtn && typeof exportBtn.addEventListener === 'function') {
      exportBtn.addEventListener('click', function () {
        runExport();
      });
    }

    if (importBtn && typeof importBtn.addEventListener === 'function') {
      importBtn.addEventListener('click', function () {
        const result = importSaveCode(storage, input ? input.value : '');
        if (!result.ok) {
          setStatus(status, 'That save code could not be restored.');
          return result;
        }
        setStatus(status, 'Save code restored.');
        if (target && typeof target.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
          target.dispatchEvent(new CustomEvent('mindscape:save-imported'));
        }
        return result;
      });
    }

    return {
      exportSaveCode: function () { return exportSaveCode(storage); },
      importSaveCode: function (code) { return importSaveCode(storage, code); },
    };
  }

  return {
    FORMAT: FORMAT,
    VERSION: VERSION,
    PREFIX: PREFIX,
    KEY_PREFIX: KEY_PREFIX,
    EXPORT_LABEL: EXPORT_LABEL,
    collectState: collectState,
    encodeSaveCode: encodeSaveCode,
    exportSaveCode: exportSaveCode,
    parseSaveCode: parseSaveCode,
    importSaveCode: importSaveCode,
    downloadSaveCode: downloadSaveCode,
    copySaveCode: copySaveCode,
    bindSaveCode: bindSaveCode,
  };
});
