const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "../build/web/index.html"), "utf8");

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

test("entry gate has one primary CTA labeled Play free now", () => {
  const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/gi) || [];
  const playButtons = buttons.filter((tag) => /id=["']play-btn["']/.test(tag));
  assert.equal(playButtons.length, 1, "exactly one Play button");
  assert.match(playButtons[0], />\s*Play free now\s*</);
  assert.equal(html.includes(">Play</button>"), false, "bare Play label is gone");
  assert.equal((html.match(/Play free now/g) || []).length, 1);
});

test("entry copy is honest and consistent: free to play, early access", () => {
  const copy = visibleCopy(html);
  assert.match(copy, /Early access\. Free to play in your browser\./);
  assert.match(copy, /Play free now/);
  assert.equal(/Early access/.test(copy) && /Play free now/.test(copy), true);
  assert.equal(copy.includes("Play free now") && copy.includes("Early access"), true);
});

test("player-facing shell copy uses and, never an ampersand or GTA mark", () => {
  const copy = visibleCopy(html);
  assert.equal(copy.includes("&"), false, "visible copy must not contain &");
  assert.equal(/&amp;/i.test(html), false, "shell must not encode an ampersand in copy");
  assert.equal(/\bGTA\b/.test(copy), false, "no GTA marks in player-facing copy");
  assert.equal(/Grand Theft Auto/i.test(copy), false);
  assert.match(copy, /Growing Ourselves and Contributing To Others/);
});

test("390px framing keeps overflow clipped and 44px tap targets", () => {
  assert.match(html, /overflow-x:\s*hidden/);
  assert.match(html, /#play-btn\s*\{[^}]*min-height:\s*48px/);
  assert.match(html, /#play-btn\s*\{[^}]*min-width:\s*44px/);
  // The Focus Log link is text-sized; its 44px tap area comes from the ::before box, measured in focus-log-spacing.
  assert.match(html, /#focus-log-diff a::before\s*\{[^}]*inset:\s*-12px/);
  assert.match(html, /#book-guide\s*\{[^}]*min-height:\s*44px/);
  assert.match(html, /@media \(max-width: 390px\)/);
  assert.match(html, /\.focus-log-wrap\s*\{[^}]*white-space:\s*nowrap/);
  assert.equal((html.match(/white-space:\s*nowrap/g) || []).length, 2, "only the short Focus Log label stays unwrapped");
  assert.match(html, /<a href="https:\/\/focus\.goacto\.com">Focus Log<\/a>\./);
  assert.equal(html.includes("Focus Log</a> ."), false, "no stray space before the Focus Log period");
  assert.match(html, /#focus-log-diff a\s*\{[^}]*position:\s*relative/);
});

test("rotate hint stays off the first-minute gate and keeps the phone-frame rules", () => {
  assert.match(html, /<body class="gate-open">/);
  assert.match(html, /body\.gate-open #rotate-hint \{ display: none; \}/);
  assert.match(html, /Turn your phone sideways/);
  assert.match(html, /orientation: portrait/);
  assert.match(html, /max-width: 500px/);
  assert.match(html, /document\.body\.classList\.remove\('gate-open'\)/);
});
