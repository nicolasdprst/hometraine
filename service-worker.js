// Version: cyclodash-v34-resilient-assets
const CACHE_NAME = 'cyclodash-v34-resilient-assets';
const ASSET_VERSION = '34';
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

function versionedRequest(request) {
  if (typeof Request !== 'function' || typeof URL !== 'function') return freshRequest(request);
  const url = new URL(request.url || request, self.location.origin);
  url.searchParams.set('__cyclodash_asset', ASSET_VERSION);
  return new Request(url.toString(), { cache: 'no-store' });
}

function canonicalRequest(request) {
  if (typeof Request !== 'function' || typeof URL !== 'function') return request;
  const url = new URL(request.url || request, self.location.origin);
  url.search = '';
  return new Request(url.toString(), { cache: 'no-store' });
}

function isStaticAsset(request) {
  return /\.(?:css|js|svg|png|jpg|jpeg|webp|woff2?|ttf|json|ico)$/i.test(new URL(request.url).pathname);
}

// Installation et mise en cache initiale
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(ASSETS.map(async (asset) => {
        const response = await fetch(versionedRequest(asset));
        if (!response.ok) throw new Error(`Impossible de mettre en cache ${asset}`);
        await cache.put(asset, response);
      }));
    }).then(() => self.skipWaiting())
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

// Navigation et assets en réseau d'abord, avec secours hors ligne.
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
      fetch(versionedRequest(e.request))
        .catch(() => caches.match('./index.html'))
    );
    return;
  }
  // Les assets sont toujours demandés avec une clé de version. Cela neutralise
  // les caches HTTP/CDN persistants des téléphones qui reviennent longtemps
  // après la dernière ouverture de l'application.
  e.respondWith(
    fetch(isStaticAsset(e.request) ? versionedRequest(e.request) : freshRequest(e.request))
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(canonicalRequest(e.request), copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(e.request).then(hit => hit || caches.match(canonicalRequest(e.request))))
  );
});
