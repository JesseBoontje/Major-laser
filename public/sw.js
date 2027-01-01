// Bewaart de app zelf, zodat hij ook zonder internet opent.
const CACHE = "major-laser-v30";
const BESTANDEN = ["/", "/index.html", "/styles.css", "/app.js", "/js/geo.js", "/js/gcode.js", "/js/grbl.js", "/js/opslag.js", "/js/nep-laser.js", "/js/inlog.js", "/js/proefkaart.js", "/js/tekst.js", "/js/foto.js", "/js/omtrek.js", "/js/opentype.js", "/js/frees.js", "/js/bol.js", "/js/dashboard.js", "/js/clipper.js", "/js/geschiedenis.js", "/js/dubbel.js", "/js/stap-venster.js", "/js/snijbreedte.js", "/js/speel.js", "/js/speel-venster.js", "/js/code-venster.js", "/js/nulpunt.js", "/js/nest.js", "/js/dxf.js", "/js/step.js", "/js/step-worker.js", "/js/step-lijnen.js", "/js/step-venster.js", "/js/kijk3d.js", "/fonts/allerta-stencil-latin-400-normal.woff", "/fonts/ibm-plex-sans-latin-400-normal.woff", "/fonts/ibm-plex-sans-latin-500-normal.woff", "/fonts/ibm-plex-sans-latin-600-normal.woff", "/fonts/ibm-plex-sans-latin-700-normal.woff", "/fonts/oswald-latin-400-normal.woff", "/fonts/pacifico-latin-400-normal.woff", "/fonts/roboto-slab-latin-700-normal.woff", "/img/berk.jpg", "/img/eik.jpg", "/manifest.webmanifest", "/icons/icon-192.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BESTANDEN)));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (/^\/(api|oauth|mcp|\.well-known)(\/|$)/.test(url.pathname) || e.request.method !== "GET") return;
  // Eerst het netwerk (altijd de nieuwste versie), anders de bewaarde kopie.
  e.respondWith(
    fetch(e.request)
      .then((r) => { const k = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, k)); return r; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("/index.html")))
  );
});
