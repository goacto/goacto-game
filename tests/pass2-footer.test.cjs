const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "../build/web/index.html"), "utf8");

const GAMES_URL = "https://goacto.com/pages/games";
const LINK_TEXT = "Explore all GOACTO games and tools";

function anchors(source) {
  return source.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || [];
}

function attr(tag, name) {
  const m = tag.match(new RegExp("\\b" + name + "\\s*=\\s*[\"']([^\"']*)[\"']", "i"));
  return m ? m[1] : "";
}

function text(tag) {
  return tag.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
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

test("shell footer has one quiet ecosystem link to all GOACTO games and tools", () => {
  const footer = html.match(/<footer\b[^>]*id=["']shell-footer["'][^>]*>[\s\S]*?<\/footer>/i);
  assert.ok(footer, "shell footer missing");
  const links = anchors(footer[0]).filter((a) => attr(a, "href").replace(/\/$/, "") === GAMES_URL);
  assert.equal(links.length, 1, "exactly one ecosystem games link");
  assert.equal(text(links[0]), LINK_TEXT);
  assert.equal(attr(links[0], "target"), "_blank");
  assert.equal(attr(links[0], "rel"), "noopener noreferrer");
  assert.equal((html.match(new RegExp(LINK_TEXT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length, 1);
  assert.match(html, /#ecosystem-games\s*\{[^}]*opacity:\s*0\.78/);
  assert.match(html, /#ecosystem-games\s*\{[^}]*max-width:\s*100%/);
  assert.match(html, /#ecosystem-games\s*\{[^}]*min-height:\s*44px/);
  assert.equal(/#ecosystem-games\s*\{[^}]*white-space:\s*nowrap/.test(html), false);
});

test("ecosystem footer copy stays free of ampersands", () => {
  const copy = visibleCopy(html);
  assert.equal(copy.includes("&"), false, "visible copy must not contain &");
  assert.match(copy, /Explore all GOACTO games and tools/);
  assert.match(copy, /Free one-page book guide/);
  assert.match(copy, /Focus Log/);
});
