import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [{
    name: 'studio-offline-shell',
    apply: 'build',
    async writeBundle(output) {
      const directory = resolve(output.dir ?? 'dist');
      const files = (await readdir(directory, { recursive: true }))
        .filter(file => /\.(?:html|js|css|json|svg|woff2)$/.test(file) && file !== 'studio-worker.js')
        .sort();
      const hash = createHash('sha256');
      for (const file of files) hash.update(file).update(await readFile(resolve(directory, file)));
      const version = hash.digest('hex').slice(0, 16);
      const worker = `
const prefix = 'sudoku-studio:' + self.registration.scope + ':';
const cacheName = prefix + ${JSON.stringify(version)};
const shell = new URL('index.html', self.registration.scope).href;
const files = ${JSON.stringify(files)}.map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    await Promise.all(old.slice(0, -1).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.open(cacheName)).match(shell, { ignoreVary: true })));
    return;
  }
  if (!new URL(request.url).pathname.match(/\\/(assets|index\\.html)(?:\\/|$)/)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const current = await cache.match(request, { ignoreVary: true });
    if (current) return current;
    const old = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    for (const key of old) {
      const match = await (await caches.open(key)).match(request, { ignoreVary: true });
      if (match) return match;
    }
    return fetch(request);
  })());
});
`;
      await writeFile(resolve(directory, 'studio-worker.js'), worker);
    },
  }],
});
