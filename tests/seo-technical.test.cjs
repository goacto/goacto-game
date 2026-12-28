// Technical SEO checks for mindscape.goacto.com (SEO Sage brief, batch 3, Dec 28 2026).
// Run: node --test tests/seo-technical.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const web = path.join(root, 'build', 'web');
const SITE = 'https://mindscape.goacto.com';
const TITLE = 'Mindscape: Free Focus Game in Your Browser | GOACTO';

const read = (name) => fs.readFileSync(path.join(web, name), 'utf8');
const ldBlocks = (html) =>
  [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('robots.txt exists and references the sitemap', () => {
  const robots = read('robots.txt');
  assert.match(robots, /^User-agent:\s*\*/m);
  assert.match(robots, /^Allow:\s*\/\s*$/m);
  assert.match(robots, /^Sitemap:\s*https:\/\/mindscape\.goacto\.com\/sitemap\.xml\s*$/m);
  assert.doesNotMatch(robots, /^Disallow:\s*\/\s*$/m, 'robots.txt must not block the whole site');
});

test('sitemap.xml is a real XML sitemap listing the game home', () => {
  const xml = read('sitemap.xml');
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.match(xml, /<\/urlset>\s*$/);
  assert.doesNotMatch(xml, /<html|<!doctype/i);
  assert.match(xml, /<loc>https:\/\/mindscape\.goacto\.com\/<\/loc>/);
});

test('title says what the game is, and og:title and twitter:title match', () => {
  const html = read('index.html');
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  assert.equal(title, TITLE);
  assert.match(title.toLowerCase(), /focus game/);
  assert.ok(html.includes('<meta property="og:title" content="' + TITLE + '"'), 'og:title matches');
  assert.ok(html.includes('<meta name="twitter:title" content="' + TITLE + '"'), 'twitter:title matches');
  assert.doesNotMatch(html, /Mindscape by Team GOACTO<\/title>/);
});

test('canonical stays self-referencing and the page stays indexable', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="canonical" href="https:\/\/mindscape\.goacto\.com\/"\s*\/?>/);
  assert.doesNotMatch(html, /<meta[^>]*name="robots"[^>]*noindex/i);
});

test('VideoGame + SoftwareApplication JSON-LD is present once, with no ratings', () => {
  const blocks = ldBlocks(read('index.html'));
  const apps = blocks.filter((b) => [].concat(b['@type']).includes('SoftwareApplication'));
  assert.equal(apps.length, 1, 'exactly one SoftwareApplication JSON-LD block');
  const app = apps[0];
  assert.ok([].concat(app['@type']).includes('VideoGame'), 'co-typed as VideoGame');
  assert.equal(app.name, 'Mindscape');
  assert.equal(app.url, SITE + '/');
  assert.equal(app.applicationCategory, 'GameApplication');
  assert.equal(app.offers && app.offers.price, '0');
  assert.doesNotMatch(JSON.stringify(blocks), /aggregateRating|"review"|ratingValue|reviewCount/, 'no ratings or reviews');
});

test('new SEO text has no ampersand characters', () => {
  for (const f of ['robots.txt', 'sitemap.xml']) assert.doesNotMatch(read(f), /&/, f);
  const html = read('index.html');
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  assert.doesNotMatch(title, /&/);
  for (const b of ldBlocks(html)) assert.doesNotMatch(JSON.stringify(b), /&/);
});

test('vercel.json has no rewrite that could swallow /sitemap.xml or /robots.txt', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.equal(vercel.outputDirectory, 'build/web');
  for (const rw of vercel.rewrites || []) {
    const escaped = rw.source.replace(/[.+?^\x24{}()|[\]\\]/g, '\\$&');
    const re = new RegExp('^' + escaped.replace(/:[a-zA-Z]+\*/g, '.*').replace(/:[a-zA-Z]+/g, '[^/]+') + '$');
    for (const p of ['/sitemap.xml', '/robots.txt']) assert.ok(!re.test(p), 'rewrite ' + rw.source + ' would swallow ' + p);
  }
});
