const CACHE_NAME = 'focus-space-v1';

// Add all your core files here. If you have an alarm.mp3, add it!
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './src/style.css',
  './src/script.js',
  './manifest.json'
];

// Install Event: Caches the files
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Caching offline assets');
        return cache.addAll(ASSETS_TO_CACHE);
      })
  );
});

// Fetch Event: Serves files from cache if offline
self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => {
        // Return cached version or download from network
        return response || fetch(event.request);
      })
  );
});