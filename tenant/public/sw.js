const CACHE_VERSION = "v1";
const ASSET_CACHE = "tenant-portal-assets-" + CACHE_VERSION;
const API_CACHE = "tenant-portal-api-" + CACHE_VERSION;

const DEV_MODE =
  typeof self !== "undefined" &&
  typeof self.location !== "undefined" &&
  (self.location.port === "5175" ||
    (self.location.hostname === "localhost" && self.location.port !== ""));

if (!DEV_MODE) {
  self.addEventListener("install", (event) => {
    self.skipWaiting();
    event.waitUntil(
      (async () => {
        const cache = await caches.open(ASSET_CACHE);
        await cache.addAll([
          "/",
          "/index.html",
          "/manifest.json",
          "/OMNISUITE_ICON_CLEAR.png",
        ]);
      })(),
    );
  });
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== ASSET_CACHE && k !== API_CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

const AUTH_PATHS = [
  "/api/tenant/auth/",
  "/api/tenant/me",
];

function isAuthRequest(url) {
  return AUTH_PATHS.some((path) =>
    path.endsWith("/") ? url.pathname.startsWith(path) : url.pathname === path,
  );
}

function isApiRequest(url) {
  return url.pathname.startsWith("/api") || /\/api\//.test(url.pathname);
}

async function staleWhileRevalidate(cacheName, request) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const networkPromise = (async () => {
    try {
      const ctrl = new AbortController();
      const swTimeout = setTimeout(() => ctrl.abort(), 5000);
      const resp = await fetch(request, { signal: ctrl.signal });
      clearTimeout(swTimeout);
      if (resp && resp.ok) {
        const t = resp.type;
        const canCache =
          request.method === "GET" &&
          (t === "basic" ||
            t === "default" ||
            (t === "opaque" &&
              typeof request.url === "string" &&
              request.url.startsWith(self.location.origin)));
        if (canCache) {
          try {
            await cache.put(request, resp.clone());
          } catch {}
        }
      }
      return resp;
    } catch (e) {
      if (cached) return cached;
      return new Response(
        JSON.stringify({ message: "Network unavailable", offline: true }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      );
    }
  })();
  return cached || networkPromise;
}

async function cacheFirstWithNetworkFallback(cacheName, request) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) {
    const contentType = cached.headers.get("content-type") || "";
    if (request.destination === "script" && contentType.includes("text/html")) {
      await cache.delete(request);
    } else {
      return cached;
    }
  }
  try {
    const resp = await fetch(request);
    if (resp && resp.ok && request.method === "GET") {
      const contentType = resp.headers.get("content-type") || "";
      if (request.destination === "script" && contentType.includes("text/html")) {
        return Response.error();
      }
      try {
        await cache.put(request, resp.clone());
      } catch {}
    }
    return resp;
  } catch {
    return Response.error();
  }
}

if (!DEV_MODE) {
  self.addEventListener("fetch", (event) => {
    const req = event.request;
    const url = new URL(req.url);

    if (url.origin !== self.location.origin) return;

    if (req.mode === "navigate") {
      event.respondWith(
        (async () => {
          try {
            const resp = await fetch(req);
            const cache = await caches.open(ASSET_CACHE);
            if (resp && resp.ok) {
              try {
                await cache.put("/index.html", resp.clone());
              } catch {}
            }
            return resp;
          } catch {
            const cached = await caches.match("/index.html");
            return cached || Response.error();
          }
        })(),
      );
      return;
    }

    const dest = req.destination;
    if (dest === "script" && url.pathname.startsWith("/assets/")) {
      event.respondWith(cacheFirstWithNetworkFallback(ASSET_CACHE, req));
      return;
    }
    if (dest === "style" || dest === "image" || dest === "font") {
      event.respondWith(cacheFirstWithNetworkFallback(ASSET_CACHE, req));
      return;
    }

    if (isAuthRequest(url)) return;

    if (isApiRequest(url) && req.method === "GET") {
      event.respondWith(staleWhileRevalidate(API_CACHE, req));
      return;
    }
  });
}
