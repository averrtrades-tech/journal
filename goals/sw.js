/* Service worker za app Prelomnica: shrani samo stran, da se odpre brez interneta.
   Podatki (GitHub API, trade dnevnik) gredo vedno naravnost na splet. */
var CACHE = "prelomnica-shell-v1";
var SHELL = ["./", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}));
  self.skipWaiting();
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("prelomnica-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.indexOf("/goals/") === -1) return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put("./", copy); }); }
      return res;
    }).catch(function () { return caches.match("./").then(function (r) { return r || Response.error(); }); }));
    return;
  }
  if (url.pathname.indexOf("/icons/") !== -1 || url.pathname.slice(-20) === "manifest.webmanifest") {
    e.respondWith(fetch(req).catch(function () { return caches.match(req); }));
  }
});
