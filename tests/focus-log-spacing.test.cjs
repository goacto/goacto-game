const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const html = fs.readFileSync(path.join(__dirname, "../build/web/index.html"), "utf8");

function rule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = html.match(new RegExp(escaped + "\\s*\\{([^}]*)\\}"));
  assert.ok(m, selector + " rule exists");
  return m[1];
}

const linkRule = rule("#focus-log-diff a");

test("Focus Log link is back to its text size with the default outline", () => {
  assert.doesNotMatch(linkRule, /margin-block/);
  assert.doesNotMatch(linkRule, /min-height/);
  assert.doesNotMatch(linkRule, /padding/);
  assert.doesNotMatch(linkRule, /inline-flex/);
  assert.doesNotMatch(html, /#focus-log-diff a:focus-visible\s*\{[^}]*outline-offset/, "no Focus Log outline-offset override");
  assert.match(html, /a:focus-visible\s*\{[^}]*outline:\s*3px solid #E8A33D/);
  assert.match(html, /a:focus-visible\s*\{[^}]*outline-offset:\s*3px/);
});

test("Focus Log tap area comes from an invisible ::before box", () => {
  assert.match(linkRule, /position:\s*relative/);
  const before = rule("#focus-log-diff a::before");
  assert.match(before, /content:\s*""/);
  assert.match(before, /position:\s*absolute/);
  const m = before.match(/inset:\s*(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px/);
  assert.ok(m, "::before sets inset");
  // The text box is about 20px tall, so each side needs at least 12px to reach 44px.
  assert.ok(parseFloat(m[1]) <= -12, "vertical inset must be -12px or more outward, got " + m[1]);
});

test("Focus Log label still stays on one line with its period", () => {
  assert.match(html, /\.focus-log-wrap\s*\{[^}]*white-space:\s*nowrap/);
  assert.match(html, /<a href="https:\/\/focus\.goacto\.com">Focus Log<\/a>\./);
});

test("Focus Log sentence copy stays player-safe", () => {
  const p = html.match(/<p id="focus-log-diff">([\s\S]*?)<\/p>/);
  assert.ok(p, "Focus Log sentence exists");
  const text = p[1].replace(/<[^>]+>/g, "");
  assert.equal(text.includes("&"), false, "no & in player-facing text");
  assert.equal(/\$\d/.test(text), false, "no prices");
  assert.equal(/zach/i.test(text), false, "no personal names");
});

// Rendered checks: headless Chrome lays out the page, Tab focuses the link, and
// the focus ring box is compared with the text box.
let cache;
function results() {
  if (!cache) {
    const root = path.join(__dirname, "../build/web");
    const res = spawnSync("python3", [path.join(__dirname, "focus_log_measure.py"), root], { encoding: "utf8", timeout: 120000 });
    assert.equal(res.status, 0, "render measurement failed: " + (res.stderr || res.error));
    cache = JSON.parse(res.stdout.trim().split("\n").pop());
  }
  return cache;
}

for (const mode of ["1280", "390-touch"]) {
  test("Focus Log focus ring contains the link text at " + mode, () => {
    const m = results().find(r => r.mode === mode);
    assert.ok(m.focusedByTab, "Tab reaches the Focus Log link");
    assert.equal(m.ring.focusVisible, true);
    assert.equal(m.ring.style, "solid");
    assert.ok(m.ring.width >= 2, "focus ring is visible");
    const r = m.ring.box, t = m.text;
    assert.ok(r.left <= t.left && r.top <= t.top && r.right >= t.right && r.bottom >= t.bottom,
      "focus ring " + JSON.stringify(r) + " must contain text " + JSON.stringify(t));
  });

  test("Focus Log tap target is at least 44px and lines stay about 21px apart at " + mode, () => {
    const m = results().find(r => r.mode === mode);
    assert.ok(m.tapHeight >= 44, "tap height " + m.tapHeight);
    assert.ok(m.tapWidth >= 44, "tap width " + m.tapWidth);
    assert.ok(m.steps.length >= 1, "sentence wraps onto lines");
    for (const s of m.steps) assert.ok(s <= 26, "line step " + s + " should be about 21px");
  });
}
