/* Service worker for the installable app.
   It only keeps a copy of the page itself so the app can still open without internet.
   It never touches data/*.json (trades, backtest, reviews, news) or anything from other sites:
   those requests go straight to the network exactly as before. */
var CACHE = "journal-shell-v2";
var SHELL = ["./", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/favicon-32.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}));
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;      // other sites: untouched
  if (url.pathname.indexOf("/data/") !== -1) return;     // trade data: always network, never cached
  if (url.pathname.indexOf("/goals/") !== -1) return;    // goals app has its own service worker

  if (req.mode === "navigate") {
    // The page: always try the newest version first, fall back to the saved copy when offline.
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put("./", copy); }); }
      return res;
    }).catch(function () {
      return caches.match("./").then(function (r) { return r || Response.error(); });
    }));
    return;
  }

  if (url.pathname.indexOf("/icons/") !== -1 || url.pathname.slice(-20) === "manifest.webmanifest") {
    // Icons and manifest: network first, saved copy when offline.
    e.respondWith(fetch(req).catch(function () { return caches.match(req); }));
  }
});
