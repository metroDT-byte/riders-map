const CACHE = "riders-map-v11";
const SCOPE = self.registration.scope;
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./tle/fallback.tle", "./tle/starlink.tle", "./tle/bluewalker.tle", "./dem/ozarks.json", "./events/launches.json", "./events/fireballs.json", "./events/kp.json", "./events/reentries.json"].map(
  (path) => new URL(path, SCOPE).href,
);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

async function starlinkResponse() {
  const cache = await caches.open("riders-tle-v1");
  try {
    const live = await fetch("https://celestrak.org/NORAD/elements/supplemental/sup-gp.php?FILE=starlink&FORMAT=tle");
    if (live.ok) {
      const text = await live.text();
      if (text.includes("STARLINK")) {
        await cache.put("starlink-live", new Response(text, { headers: { "content-type": "text/plain" } }));
        return new Response(text, { headers: { "content-type": "text/plain" } });
      }
    }
  } catch {
    // Fall through to the last good Starlink file.
  }
  const cached = await cache.match("starlink-live");
  if (cached) return cached;
  return fetch(new URL("./tle/starlink.tle", SCOPE).href);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.endsWith("/tle/starlink.tle")) {
    event.respondWith(starlinkResponse());
    return;
  }
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetched = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached || caches.match(new URL("./index.html", SCOPE).href));
      return fetched.catch(() => cached || caches.match(new URL("./index.html", SCOPE).href));
    }),
  );
});
