// Version: cyclodash-v32-ftms-elliptic
const CACHE_NAME = 'cyclodash-v32-ftms-elliptic';
const ASSETS = [
  './index.html',
  './css/variables.css',
  './css/base.css',
  './css/app.css',
  './css/session-detail.css',
  './css/email.css',
  './fonts/inter-latin.woff2',
  './js/vendor/chart.umd.js',
  './js/state.js',
  './js/ble-protocols.js',
  './js/supabase.js',
  './js/storage.js',
  './js/profiles.js',
  './js/training-library.js',
  './js/bluetooth.js',
  './js/workout.js',
  './js/analytics.js',
  './js/ftp-estimator.js',
  './js/training-recommendations.js',
  './js/training-feedback.js',
  './js/gemini.js',
  './js/training-ui.js',
  './js/history.js',
  './js/email.js',
  './js/session-detail.js',
  './js/session.js',
  './js/ui-redesign.js',
  './js/main.js',
  './manifest.json',
  './icons/cyclodash.svg',
  './icons/cyclodash-192.png',
  './icons/cyclodash-512.png'
];

function freshRequest(request) {
  return typeof Request === 'function' ? new Request(request, { cache: 'no-store' }) : request;
}

// Installation et mise en cache initiale
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(ASSETS.map(async (asset) => {
        const response = await fetch(freshRequest(asset));
        if (!response.ok) throw new Error(`Impossible de mettre en cache ${asset}`);
        await cache.put(asset, response);
      }));
    })
  );
});

// Activation à la demande via message pour ne pas interrompre une séance en cours
self.addEventListener('message', (event) => {
  if (event.data && event.data.action === 'skipWaiting') {
    self.skipWaiting();
  }
});

// Nettoyage des anciens caches lors de l'activation
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Navigation réseau avec secours hors ligne, ressources statiques cache-first.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const requestUrl = new URL(e.request.url);

  // Laisser passer sans interception les API et ressources tierces (notamment
  // une future intégration Supabase).
  if (requestUrl.origin !== self.location.origin) return;

  // En développement, localhost doit toujours refléter les fichiers présents
  // sur le serveur local. Le navigateur garde le contrôle du cache HTTP.
  if (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1') return;

  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(freshRequest(e.request))
        .catch(() => caches.match('./index.html'))
    );
    return;
  }
  // En ligne, récupérer la dernière ressource puis actualiser le cache.
  // Hors-ligne, utiliser la dernière copie connue.
  e.respondWith(
    fetch(freshRequest(e.request))
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(e.request))
  );
});
