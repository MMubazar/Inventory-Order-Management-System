/* eslint-disable no-restricted-globals */
/**
 * Service worker for the warehouse PWA.
 *
 * Deliberately conservative about what it caches:
 *
 *  - The app shell is cached so the handheld opens instantly and keeps working
 *    through a dead spot between racks.
 *  - GET API responses are **never** served from cache. Stale stock figures are
 *    worse than no figures — a picker acting on a cached "12 available" that is
 *    really 0 causes exactly the problem this system exists to prevent.
 *  - Mutating requests made offline are queued in IndexedDB and replayed when
 *    the connection returns, so a count taken in a basement is not lost.
 */

const VERSION = 'v1';
const SHELL_CACHE = `stockline-shell-${VERSION}`;

const SHELL_ASSETS = [
  '/m',
  '/m/scan',
  '/m/offline',
  '/manifest.webmanifest',
  '/icons/icon-192.svg',
  '/icons/icon-512.svg',
];

const DB_NAME = 'stockline-queue';
const STORE = 'requests';

/* ------------------------------- IndexedDB -------------------------------- */

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function queueRequest(entry) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).add(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function readQueue() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result ?? []);
    request.onerror = () => reject(request.error);
  });
}

async function removeFromQueue(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ------------------------------- Lifecycle -------------------------------- */

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // Individual failures must not abort the whole install.
      await Promise.allSettled(SHELL_ASSETS.map((asset) => cache.add(new Request(asset, { cache: 'reload' }))));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== SHELL_CACHE).map((name) => caches.delete(name)));
      await self.clients.claim();
      await flushQueue();
    })()
  );
});

/* --------------------------------- Fetch ---------------------------------- */

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  const isApi = url.pathname.startsWith('/api/');

  // Mutating API calls: try the network, queue on failure.
  if (isApi && request.method !== 'GET') {
    event.respondWith(handleMutation(request));
    return;
  }

  // API reads always go to the network. No cache fallback, on purpose.
  if (isApi) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(
            JSON.stringify({
              success: false,
              error: {
                code: 'OFFLINE',
                message: 'No connection. Stock figures are not available offline.',
              },
            }),
            { status: 503, headers: { 'Content-Type': 'application/json' } }
          )
      )
    );
    return;
  }

  // Navigations: network first so a deploy is picked up, shell as fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          return (
            (await cache.match(request)) ??
            (await cache.match('/m')) ??
            (await cache.match('/m/offline')) ??
            new Response('Offline', { status: 503 })
          );
        }
      })()
    );
    return;
  }

  // Static assets: cache first, refresh in the background.
  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      const cached = await cache.match(request);
      if (cached) {
        void fetch(request)
          .then((response) => response.ok && cache.put(request, response.clone()))
          .catch(() => undefined);
        return cached;
      }
      try {
        const response = await fetch(request);
        if (response.ok && request.method === 'GET') void cache.put(request, response.clone());
        return response;
      } catch {
        return new Response('', { status: 504 });
      }
    })()
  );
});

async function handleMutation(request) {
  const clone = request.clone();
  try {
    return await fetch(request);
  } catch {
    // Only queue operations that are safe to replay later. Anything financial or
    // order-state-changing is excluded: replaying it minutes later, against a
    // world that has moved on, could take a payment twice or ship the wrong thing.
    const url = new URL(request.url);
    const queueable = [
      '/inventory/count',
      '/inventory/adjust',
      '/pick-lists/',
      '/bins/assign',
    ].some((path) => url.pathname.includes(path));

    if (!queueable) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { code: 'OFFLINE', message: 'This action needs a connection. Try again once you are back online.' },
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    }

    let body = null;
    try {
      body = await clone.text();
    } catch {
      /* no body */
    }

    await queueRequest({
      url: request.url,
      method: request.method,
      headers: [...request.headers.entries()],
      body,
      queuedAt: new Date().toISOString(),
    });

    await broadcast({ type: 'queued', url: url.pathname });

    return new Response(
      JSON.stringify({
        success: true,
        data: { queued: true },
        meta: { offline: true, note: 'Saved on this device and will sync when you are back online.' },
      }),
      { status: 202, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

/* ---------------------------------- Sync ---------------------------------- */

async function flushQueue() {
  const entries = await readQueue();
  if (!entries.length) return { synced: 0, failed: 0 };

  let synced = 0;
  let failed = 0;

  for (const entry of entries) {
    try {
      const response = await fetch(entry.url, {
        method: entry.method,
        headers: new Headers(entry.headers),
        body: entry.body ?? undefined,
      });

      // 4xx means the request itself is wrong; retrying forever would never fix
      // it, so drop it and tell the app.
      if (response.ok || (response.status >= 400 && response.status < 500)) {
        await removeFromQueue(entry.id);
        if (response.ok) synced += 1;
        else {
          failed += 1;
          await broadcast({ type: 'sync-rejected', url: entry.url, status: response.status });
        }
      } else {
        failed += 1;
      }
    } catch {
      // Still offline — leave it queued.
      failed += 1;
      break;
    }
  }

  await broadcast({ type: 'sync-complete', synced, failed, remaining: (await readQueue()).length });
  return { synced, failed };
}

async function broadcast(message) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  for (const client of clients) client.postMessage(message);
}

self.addEventListener('sync', (event) => {
  if (event.tag === 'stockline-sync') event.waitUntil(flushQueue());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'flush-queue') event.waitUntil(flushQueue());
  if (event.data?.type === 'queue-size') {
    event.waitUntil(
      readQueue().then((entries) => broadcast({ type: 'queue-size', size: entries.length }))
    );
  }
  if (event.data?.type === 'skip-waiting') void self.skipWaiting();
});
