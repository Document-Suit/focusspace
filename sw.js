const CACHE_NAME = 'focus-space-v1';

// Add all your core files here. If you have an alarm.mp3, add it!
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './src/style.css',
  './src/script.js',
  './manifest.json',
  './public/music/b_noise.wav',
  './public/music/rain.wav',
  './public/music/cafe.wav',
  './public/music/w_noise.wav',
  './public/music/fire.wav',
  './public/music/fan.mp3',
  './public/music/library.wav',
  './public/music/thunder.wav',
  './public/music/wind.wav',
  './public/lofi/lof_jazz.mp3',
  './public/lofi/lofi_midnight.mp3',
  './public/lofi/night_study.mp3'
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