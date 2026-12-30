const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "../build/web/index.html"), "utf8");

function rule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = html.match(new RegExp(escaped + "\\s*\\{([^}]*)\\}"));
  assert.ok(m, selector + " rule exists");
  return m[1];
}

const linkRule = rule("#focus-log-diff a");

test("Focus Log link keeps its 44px tap target", () => {
  assert.match(linkRule, /min-height:\s*44px/);
  assert.match(linkRule, /min-width:\s*44px/);
  assert.match(linkRule, /padding:\s*10px 0/);
  assert.match(linkRule, /display:\s*inline-flex/);
});

test("Focus Log tap box does not stretch the sentence line spacing", () => {
  const m = linkRule.match(/margin-block:\s*(-?\d+(?:\.\d+)?)px/);
  assert.ok(m, "margin-block is set on the Focus Log link");
  const mb = parseFloat(m[1]);
  // The link box is 64px tall (44px min height plus 10px padding each side).
  // A text line is about 21px, so each side must give back about 20px.
  assert.ok(mb <= -16, "margin-block must be -16px or less, got " + mb);
  assert.ok(mb >= -22, "margin-block must not pull lines into each other, got " + mb);
  assert.match(linkRule, /vertical-align:\s*middle/);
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

test("Focus Log keyboard ring stays around the link text", () => {
  const focus = rule("#focus-log-diff a:focus-visible");
  const m = focus.match(/outline-offset:\s*(-?\d+(?:\.\d+)?)px/);
  assert.ok(m, "outline-offset is set for the focused Focus Log link");
  assert.ok(parseFloat(m[1]) <= -10, "focus ring must be pulled in to the link text, got " + m[1]);
});
