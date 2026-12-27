const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  STORAGE_KEY,
  GOAL_TEXT,
  localDay,
  readDaily,
  completeBreathRing,
  infuseLanternStage,
  lanternsLit,
  nextStreak,
  streakPaused,
} = require("../build/web/daily-challenge.js");
const {
  STORAGE_KEY: NIGHT_KEY,
  readNightlight,
  writeNightlight,
  toggleNightlight,
  applyNightlight,
  bindNightlight,
} = require("../build/web/nightlight.js");
const {
  PREFIX,
  VERSION,
  exportSaveCode,
  parseSaveCode,
  importSaveCode,
} = require("../build/web/save-code.js");

const html = fs.readFileSync(path.join(__dirname, "../build/web/index.html"), "utf8");
const manifestPath = path.join(__dirname, "../build/web/manifest.webmanifest");
const swSrc = fs.readFileSync(path.join(__dirname, "../build/web/sw.js"), "utf8");

function mem() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key(i) { return Array.from(m.keys())[i] || null; },
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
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

function dayOffset(base, days) {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days, 12, 0, 0);
}

function encodePass5Save(data) {
  const payload = {
    format: "mindscape-save-code",
    version: 1,
    savedAt: 1,
    data,
  };
  return PREFIX + Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
}

function fakeNightBtn() {
  const attrs = { "aria-pressed": "false", "aria-label": "Nightlight off" };
  const listeners = [];
  return {
    textContent: "Nightlight off",
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k]; },
    addEventListener(type, fn) { if (type === "click") listeners.push(fn); },
    click() { listeners.forEach((fn) => fn()); },
  };
}

function fakeDoc() {
  const classes = new Set();
  const bodyAttrs = {};
  const htmlAttrs = {};
  return {
    body: {
      classList: {
        add(name) { classes.add(name); },
        remove(name) { classes.delete(name); },
        contains(name) { return classes.has(name); },
      },
      setAttribute(k, v) { bodyAttrs[k] = String(v); },
      getAttribute(k) { return bodyAttrs[k]; },
    },
    documentElement: {
      setAttribute(k, v) { htmlAttrs[k] = String(v); },
      getAttribute(k) { return htmlAttrs[k]; },
    },
  };
}

test("daily challenge completes from one Breath Ring or one Infuse Lantern Stage", () => {
  const today = new Date(2026, 11, 27, 9, 0, 0);
  const breathStore = mem();
  const empty = readDaily(breathStore, today);
  assert.equal(empty.completedToday, false);
  assert.equal(empty.streak, 0);
  assert.equal(GOAL_TEXT, "Complete 1 Breath Ring or Infuse 1 Lantern Stage today");

  const afterBreath = completeBreathRing(breathStore, today);
  assert.equal(afterBreath.breathRing, true);
  assert.equal(afterBreath.completedToday, true);
  assert.equal(afterBreath.streak, 1);
  assert.equal(afterBreath.lastCompletedDay, localDay(today));
  assert.equal(JSON.parse(breathStore.getItem(STORAGE_KEY)).completedToday, true);

  const lanternStore = mem();
  const afterLantern = infuseLanternStage(lanternStore, today);
  assert.equal(afterLantern.lanternStage, true);
  assert.equal(afterLantern.completedToday, true);
  assert.equal(afterLantern.streak, 1);

  const again = completeBreathRing(breathStore, today);
  assert.equal(again.streak, 1, "same-day completion does not inflate the streak");
});

test("forgiving 7-day lantern streak persists and keeps a grace day", () => {
  const start = new Date(2026, 11, 20, 8, 0, 0);
  const storage = mem();

  completeBreathRing(storage, start);
  completeBreathRing(storage, dayOffset(start, 1));
  completeBreathRing(storage, dayOffset(start, 2));
  let state = readDaily(storage, dayOffset(start, 2));
  assert.equal(state.streak, 3);
  assert.equal(lanternsLit(state), 3);

  const missed = readDaily(storage, dayOffset(start, 3));
  assert.equal(missed.completedToday, false);
  assert.equal(missed.streak, 3, "missing today does not wipe the stored streak");
  assert.equal(streakPaused(missed, dayOffset(start, 3)), true);

  const afterGrace = completeBreathRing(storage, dayOffset(start, 4));
  assert.equal(afterGrace.streak, 4, "one missed day is forgiven");
  assert.equal(afterGrace.completedToday, true);

  const afterLongGap = infuseLanternStage(storage, dayOffset(start, 8));
  assert.equal(afterLongGap.streak, 1, "a longer pause restarts at the day we showed up");
  assert.equal(afterLongGap.completedToday, true);

  for (let i = 1; i <= 6; i += 1) {
    infuseLanternStage(storage, dayOffset(start, 8 + i));
  }
  const week = readDaily(storage, dayOffset(start, 14));
  assert.equal(week.streak, 7);
  assert.equal(lanternsLit(week), 7);

  const persisted = JSON.parse(storage.getItem(STORAGE_KEY));
  assert.equal(persisted.streak, 7);
  assert.equal(persisted.completedDays.length >= 7, true);

  assert.equal(nextStreak({ lastCompletedDay: "2026-12-20", streak: 5 }, "2026-12-21"), 6);
  assert.equal(nextStreak({ lastCompletedDay: "2026-12-20", streak: 5 }, "2026-12-22"), 6);
  assert.equal(nextStreak({ lastCompletedDay: "2026-12-20", streak: 5 }, "2026-12-23"), 1);
});

test("MSC1 Pass 5 save codes import on Pass 6 and Pass 6 codes round-trip daily state", () => {
  assert.equal(VERSION, 1);
  const pass5 = encodePass5Save({
    "mindscape:progress:v1": JSON.stringify({ started: true, saved: true, spot: "bedroom" }),
    "mindscape:sound:v1": "0",
  });
  const parsedPass5 = parseSaveCode(pass5);
  assert.equal(parsedPass5.ok, true);
  assert.equal(parsedPass5.payload.version, 1);
  assert.equal(Object.prototype.hasOwnProperty.call(parsedPass5.payload.data, "mindscape:daily:v1"), false);

  const dest = mem();
  dest.setItem("mindscape:daily:v1", JSON.stringify({ streak: 4, completedToday: true }));
  dest.setItem("mindscape:nightlight:v1", "1");
  dest.setItem("keep-me", "yes");
  const restored = importSaveCode(dest, pass5);
  assert.equal(restored.ok, true);
  assert.equal(JSON.parse(dest.getItem("mindscape:progress:v1")).spot, "bedroom");
  assert.equal(dest.getItem("mindscape:sound:v1"), "0");
  assert.equal(dest.getItem("keep-me"), "yes");
  const afterImport = readDaily(dest, new Date(2026, 11, 27, 10, 0, 0));
  assert.equal(afterImport.completedToday, false);
  assert.equal(afterImport.streak, 0);
  assert.equal(readNightlight(dest), false);

  const pass6 = mem();
  pass6.setItem("mindscape:progress:v1", JSON.stringify({ started: true, spot: "hub" }));
  pass6.setItem("mindscape:sound:v1", "1");
  completeBreathRing(pass6, new Date(2026, 11, 27, 11, 0, 0));
  writeNightlight(pass6, true);
  const code = exportSaveCode(pass6);
  assert.equal(code.startsWith(PREFIX), true);
  const parsed = parseSaveCode(code);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.payload.data["mindscape:daily:v1"].includes("completedToday"), true);
  assert.equal(parsed.payload.data["mindscape:nightlight:v1"], "1");

  const clone = mem();
  assert.equal(importSaveCode(clone, code).ok, true);
  assert.equal(readDaily(clone, new Date(2026, 11, 27, 12, 0, 0)).completedToday, true);
  assert.equal(readNightlight(clone), true);
});

test("Nightlight Ambient Mode toggle is accessible, persistent, and respects reduced motion", () => {
  assert.match(html, /<button id="nightlight-toggle" type="button" data-nightlight-toggle aria-pressed="false" aria-label="Nightlight off">Nightlight off<\/button>/);
  assert.match(html, /<button id="hud-nightlight" type="button" data-nightlight-toggle aria-pressed="false" aria-label="Nightlight off">Nightlight off<\/button>/);
  assert.match(html, /nightlight\.js/);
  assert.match(html, /#nightlight-toggle,[\s\S]*?#breath-ring-close\s*\{[^}]*min-height:\s*44px/);
  assert.match(html, /#nightlight-toggle,[\s\S]*?#breath-ring-close\s*\{[^}]*min-width:\s*44px/);
  assert.match(html, /body\.nightlight #canvas\s*\{[^}]*filter:\s*sepia/);
  assert.match(html, /prefers-reduced-motion:\s*reduce/);
  assert.match(html, /data-nightlight-motion/);

  const empty = mem();
  assert.equal(readNightlight(empty), false);
  const btn = fakeNightBtn();
  const doc = fakeDoc();
  const win = { matchMedia: () => ({ matches: true }) };
  bindNightlight(btn, empty, doc, win);
  assert.equal(btn.getAttribute("aria-pressed"), "false");
  assert.equal(doc.body.classList.contains("nightlight"), false);

  btn.click();
  assert.equal(readNightlight(empty), true);
  assert.equal(empty.getItem(NIGHT_KEY), "1");
  assert.equal(btn.getAttribute("aria-pressed"), "true");
  assert.equal(btn.textContent, "Nightlight on");
  assert.equal(doc.body.classList.contains("nightlight"), true);
  assert.equal(doc.documentElement.getAttribute("data-nightlight-motion"), "reduce");

  btn.click();
  assert.equal(readNightlight(empty), false);
  assert.equal(btn.getAttribute("aria-pressed"), "false");
  assert.equal(doc.body.classList.contains("nightlight"), false);
  writeNightlight(empty, true);
  applyNightlight(btn, readNightlight(empty), doc, win);
  assert.equal(btn.getAttribute("aria-pressed"), "true");
  assert.equal(toggleNightlight(empty), false);
});

test("PWA manifest uses GOACTO amber and night colors and stays linked", () => {
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest" \/>/);
  assert.equal(fs.existsSync(manifestPath), true);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.name, "Mindscape by GOACTO");
  assert.equal(manifest.short_name, "Mindscape");
  assert.equal(manifest.theme_color, "#E8A33D");
  assert.equal(manifest.background_color, "#121212");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/");
  assert.match(swSrc, /\/daily-challenge\.js/);
  assert.match(swSrc, /\/nightlight\.js/);
  assert.match(swSrc, /mindscape-shell-v3/);
});

test("Pass 6 keeps Pass 5 landmarks, Save Code, and copy rules", () => {
  const copy = visibleCopy(html);
  assert.equal(copy.includes("&"), false, "visible copy must not contain &");
  assert.equal(/\bZach\b/.test(html), false);
  assert.equal(/\$\d/.test(copy), false);
  assert.equal(/\b(cure|diagnose|treat anxiety|medical)\b/i.test(copy), false);
  assert.match(copy, /Daily Contribution Challenge/);
  assert.match(copy, /Complete 1 Breath Ring or Infuse 1 Lantern Stage today/);
  assert.match(copy, /7-Day Lantern Streak/);
  assert.match(copy, /Nightlight off/);
  assert.match(copy, /Growing Ourselves and Contributing To Others/);
  assert.match(html, /<main id="main-content"/);
  assert.match(html, /Skip to content/);
  assert.match(html, /Save Code/);
  assert.match(html, /daily-challenge\.js/);
  assert.match(html, /id="play-hud"/);
  assert.match(html, /DC\.showPlayHud\(document\)/);
});
