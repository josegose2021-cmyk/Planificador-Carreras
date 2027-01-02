/*
 * Service Worker del Planificador de Carreras.
 * - Guarda la carcasa de la app para abrirla sin conexión.
 * - Cachea los recursos estáticos con hash (JS, CSS, imágenes, fuentes).
 * - Deja pasar sin tocar las peticiones a Firebase, Gemini y el Worker del Coach.
 */
const SHELL_CACHE = "planificador-shell-v1";
const RUNTIME_CACHE = "planificador-runtime-v1";
const SHELL_PREFIX = "planificador-";
const RUNTIME_CACHE_LIMIT = 80;

const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./favicon.ico",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/maskable-512.png",
];

const scopeUrl = (path) => new URL(path, self.location.href).href;
const INDEX_URL = scopeUrl("./index.html");
const ROOT_URL = scopeUrl("./");

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.allSettled(
        APP_SHELL.map((path) => cache.add(new Request(scopeUrl(path), { cache: "reload" }))),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) => key.startsWith(SHELL_PREFIX) && key !== SHELL_CACHE && key !== RUNTIME_CACHE,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    void self.skipWaiting();
  }
});

function isCacheableAsset(url) {
  if (url.origin === self.location.origin) {
    const scopePath = new URL("./", self.location.href).pathname;
    if (!url.pathname.startsWith(scopePath)) return false;
    if (url.pathname.endsWith("/sw.js")) return false;
    return true;
  }
  return url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
}

async function trimRuntimeCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= RUNTIME_CACHE_LIMIT) return;
  const toDelete = keys.slice(0, keys.length - RUNTIME_CACHE_LIMIT);
  await Promise.all(toDelete.map((request) => cache.delete(request)));
}

async function cacheFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === "opaque")) {
      const copy = response.clone();
      try {
        await cache.put(request, copy);
        await trimRuntimeCache(cache);
      } catch {
        // Si no se puede guardar en caché, devolvemos igualmente la respuesta.
      }
    }
    return response;
  } catch (error) {
    const fallback = await cache.match(request, { ignoreVary: true });
    if (fallback) return fallback;
    throw error;
  }
}

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const copy = response.clone();
      try {
        await cache.put(INDEX_URL, copy);
      } catch {
        // Sin caché actualizada seguimos sirviendo la respuesta de red.
      }
    }
    return response;
  } catch (error) {
    const cached =
      (await cache.match(INDEX_URL)) ||
      (await cache.match(ROOT_URL)) ||
      (await cache.match(scopeUrl("./")));
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (request.headers.has("range")) return;

  const url = new URL(request.url);

  if (request.mode === "navigate" || request.destination === "document") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (!isCacheableAsset(url)) return;
  event.respondWith(cacheFirst(request));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = scopeUrl("./");
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (client.url.startsWith(scopeUrl("./"))) {
          await client.focus();
          return;
        }
      }
      await self.clients.openWindow(targetUrl);
    })(),
  );
});
