// Menu contrast check for the two Godot-canvas labels from the 2026-12-30 playtest.
// Parses the colour values in the Godot source and computes WCAG 2.x contrast
// against the backgrounds sampled from production screenshots.
//   node --test tests/menu-contrast.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const MIN = 4.5;

// Sampled from prod screenshots in /workspace/goacto/mindscape-2026-12-30/.
const LOAD_BUTTON_BG = [17, 18, 20]; // Load Game button fill on the main menu
const PAGE_BG = [5, 5, 15]; // canvas behind "Report Bugs and Share Feedback"
const MENU_BG = [5, 6, 11]; // main menu backdrop, in case the button is flat

function lin(c) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function lum([r, g, b]) {
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrast(a, b) {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
// Godot stores colours as floats; the canvas shows 8-bit values. Alpha blends in sRGB space.
function to8(c) {
  return c.slice(0, 3).map((v) => Math.round(v * 255));
}
function over(c, bg) {
  const a = c.length > 3 ? c[3] : 1;
  const fg = to8(c);
  return fg.map((v, i) => v * a + bg[i] * (1 - a));
}
function parseColor(text) {
  const m = text.match(/Color\(\s*([^)]+)\)/);
  assert.ok(m, "no Color(...) in: " + text);
  return m[1].split(",").map((s) => Number(s.trim()));
}

function loadButtonBlock() {
  const tscn = fs.readFileSync(path.join(ROOT, "godot/scenes/main_menu/main_menu.tscn"), "utf8");
  const start = tscn.indexOf('[node name="LoadButton"');
  assert.ok(start >= 0, "LoadButton node missing");
  const end = tscn.indexOf("\n[node ", start + 1);
  return tscn.slice(start, end < 0 ? undefined : end);
}
function override(block, key) {
  const re = new RegExp("theme_override_colors/" + key + "\\s*=\\s*(Color\\([^)]*\\))");
  const m = block.match(re);
  return m ? parseColor(m[1]) : null;
}

function feedbackColors() {
  const gd = fs.readFileSync(path.join(ROOT, "godot/autoload/GameManager.gd"), "utf8");
  const out = {};
  for (const key of ["font_color", "font_hover_color"]) {
    const re = new RegExp("feedback_btn\\.add_theme_color_override\\(\"" + key + "\",\\s*(Color\\([^)]*\\))");
    const m = gd.match(re);
    assert.ok(m, "feedback " + key + " missing");
    out[key] = parseColor(m[1]);
  }
  return out;
}

test("Load Game label is at least 4.5:1 on its button", () => {
  const c = override(loadButtonBlock(), "font_color");
  assert.ok(c, "LoadButton font_color override missing");
  for (const bg of [LOAD_BUTTON_BG, MENU_BG]) {
    const r = contrast(over(c, bg), bg);
    assert.ok(r >= MIN, "Load Game contrast " + r.toFixed(2) + ":1 on " + bg + " is below " + MIN);
  }
});

test("Load Game stays readable on hover, press and focus", () => {
  const block = loadButtonBlock();
  const base = override(block, "font_color");
  for (const key of ["font_hover_color", "font_pressed_color", "font_focus_color"]) {
    const c = override(block, key) || base;
    const r = contrast(over(c, LOAD_BUTTON_BG), LOAD_BUTTON_BG);
    assert.ok(r >= MIN, "Load Game " + key + " contrast " + r.toFixed(2) + ":1 is below " + MIN);
  }
});

test("Load Game is not disabled (it opens the import panel even with no save)", () => {
  const gd = fs.readFileSync(path.join(ROOT, "godot/scenes/main_menu/main_menu.gd"), "utf8");
  assert.ok(!/load_button\.disabled\s*=/.test(gd), "LoadButton is disabled somewhere");
  assert.ok(!/^disabled = true/m.test(loadButtonBlock()), "LoadButton disabled in the scene");
});

test("Report Bugs and Share Feedback is at least 4.5:1", () => {
  const c = feedbackColors().font_color;
  const r = contrast(over(c, PAGE_BG), PAGE_BG);
  assert.ok(r >= MIN, "feedback contrast " + r.toFixed(2) + ":1 is below " + MIN);
});

test("Report Bugs and Share Feedback hover stays brighter than its resting state", () => {
  const { font_color: rest, font_hover_color: hover } = feedbackColors();
  const rr = contrast(over(rest, PAGE_BG), PAGE_BG);
  const hr = contrast(over(hover, PAGE_BG), PAGE_BG);
  assert.ok(hr >= MIN, "feedback hover contrast " + hr.toFixed(2) + ":1 is below " + MIN);
  assert.ok(hr > rr, "feedback hover (" + hr.toFixed(2) + ") is not brighter than rest (" + rr.toFixed(2) + ")");
});

function missionLineColor() {
  const tscn = fs.readFileSync(path.join(ROOT, "godot/scenes/main_menu/main_menu.tscn"), "utf8");
  const start = tscn.indexOf('[node name="GOACTOLabel"');
  assert.ok(start >= 0, "GOACTOLabel node missing");
  const end = tscn.indexOf("\n[node ", start + 1);
  const block = tscn.slice(start, end < 0 ? undefined : end);
  assert.ok(block.includes('text = "Growing Ourselves And Contributing To Others"'), "mission line wording changed");
  const c = override(block, "font_color");
  assert.ok(c, "GOACTOLabel font_color override missing");
  return c;
}

test("Mission line under the menu is at least 4.5:1 on the menu background", () => {
  const c = missionLineColor();
  const r = contrast(over(c, MENU_BG), MENU_BG);
  assert.ok(r >= MIN, "mission line contrast " + r.toFixed(2) + ":1 is below " + MIN);
});
