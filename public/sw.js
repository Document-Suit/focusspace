const CACHE_NAME = 'focus-space-v1';

// CORE ASSETS: Downloaded instantly on first visit
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/style.css',
  '/script.js',
  '/manifest.json',
  '/favicon.png' 
];

// 1. INSTALL EVENT (Caches the core UI)
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        return cache.addAll(ASSETS_TO_CACHE);
      })
  );
});

// 2. FETCH EVENT (Dynamic "Listen-Once, Keep-Forever" Audio Caching)
self.addEventListener('fetch', event => {
  // We only want to dynamically cache GET requests
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request)
      .then(cachedResponse => {
        // A. Serve from local disk cache if we already have it!
        if (cachedResponse) {
          return cachedResponse;
        }

        // B. If not in cache, fetch from the internet
        return fetch(event.request).then(networkResponse => {
          
          // Verify it's a valid local response before caching
          if(!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
            return networkResponse;
          }

          // Clone the audio file into the local disk cache for next time
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME)
            .then(cache => {
              cache.put(event.request, responseToCache);
            });

          return networkResponse; // Hand the original file to the Web Audio API
        });
        
      }).catch(err => {
        console.log('User is offline and audio file was not previously cached:', event.request.url);
      })
  );
});