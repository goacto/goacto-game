const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  SW_URL,
  supportsServiceWorker,
  registerServiceWorker,
  registerOnWindowLoad,
} = require("../build/web/sw-register.js");
const {
  STORAGE_KEY,
  readMuted,
  writeMuted,
  toggleMuted,
  applySoundToggle,
  bindSoundToggle,
} = require("../build/web/sound-toggle.js");

const html = fs.readFileSync(path.join(__dirname, "../build/web/index.html"), "utf8");
const swPath = path.join(__dirname, "../build/web/sw.js");
const swSrc = fs.readFileSync(swPath, "utf8");

function mem() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

function fakeBtn() {
  const attrs = { "aria-pressed": "false", "aria-label": "Sound off" };
  const listeners = [];
  return {
    textContent: "Sound off",
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k]; },
    addEventListener(type, fn) { if (type === "click") listeners.push(fn); },
    click() { listeners.forEach((fn) => fn()); },
  };
}

function visibleCopy(source) {
  return source
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

test("service worker file caches the static shell with cache-first fallback", () => {
  assert.equal(fs.existsSync(swPath), true, "sw.js missing");
  assert.match(swSrc, /mindscape-shell-v4/);
  assert.match(swSrc, /caches\.open/);
  assert.match(swSrc, /caches\.match/);
  assert.match(swSrc, /fetch\(request\)/);
  assert.match(swSrc, /\/index\.html/);
  assert.match(swSrc, /\/manifest\.webmanifest/);
  assert.match(swSrc, /\/icon-192\.png/);
  assert.match(swSrc, /\/icon-512\.png/);
  assert.match(swSrc, /\/og-image\.png/);
  assert.match(swSrc, /\/favicon\.ico/);
  assert.match(swSrc, /isGameBinary/);
  assert.match(swSrc, /wasm\|pck/);
  for (const asset of [
    "index.html",
    "play-progress.js",
    "resume-progress.js",
    "sound-toggle.js",
    "save-code.js",
    "daily-challenge.js",
    "nightlight.js",
    "badges.js",
    "keyboard-nav.js",
    "sw-register.js",
    "robots.txt",
    "sitemap.xml",
    "manifest.webmanifest",
    "index.icon.png",
    "index.png",
    "index.apple-touch-icon.png",
    "icon-192.png",
    "icon-512.png",
    "og-image.png",
    "favicon.ico",
  ]) {
    assert.equal(fs.existsSync(path.join(__dirname, "../build/web", asset)), true, "missing shell asset " + asset);
  }
});

test("service worker registration helper is safe and only runs when supported", async () => {
  assert.equal(SW_URL, "/sw.js");
  assert.equal(supportsServiceWorker(null), false);
  assert.equal(supportsServiceWorker({}), false);
  assert.equal(await registerServiceWorker({ navigator: {} }), null);

  const calls = [];
  const win = {
    navigator: {
      serviceWorker: {
        register: async (url, opts) => {
          calls.push([url, opts]);
          return { scope: "/" };
        },
      },
    },
  };
  assert.equal(supportsServiceWorker(win.navigator), true);
  const reg = await registerServiceWorker(win);
  assert.equal(reg.scope, "/");
  assert.deepEqual(calls, [["/sw.js", { scope: "/" }]]);

  const failing = {
    navigator: {
      serviceWorker: {
        register: async () => { throw new Error("blocked"); },
      },
    },
  };
  assert.equal(await registerServiceWorker(failing), null);
});

test("service worker registers on window load when the API exists", async () => {
  assert.match(html, /sw-register\.js/);
  assert.match(html, /window\.addEventListener\('load'/);
  assert.match(html, /'serviceWorker' in navigator/);
  assert.match(html, /GoactoServiceWorker\.registerServiceWorker\(window\)/);

  const calls = [];
  const listeners = {};
  const win = {
    document: { readyState: "loading" },
    navigator: {
      serviceWorker: {
        register: async (url) => {
          calls.push(url);
          return { scope: "/" };
        },
      },
    },
    addEventListener(type, fn) { listeners[type] = fn; },
    removeEventListener() {},
  };
  const pending = registerOnWindowLoad(win);
  assert.equal(calls.length, 0);
  listeners.load();
  const reg = await pending;
  assert.equal(reg.scope, "/");
  assert.deepEqual(calls, ["/sw.js"]);
});

test("sound toggle defaults to muted and persists cleanly", () => {
  const empty = mem();
  assert.equal(readMuted(empty), true);
  assert.equal(readMuted(null), true);

  const btn = fakeBtn();
  applySoundToggle(btn, readMuted(empty));
  assert.equal(btn.getAttribute("aria-pressed"), "false");
  assert.equal(btn.textContent, "Sound off");

  assert.equal(toggleMuted(empty), false);
  assert.equal(empty.getItem(STORAGE_KEY), "0");
  applySoundToggle(btn, readMuted(empty));
  assert.equal(btn.getAttribute("aria-pressed"), "true");
  assert.equal(btn.textContent, "Sound on");

  assert.equal(toggleMuted(empty), true);
  assert.equal(empty.getItem(STORAGE_KEY), "1");
  applySoundToggle(btn, true);
  assert.equal(btn.getAttribute("aria-pressed"), "false");

  writeMuted(empty, false);
  const restored = fakeBtn();
  bindSoundToggle(restored, empty, null);
  assert.equal(readMuted(empty), false);
  assert.equal(restored.getAttribute("aria-pressed"), "true");
  restored.click();
  assert.equal(readMuted(empty), true);
  assert.equal(restored.getAttribute("aria-pressed"), "false");
  restored.click();
  assert.equal(readMuted(empty), false);
  assert.equal(restored.getAttribute("aria-pressed"), "true");
});

test("sound toggle is accessible, muted on first visit, and keeps Pass 1-3 copy rules", () => {
  assert.match(html, /<button id="sound-toggle" type="button" aria-pressed="false" aria-label="Sound off">Sound off<\/button>/);
  assert.match(html, /sound-toggle\.js/);
  assert.match(html, /#sound-toggle\s*\{[^}]*min-height:\s*44px/);
  assert.match(html, /#sound-toggle\s*\{[^}]*min-width:\s*44px/);
  assert.match(html, /#sound-toggle:focus-visible/);
  assert.match(html, /AudioContext|GoactoSoundToggle/);
  assert.match(fs.readFileSync(path.join(__dirname, "../build/web/sound-toggle.js"), "utf8"), /AudioContext/);
  assert.match(fs.readFileSync(path.join(__dirname, "../build/web/sound-toggle.js"), "utf8"), /mindscape:sound:v1/);

  const copy = visibleCopy(html);
  assert.equal(copy.includes("&"), false, "visible copy must not contain &");
  assert.equal(/\bZach\b/.test(html), false);
  assert.equal(/\bEtched\b/.test(html), false);
  assert.match(copy, /Play free now/);
  assert.match(copy, /Continue where you left off/);
  assert.match(copy, /Sound off/);
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest"/);
});
