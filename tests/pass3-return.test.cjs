const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  STORAGE_KEY,
  RESUME_LABEL,
  hasLocalProgress,
  markLocalProgress,
  applyResumeCta,
  requestResume,
} = require("../build/web/resume-progress.js");

const html = fs.readFileSync(path.join(__dirname, "../build/web/index.html"), "utf8");
const manifestPath = path.join(__dirname, "../build/web/manifest.webmanifest");
const ogPath = path.join(__dirname, "../build/web/og-image.png");

function mem() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

function fakeBtn(id) {
  return {
    id,
    hidden: id === "continue-btn",
    style: { display: id === "continue-btn" ? "none" : "" },
    textContent: id === "continue-btn" ? RESUME_LABEL : "Play free now",
  };
}

function pngSize(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf[0], 0x89);
  assert.equal(buf.toString("ascii", 1, 4), "PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test("Continue where you left off stays hidden until local progress exists", () => {
  assert.match(html, /<button id="continue-btn" type="button" hidden>Continue where you left off<\/button>/);
  assert.match(html, /resume-progress\.js/);
  const play = fakeBtn("play-btn");
  const cont = fakeBtn("continue-btn");
  const empty = mem();
  assert.equal(hasLocalProgress(empty), false);
  assert.equal(applyResumeCta(play, cont, empty), false);
  assert.equal(play.hidden, false);
  assert.equal(cont.hidden, true);
});

test("Continue where you left off appears when local progress exists and resumes cleanly", () => {
  const storage = mem();
  markLocalProgress(storage, { saved: true, spot: "bedroom" });
  assert.equal(hasLocalProgress(storage), true);
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).spot, "bedroom");

  const play = fakeBtn("play-btn");
  const cont = fakeBtn("continue-btn");
  assert.equal(applyResumeCta(play, cont, storage), true);
  assert.equal(cont.hidden, false);
  assert.equal(cont.textContent, "Continue where you left off");
  assert.equal(play.hidden, true);

  const win = { sessionStorage: mem() };
  assert.equal(requestResume(win), true);
  assert.equal(win.mindscapeResumeRequested, true);
  assert.equal(win.sessionStorage.getItem("mindscape:resume"), "1");
  assert.match(html, /continueBtn\.addEventListener\('click'/);
  assert.match(html, /startEngine\(true\)/);
  assert.match(html, /RP\.requestResume\(window\)/);
});

test("og:image and PWA manifest tags are present", () => {
  assert.match(html, /<meta property="og:image" content="https:\/\/mindscape\.goacto\.com\/og-image\.png"/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image"/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/mindscape\.goacto\.com\/og-image\.png"/);
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest"/);
  assert.equal(fs.existsSync(ogPath), true, "og-image.png missing");
  assert.deepEqual(pngSize(ogPath), { width: 1200, height: 630 });

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.name, "Mindscape by GOACTO");
  assert.equal(manifest.theme_color, "#121212");
  assert.equal(manifest.background_color, "#121212");
  assert.equal(manifest.display, "standalone");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 1);
  for (const icon of manifest.icons) {
    const iconPath = path.join(__dirname, "../build/web", icon.src.replace(/^\//, ""));
    assert.equal(fs.existsSync(iconPath), true, "missing manifest icon " + icon.src);
  }
});

test("every img tag has an alt attribute", () => {
  const imgs = html.match(/<img\b[^>]*>/gi) || [];
  assert.ok(imgs.length >= 2, "expected the shell img tags");
  for (const tag of imgs) {
    assert.match(tag, /\balt\s*=\s*["'][^"']*["']/, "img missing alt: " + tag);
    const alt = (tag.match(/\balt\s*=\s*["']([^"']*)["']/) || [])[1];
    assert.ok(alt && alt.trim().length > 0, "visible img needs descriptive alt: " + tag);
  }
  assert.match(html, /id="play-gate-icon"[^>]*alt="Mindscape icon"/);
  assert.match(html, /id="status-splash"[^>]*alt="Mindscape loading splash"/);
});

test("primary controls use amber focus-visible rings", () => {
  assert.match(html, /:focus-visible/);
  assert.match(html, /outline:\s*3px solid #E8A33D/);
  assert.match(html, /#play-btn:focus-visible/);
  assert.match(html, /#continue-btn:focus-visible/);
  assert.match(html, /#focus-log-diff a:focus-visible/);
  assert.match(html, /#book-guide:focus-visible/);
  assert.match(html, /#ecosystem-games:focus-visible/);
});
