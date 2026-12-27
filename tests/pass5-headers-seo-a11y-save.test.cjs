const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const {
  FORMAT,
  VERSION,
  PREFIX,
  collectState,
  exportSaveCode,
  parseSaveCode,
  importSaveCode,
} = require("../build/web/save-code.js");

const html = fs.readFileSync(path.join(__dirname, "../build/web/index.html"), "utf8");
const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, "../vercel.json"), "utf8"));
const robotsPath = path.join(__dirname, "../build/web/robots.txt");
const sitemapPath = path.join(__dirname, "../build/web/sitemap.xml");
const webRoot = path.join(__dirname, "../build/web");

const REQUIRED_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy-Report-Only":
    "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; connect-src 'self' https:;",
};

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

function catchAllHeaders() {
  const block = (vercel.headers || []).find((entry) => entry.source === "/(.*)");
  assert.ok(block, "catch-all header block missing");
  const map = {};
  for (const header of block.headers || []) map[header.key] = header.value;
  return map;
}

function serveWebRoot() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      const rel = urlPath === "/" ? "/index.html" : urlPath;
      const filePath = path.join(webRoot, rel.replace(/^\//, ""));
      if (!filePath.startsWith(webRoot) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end("missing");
        return;
      }
      const ext = path.extname(filePath);
      const types = {
        ".txt": "text/plain; charset=utf-8",
        ".xml": "application/xml; charset=utf-8",
        ".html": "text/html; charset=utf-8",
      };
      res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
      res.end(fs.readFileSync(filePath));
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function fetchLocal(server, pathname) {
  const { port } = server.address();
  return new Promise((resolve, reject) => {
    http.get({ hostname: "127.0.0.1", port, path: pathname }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString("utf8") }));
    }).on("error", reject);
  });
}

test("vercel.json sets the five missing OWASP security headers on all routes", () => {
  const headers = catchAllHeaders();
  for (const [key, value] of Object.entries(REQUIRED_HEADERS)) {
    assert.equal(headers[key], value, key + " mismatch");
  }
  assert.equal(headers["Cross-Origin-Opener-Policy"], "same-origin");
  assert.equal(headers["Cross-Origin-Embedder-Policy"], "require-corp");
});

test("robots.txt and sitemap.xml exist and return 200 at the site root", async () => {
  assert.equal(fs.existsSync(robotsPath), true, "robots.txt missing");
  assert.equal(fs.existsSync(sitemapPath), true, "sitemap.xml missing");
  const robots = fs.readFileSync(robotsPath, "utf8");
  const sitemap = fs.readFileSync(sitemapPath, "utf8");
  assert.match(robots, /User-agent:\s*\*/);
  assert.match(robots, /Allow:\s*\//);
  assert.match(robots, /Sitemap:\s*https:\/\/mindscape\.goacto\.com\/sitemap\.xml/);
  assert.match(sitemap, /<loc>https:\/\/mindscape\.goacto\.com\/<\/loc>/);

  const robotsRule = (vercel.headers || []).find((entry) => entry.source === "/robots.txt");
  const sitemapRule = (vercel.headers || []).find((entry) => entry.source === "/sitemap.xml");
  assert.ok(robotsRule, "robots.txt header rule missing");
  assert.ok(sitemapRule, "sitemap.xml header rule missing");

  const server = await serveWebRoot();
  try {
    const robotsRes = await fetchLocal(server, "/robots.txt");
    const sitemapRes = await fetchLocal(server, "/sitemap.xml");
    assert.equal(robotsRes.status, 200);
    assert.equal(sitemapRes.status, 200);
    assert.match(robotsRes.body, /Sitemap:\s*https:\/\/mindscape\.goacto\.com\/sitemap\.xml/);
    assert.match(sitemapRes.body, /https:\/\/mindscape\.goacto\.com\//);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("shell has a main landmark and a skip to content link", () => {
  assert.match(html, /<a class="skip-link" href="#main-content">Skip to content<\/a>/);
  assert.match(html, /<main id="main-content"/);
  assert.match(html, /<\/main>/);
  const skipIndex = html.indexOf('class="skip-link"');
  const mainIndex = html.indexOf('<main id="main-content"');
  assert.ok(skipIndex >= 0 && mainIndex > skipIndex, "skip link must come before main");
  assert.match(html, /\.skip-link\s*\{[^}]*transform:\s*translateY\(-160%\)/);
  assert.match(html, /\.skip-link:focus/);
  assert.match(html, /\.skip-link\s*\{[^}]*min-height:\s*44px/);
});

test("Save Code control exports and imports a versioned Mindscape save code", () => {
  assert.match(html, /<button id="save-code-btn" type="button" aria-expanded="false" aria-controls="save-code-panel">Save Code<\/button>/);
  assert.match(html, /save-code\.js/);
  assert.match(html, /#save-code-btn,[\s\S]*?#save-code-import\s*\{[^}]*min-height:\s*44px/);
  assert.match(html, /#save-code-btn,[\s\S]*?#save-code-import\s*\{[^}]*min-width:\s*44px/);
  assert.match(html, /#save-code-input\s*\{[^}]*min-height:\s*44px/);

  const source = mem();
  source.setItem("mindscape:progress:v1", JSON.stringify({ started: true, saved: true, spot: "bedroom" }));
  source.setItem("mindscape:sound:v1", "0");
  source.setItem("unrelated", "keep");

  const collected = collectState(source);
  assert.equal(collected["mindscape:progress:v1"].includes("bedroom"), true);
  assert.equal(collected["mindscape:sound:v1"], "0");
  assert.equal(Object.prototype.hasOwnProperty.call(collected, "unrelated"), false);

  const code = exportSaveCode(source);
  assert.equal(code.startsWith(PREFIX), true);
  const parsed = parseSaveCode(code);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.payload.format, FORMAT);
  assert.equal(parsed.payload.version, VERSION);

  const dest = mem();
  dest.setItem("mindscape:progress:v1", JSON.stringify({ started: true, spot: "old" }));
  dest.setItem("mindscape:sound:v1", "1");
  dest.setItem("keep-me", "yes");
  const restored = importSaveCode(dest, code);
  assert.equal(restored.ok, true);
  assert.equal(dest.getItem("mindscape:sound:v1"), "0");
  assert.equal(JSON.parse(dest.getItem("mindscape:progress:v1")).spot, "bedroom");
  assert.equal(dest.getItem("keep-me"), "yes");

  const roundTrip = exportSaveCode(dest);
  const again = parseSaveCode(roundTrip);
  assert.equal(again.ok, true);
  assert.deepEqual(again.payload.data, parsed.payload.data);

  assert.equal(parseSaveCode("").ok, false);
  assert.equal(parseSaveCode("not-a-code").ok, false);
  assert.equal(parseSaveCode(PREFIX + "@@@@").ok, false);
  assert.equal(importSaveCode(dest, '{"format":"other","version":1,"data":{}}').ok, false);
});

test("Pass 5 keeps Pass 1-4 copy rules and entry CTAs", () => {
  const copy = visibleCopy(html);
  assert.equal(copy.includes("&"), false, "visible copy must not contain &");
  assert.equal(/\bZach\b/.test(html), false);
  assert.equal(/\bEtched\b/.test(html), false);
  assert.match(copy, /Play free now/);
  assert.match(copy, /Continue where you left off/);
  assert.match(copy, /Sound off/);
  assert.match(copy, /Save Code/);
  assert.match(copy, /Skip to content/);
  assert.match(html, /sw\.js|sw-register\.js/);
});
