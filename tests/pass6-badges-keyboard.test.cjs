const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  STORAGE_KEY,
  BADGES,
  readBadges,
  evaluateBadges,
  unlockedCount,
} = require("../build/web/badges.js");
const { completeBreathRing, infuseLanternStage } = require("../build/web/daily-challenge.js");
const { writeNightlight } = require("../build/web/nightlight.js");
const {
  PREFIX,
  VERSION,
  exportSaveCode,
  parseSaveCode,
  importSaveCode,
} = require("../build/web/save-code.js");
const {
  nextStationIndex,
  isActivationKey,
  handleStationKey,
  markStations,
  listStations,
} = require("../build/web/keyboard-nav.js");

const html = fs.readFileSync(path.join(__dirname, "../build/web/index.html"), "utf8");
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

function encodePass5Save(data) {
  const payload = {
    format: "mindscape-save-code",
    version: 1,
    savedAt: 1,
    data,
  };
  return PREFIX + Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
}

function fakeStation(id) {
  const attrs = { "data-station": "", "aria-label": id };
  return {
    id,
    hidden: false,
    disabled: false,
    focused: false,
    parentNode: null,
    style: {},
    textContent: id,
    tagName: "BUTTON",
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    focus() { this.focused = true; },
    closest() { return this.parentNode; },
  };
}

test("five Focus Badges unlock from Breath Ring, Lantern, daily challenge, streak, and Nightlight", () => {
  assert.equal(BADGES.length, 5);
  assert.deepEqual(BADGES.map((badge) => badge.id), [
    "quiet-ring",
    "warm-lantern",
    "daily-light",
    "seven-lanterns",
    "evening-glow",
  ]);

  const storage = mem();
  let state = evaluateBadges(storage, new Date(2026, 11, 27, 9, 0, 0));
  assert.equal(unlockedCount(state), 0);

  completeBreathRing(storage, new Date(2026, 11, 27, 9, 5, 0));
  state = evaluateBadges(storage, new Date(2026, 11, 27, 9, 5, 0));
  assert.equal(!!state.unlocked["quiet-ring"], true);
  assert.equal(!!state.unlocked["daily-light"], true);
  assert.equal(!!state.unlocked["warm-lantern"], false);

  infuseLanternStage(storage, new Date(2026, 11, 27, 9, 6, 0));
  state = evaluateBadges(storage, new Date(2026, 11, 27, 9, 6, 0));
  assert.equal(!!state.unlocked["warm-lantern"], true);

  writeNightlight(storage, true);
  state = evaluateBadges(storage, new Date(2026, 11, 27, 9, 7, 0));
  assert.equal(!!state.unlocked["evening-glow"], true);

  const week = mem();
  const start = new Date(2026, 11, 20, 8, 0, 0);
  for (let i = 0; i < 7; i += 1) {
    completeBreathRing(week, new Date(2026, 11, 20 + i, 8, 0, 0));
  }
  state = evaluateBadges(week, new Date(2026, 11, 26, 8, 0, 0));
  assert.equal(!!state.unlocked["seven-lanterns"], true);
  assert.equal(unlockedCount(state) >= 3, true);

  const persisted = JSON.parse(storage.getItem(STORAGE_KEY));
  assert.equal(!!persisted.unlocked["quiet-ring"], true);
  assert.equal(!!persisted.unlocked["evening-glow"], true);
});

test("Focus Badges round-trip in MSC1 Save Codes and Pass 5 codes stay backward compatible", () => {
  assert.equal(VERSION, 1);
  const source = mem();
  completeBreathRing(source, new Date(2026, 11, 27, 10, 0, 0));
  writeNightlight(source, true);
  evaluateBadges(source, new Date(2026, 11, 27, 10, 1, 0));
  const code = exportSaveCode(source);
  assert.equal(code.startsWith(PREFIX), true);
  const parsed = parseSaveCode(code);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.payload.data["mindscape:badges:v1"].includes("quiet-ring"), true);
  assert.equal(parsed.payload.data["mindscape:badges:v1"].includes("evening-glow"), true);

  const dest = mem();
  assert.equal(importSaveCode(dest, code).ok, true);
  const restored = readBadges(dest);
  assert.equal(!!restored.unlocked["quiet-ring"], true);
  assert.equal(!!restored.unlocked["daily-light"], true);
  assert.equal(!!restored.unlocked["evening-glow"], true);

  const pass5 = encodePass5Save({
    "mindscape:progress:v1": JSON.stringify({ started: true, saved: true, spot: "bedroom" }),
    "mindscape:sound:v1": "0",
  });
  const pass5Dest = mem();
  pass5Dest.setItem("mindscape:badges:v1", JSON.stringify({ unlocked: { "quiet-ring": "old" } }));
  assert.equal(parseSaveCode(pass5).ok, true);
  assert.equal(importSaveCode(pass5Dest, pass5).ok, true);
  assert.equal(JSON.parse(pass5Dest.getItem("mindscape:progress:v1")).spot, "bedroom");
  const afterPass5 = evaluateBadges(pass5Dest, new Date(2026, 11, 27, 11, 0, 0));
  assert.equal(unlockedCount(afterPass5), 0);
});

test("keyboard navigation moves across stations with arrows and keeps Enter and Space as activation keys", () => {
  assert.equal(nextStationIndex(0, 5, 1), 1);
  assert.equal(nextStationIndex(4, 5, 1), 0);
  assert.equal(nextStationIndex(0, 5, -1), 4);
  assert.equal(isActivationKey("Enter"), true);
  assert.equal(isActivationKey(" "), true);
  assert.equal(isActivationKey("Tab"), false);

  const group = {
    querySelectorAll() { return stations; },
    getAttribute(name) { return name === "data-station-group" ? "badges" : null; },
  };
  const stations = [fakeStation("one"), fakeStation("two"), fakeStation("three")];
  stations.forEach((station) => { station.parentNode = group; });
  const root = {
    querySelectorAll() { return stations; },
  };
  let prevented = false;
  const moved = handleStationKey({
    key: "ArrowRight",
    target: stations[0],
    preventDefault() { prevented = true; },
  }, root);
  assert.equal(moved, true);
  assert.equal(prevented, true);
  assert.equal(stations[1].focused, true);

  const tabIgnored = handleStationKey({
    key: "Tab",
    target: stations[1],
    preventDefault() { throw new Error("Tab should stay native"); },
  }, root);
  assert.equal(tabIgnored, false);

  const enterIgnored = handleStationKey({
    key: "Enter",
    target: stations[1],
    preventDefault() { throw new Error("Enter should stay native"); },
  }, root);
  assert.equal(enterIgnored, false);

  const textarea = { tagName: "TEXTAREA" };
  assert.equal(handleStationKey({
    key: "ArrowRight",
    target: textarea,
    preventDefault() { throw new Error("editable fields keep arrow keys"); },
  }, root), false);
});

test("Badges shelf and station keyboard markup stay accessible with 44px targets and zero ampersands", () => {
  const copy = visibleCopy(html);
  assert.equal(copy.includes("&"), false, "visible copy must not contain &");
  assert.match(copy, /Focus Badges/);
  assert.match(copy, /Quiet Ring/);
  assert.match(copy, /Warm Lantern/);
  assert.match(copy, /Daily Light/);
  assert.match(copy, /Seven Lanterns/);
  assert.match(copy, /Evening Glow/);
  assert.match(html, /id="badge-shelf"/);
  assert.match(html, /data-station-group="badges"/);
  assert.match(html, /data-station-group="daily"/);
  assert.match(html, /data-station-group="hud"/);
  assert.match(html, /\.focus-badge\s*\{[^}]*min-height:\s*44px/);
  assert.match(html, /\.focus-badge\s*\{[^}]*min-width:\s*44px/);
  assert.match(html, /\.focus-badge:focus-visible/);
  assert.match(html, /outline:\s*3px solid #E8A33D/);
  assert.match(html, /badges\.js/);
  assert.match(html, /keyboard-nav\.js/);
  assert.match(html, /aria-label="Breath Ring"/);
  assert.match(html, /aria-label="Infuse Lantern"/);
  assert.match(html, /aria-label="Quiet Ring, locked/);
  assert.match(swSrc, /\/badges\.js/);
  assert.match(swSrc, /\/keyboard-nav\.js/);
  assert.match(swSrc, /mindscape-shell-v4/);
  assert.equal((html.match(/data-badge="/g) || []).length, 5);

  const marked = [];
  const root = {
    querySelector(selector) {
      const el = fakeStation(selector);
      marked.push(selector);
      return el;
    },
    querySelectorAll() { return []; },
  };
  assert.equal(markStations(root) >= 10, true);
  assert.equal(listStations({ querySelectorAll() { return [fakeStation("a")]; } }).length, 1);
});
