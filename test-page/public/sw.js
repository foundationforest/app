// The old app's leaving. The app that ran here before the rebuild left a service worker on every
// device that opened it (vite-plugin-pwa, at /sw.js, with caches of its own). Whenever such a device
// opens a page here, the browser checks that worker's script, finds this one in its place and runs
// it: it takes over at once, deletes every cache, unregisters itself and reloads the pages it held,
// which then load from the network with no worker. The page itself registers nothing. Served with
// Cache-Control: no-cache (vercel.json). Plain JavaScript, copied as it is into the build.

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim()
      await Promise.all((await caches.keys()).map((name) => caches.delete(name)))
      await self.registration.unregister()
      for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url).catch(() => {})
    })(),
  )
})
