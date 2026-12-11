// The test page's build: test-page/ to test-page/dist/, plain files any static host serves, with
// test-page/public/ (the old app's leaving, sw.js) copied as it is. Paths from the root, as every
// path without a dot serves the page (vercel.json), however deep. The standards' packages come by
// name through their file: links (package.json), their own dependencies from standard/node_modules.
// The browser test builds with this same file. No module preload polyfill: the page has one script
// and imports nothing later, and the polyfill would fetch, which the CSP's connect-src (vercel.json)
// keeps to the hosts alone.
import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite'

export default defineConfig({
  root: fileURLToPath(new URL('./test-page', import.meta.url)),
  base: '/',
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022', modulePreload: { polyfill: false } },
})
