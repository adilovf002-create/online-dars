// Ilovani o'rnatish uchun minimal service worker (keshlash yo'q: dars doim jonli)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
