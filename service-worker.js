/*
 * B-Chess Desktop — Service Worker (PWA)
 * Estrategia: HTML/JSON "network-first" (se actualiza al instante en cada visita),
 * assets estáticos "network-first" con caché de respaldo (offline).
 * Auto-update de verdad: al instalar un SW nuevo, toma el control al instante.
 * Al publicar una nueva versión en GitHub Pages, basta con recargar para recibirla.
 */
const VERSION = 'b-chess-desktop-v2.5.9-2026-12-15-h';
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './css/app.css',
  './css/about.css',
  './css/update_fix.css',
  './css/profile_home_fix.css',
  './css/ui_fixes.css',
  './css/broadcast.css',
  './css/tournament.css',
  './css/settings_redesign.css',
  './css/activity-ribbon.css',
  './js/app.js',
  './js/update.js',
  './js/splash.js',
  './js/setup-mode.js',
  './js/skills-library.js',
  './js/modules.js',
  './js/inspector.js',
  './js/lan.js',
  './js/pieces.js',
  './js/sounds.js',
  './js/engine.js',
  './js/net.js',
  './js/profile.js',
  './js/activity-ribbon.js',
  './js/vendor/butterchurn.min.js',
  './js/vendor/butterchurnPresets.min.js',
  './js/announcements.js',
  './announcements.json',
  './js/stats.js',
  './js/firebase-config.js',
  './js/lichess.js',
  './js/vendor/chess.min.js',
  './js/vendor/qrcode.min.js',
  './js/vendor/jsQR.min.js',
  './js/rating/idb.js',
  './js/rating/elo-engine.js',
  './js/rating/rating-engine.js',
  './js/rating/rating-manager.js',
  './js/rating/rating-store.js',
  './js/rating/export-rating.js',
  './js/rating/ratings.json',
  './js/rating/rating_vectors.json',
  './js/signing/ed25519.js',
  './js/pairing/qr-payload.js',
  './js/pairing/qr-scanner.js',
  './js/tournament/tournament-manager.js',
  './js/tournament/tournament-ui.js',
  './js/vendor/stockfish-19-lite-single.js',
  './js/vendor/stockfish-19-lite-single.wasm',
  './assets/animations/kitten-success.png',
  './assets/img/stockfish.png',
  './assets/img/logo.svg',
  './icono.ico',
  './assets/img/icon-192.png',
  './assets/img/icon-512.png',
  './assets/img/reloj-frame.webp',
  './assets/img/boton-tablero.webp',
  './assets/img/boton-tablero-2.webp',
  './assets/img/modes/modo-principiante.webp',
  './assets/img/modes/modo-profesional.webp',
  './assets/img/avatars/sheet1-1.webp',
  './assets/img/avatars/sheet1-2.webp',
  './assets/img/avatars/sheet1-3.webp',
  './assets/img/avatars/sheet1-4.webp',
  './assets/img/avatars/sheet1-5.webp',
  './assets/img/avatars/sheet1-6.webp',
  './assets/img/avatars/sheet1-7.webp',
  './assets/img/avatars/sheet1-8.webp',
  './assets/img/avatars/sheet2-1.webp',
  './assets/img/avatars/sheet2-2.webp',
  './assets/img/avatars/sheet2-3.webp',
  './assets/img/avatars/sheet2-4.webp',
  './assets/img/avatars/sheet2-5.webp',
  './assets/img/avatars/sheet2-6.webp',
  './assets/img/avatars/anime.webp',
  './assets/img/skins/preview-relojes-arriba-abajo.jpg',
  './assets/img/skins/preview-movimiento-reducido.jpg',
  './skins-catalog.json'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      // Tolerante: un archivo que falle NO debe impedir que el SW nuevo se
      // active (si addAll rechaza, skipWaiting nunca corre y la tablet se
      // queda para siempre en la versión vieja).
      return Promise.all(CORE.map(function (u) { return cache.add(u).catch(function () {}); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event.data === 'skipWaiting' && self.skipWaiting) self.skipWaiting();
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  var url = new URL(req.url);

  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  var accept = req.headers.get('accept') || '';
  var isHtml = accept.includes('text/html') || url.pathname.endsWith('.html') || url.pathname.endsWith('/');
  var isJson = url.pathname.endsWith('.json');

  function safelyCache(cacheName, request, res) {
    if (!res || res.status !== 200) return; // 206 Parciales no soportados por Cache API
    try {
      var clone = res.clone();
      caches.open(cacheName).then(function (cache) {
        cache.put(request, clone).catch(function () {});
      });
    } catch (e) {}
  }

  // index.html carga los assets con query strings de version ("?v=2026..."),
  // pero la cache offline guarda las URLs limpias. Sin esta busqueda doble el
  // fallback offline nunca encuentra nada y la PWA se rompe sin conexion.
  function matchCache(req, url) {
    return caches.match(req).then(function (cached) {
      if (cached) return cached;
      return caches.match(url.origin + url.pathname);
    });
  }

  // Red SIEMPRE revalidada (sin caché HTTP): al abrir la página o la PWA
  // instalada se baja la versión actual; sin red, respaldo en caché.
  // Esto evita el clásico "solo se actualiza con F5".
  var net = fetch(req, { cache: 'no-cache' });

  if (isHtml || isJson) {
    event.respondWith(
      net.then(function (res) {
        safelyCache(VERSION, req, res);
        return res;
      }).catch(function () {
        return matchCache(req, url).then(function (cached) { return cached || caches.match('./index.html'); });
      })
    );
    return;
  }

  // Estáticos: network-first revalidando; offline -> caché.
  event.respondWith(
    net.then(function (res) {
      safelyCache(VERSION, req, res);
      return res;
    }).catch(function () {
      return matchCache(req, url);
    })
  );
});
