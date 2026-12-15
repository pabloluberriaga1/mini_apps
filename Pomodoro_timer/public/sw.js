// Cucú · service worker
// - Los archivos de la app (HTML y JS) se piden primero a la red, así siempre ves la última versión;
//   si no hay conexión, se usa la copia guardada (la app arranca y funciona en modo "solo este dispositivo").
// - Fuentes y el SDK de Firebase (URLs con versión, no cambian) se sirven desde la caché.
// - Firestore, Realtime Database y el inicio de sesión nunca pasan por la caché.
// Cambiá VERSION cuando agregues o renombres archivos de la lista APP.
const VERSION = "cucu-v3";
const APP = [
  "./", "./index.html", "./manifest.webmanifest",
  "./firebase-backend.js", "./firebase-config.js", "./novedades.js", "./ideas.js", "./tareas.js", "./emojis.js", "./radio.js",
  "./icons/icon.svg", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-512.png", "./icons/apple-touch-icon.png"
];
const ESTATICOS = /^https:\/\/(www\.gstatic\.com\/firebasejs\/|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/)/;

self.addEventListener("install", e => {
  // Si algún archivo falla (por ejemplo firebase-config.js en local), se guardan los demás igual.
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(APP.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Tocar un aviso (fin de bloque) abre Cucú o vuelve a la ventana que ya estaba abierta.
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    const w = cs.find(c => "focus" in c);
    return w ? w.focus() : self.clients.openWindow("./");
  }));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    if (url.pathname.startsWith("/__/")) return; // rutas internas de Firebase Hosting
    // Red primero; si falla, caché. Las páginas con ?sala=... caen en index.html.
    e.respondWith(
      fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req.mode === "navigate" ? "./index.html" : req, copy)); }
        return res;
      }).catch(() => caches.match(req.mode === "navigate" ? "./index.html" : req, { ignoreSearch: req.mode === "navigate" }))
    );
    return;
  }

  if (ESTATICOS.test(req.url)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    })));
  }
  // Todo lo demás (Firestore, Realtime Database, Auth, GIFs) va directo a la red.
});
