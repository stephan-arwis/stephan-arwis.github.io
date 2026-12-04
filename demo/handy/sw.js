/* Offline-Speicher der Handy-Demo — erzeugt von tools/demo_handy_bauen.py. */
const CACHE = "arwis-backstube-202612041933-f71f38dc";
const DATEIEN = ["./", "ausl.css", "daten.json", "fonts/Inter-LICENSE.txt", "fonts/InterVariable.woff2", "icons/icon-128.png", "icons/icon-192.png", "icons/icon-256.png", "icons/icon-512.png", "index.html", "manifest.json", "src/app.js", "src/backstube.js", "src/bde/i18n/i18n.js", "src/bde/i18n/strings_de.js", "src/bde/i18n/strings_en.js", "src/bde/i18n/strings_fr.js", "src/bde/i18n/strings_nl.js", "src/bde/i18n/strings_pl.js", "src/bde/i18n/strings_tr.js", "src/bde/screens/auslastung_modal.js", "src/bde/state.js", "src/bde/util.js", "src/ergebnis.js", "src/heute.js", "src/plan.js", "src/vorproduktion.js", "src/woche.js", "src/zeit.js"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
/* Netz zuerst (immer der neueste Stand), offline aus dem Speicher. */
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then((r) => {
    const kopie = r.clone();
    caches.open(CACHE).then((c) => c.put(e.request, kopie));
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
