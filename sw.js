// Service worker: guarda la app para abrirla sin conexión.
// Cambia VERSION cada vez que publiques cambios para que los teléfonos se actualicen.
const VERSION = 'mis-tareas-v28';
const ARCHIVOS = [
  './', './index.html', './css/app.css', './js/firebase-config.js', './js/fechas.js', './js/quincenas.js', './js/store.js', './js/deudas.js', './js/excel.js', './js/app.js',
  './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
];
// Librerías de Firebase (versión fija): se guardan la primera vez para abrir la app sin señal.
const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.href.startsWith(FIREBASE_SDK)) {
    // La versión no cambia: primero la copia guardada, si no hay, la red.
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => {
      if (res.ok) { const copia = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copia)); }
      return res;
    })));
    return;
  }
  // El resto de Google (inicio de sesión, Firestore, fuentes) va directo a la red.
  if (url.origin !== self.location.origin) return;
  // Red primero (para recibir actualizaciones) y, si no hay conexión, la copia guardada.
  // 'no-cache' obliga a preguntarle a GitHub si hay versión nueva (si no, el navegador
  // podía seguir usando la vieja hasta 10 minutos después de publicar).
  e.respondWith(
    fetch(new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })).then((r) => {
      const copia = r.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copia));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});
