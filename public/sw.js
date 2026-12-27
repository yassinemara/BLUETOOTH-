// Service Worker for Bluetooth & Internet PWA - Fully Offline Capable with Background Sync & Auto-Update
const CACHE_NAME = "bluetooth-app-cache-v5";
const PRECACHE_ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/icon.png",
  "/icon.jpg"
];

// Install Event: Cache essential app shell
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log("[ServiceWorker] Pre-caching app shell");
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn("[ServiceWorker] Cache addAll warning:", err);
      });
    }).then(() => self.skipWaiting())
  );
});

// Activate Event: Clean old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            console.log("[ServiceWorker] Removing old cache:", cache);
            return caches.delete(cache);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch Event: Network-first for API with cached fallback, Cache-first / Stale-While-Revalidate for app assets
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Skip non-GET requests for caching
  if (req.method !== "GET") {
    return;
  }

  // Handle API Requests: Try network first, save to cache, fallback to cache when offline
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const cacheCopy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, cacheCopy));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(req).then((cachedResponse) => {
            if (cachedResponse) {
              return cachedResponse;
            }
            return new Response(
              JSON.stringify({ offline: true, messages: [] }),
              { headers: { "Content-Type": "application/json" } }
            );
          });
        })
    );
    return;
  }

  // Handle Navigation/HTML requests
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((networkResponse) => {
          const cacheCopy = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, cacheCopy));
          return networkResponse;
        })
        .catch(() => {
          return caches.match(req).then((cachedResponse) => {
            return cachedResponse || caches.match("/") || caches.match("/index.html");
          });
        })
    );
    return;
  }

  // Static Assets (JS, CSS, Images, Fonts) - Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then((cachedResponse) => {
      const fetchPromise = fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const cacheCopy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, cacheCopy));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (event.data && event.data.type === "CHECK_SYNC") {
    notifyClientsOfSync();
  }
});

// Background Sync Event (Sync message queue when online)
self.addEventListener("sync", (event) => {
  if (event.tag === "sync-messages" || event.tag === "background-message-sync") {
    console.log("[ServiceWorker] Background sync triggered:", event.tag);
    event.waitUntil(notifyClientsOfSync());
  }
});

// Periodic Background Sync Event (Supported in modern Chrome/Android)
self.addEventListener("periodicsync", (event) => {
  if (event.tag === "background-message-sync") {
    console.log("[ServiceWorker] Periodic background sync triggered");
    event.waitUntil(notifyClientsOfSync());
  }
});

async function notifyClientsOfSync() {
  try {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clients) {
      client.postMessage({
        type: "BACKGROUND_SYNC_COMPLETE",
        timestamp: Date.now(),
      });
    }
  } catch (err) {
    console.warn("[ServiceWorker] notifyClientsOfSync warning:", err);
  }
}

