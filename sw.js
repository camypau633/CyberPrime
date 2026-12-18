'use strict';

const CACHE_NAME = 'cyberprime-static-v37';
const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './music.js',
  './game.js',
  './manifest.json',
  './assets/icon.svg',
  './assets/avatars/avatar-default.svg',
  './assets/avatars/avatar-fox.svg',
  './assets/avatars/avatar-robot.svg',
  './assets/avatars/avatar-alien.svg',
  './assets/avatars/avatar-ninja.svg',
  './assets/avatars/avatar-skull.svg',
  './assets/avatars/avatar-dragon.svg',
  './assets/avatars/avatar-ghost.svg',
  './assets/avatars/pixel-avatar-default.svg',
  './assets/avatars/pixel-avatar-fox.svg',
  './assets/avatars/pixel-avatar-robot.svg',
  './assets/avatars/pixel-avatar-alien.svg',
  './assets/avatars/pixel-avatar-ninja.svg',
  './assets/avatars/pixel-avatar-skull.svg',
  './assets/avatars/pixel-avatar-dragon.svg',
  './assets/avatars/pixel-avatar-ghost.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Always check the live site first. Cache is only an offline fallback.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request, { cache: 'no-store' });
      if (response && response.ok) {
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      const cached = await cache.match(request) || await cache.match('./index.html');
      if (cached) return cached;
      return new Response('Offline', { status: 503, statusText: 'Offline' });
    }
  })());
});
