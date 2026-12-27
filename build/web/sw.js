/* Mindscape web shell service worker.
 * Cache-first with network fallback for static shell assets.
 * Game binaries stay on the network so the Play gate still lazy-loads WASM.
 */
'use strict';

const CACHE_NAME = 'mindscape-shell-v4';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/play-progress.js',
  '/resume-progress.js',
  '/sound-toggle.js',
  '/save-code.js',
  '/daily-challenge.js',
  '/nightlight.js',
  '/badges.js',
  '/keyboard-nav.js',
  '/sw-register.js',
  '/robots.txt',
  '/sitemap.xml',
  '/manifest.webmanifest',
  '/index.icon.png',
  '/index.png',
  '/index.apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/og-image.png',
  '/favicon.ico',
];

function isGameBinary(pathname) {
  return /\.(wasm|pck)$/i.test(pathname) || /\/index\.js$/i.test(pathname);
}

function isShellAsset(pathname) {
  if (pathname === '/' || pathname === '/index.html') return true;
  return SHELL_ASSETS.indexOf(pathname) !== -1;
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) return caches.delete(key);
        return Promise.resolve();
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (!request || request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (isGameBinary(url.pathname)) return;

  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        if (response && response.ok && isShellAsset(url.pathname)) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(request, copy);
          }).catch(function () {});
        }
        return response;
      }).catch(function () {
        if (request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
          return caches.match('/index.html').then(function (page) {
            return page || caches.match('/');
          });
        }
        return caches.match(request);
      });
    })
  );
});
