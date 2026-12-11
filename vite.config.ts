// The site's build: test-page/ to test-page/dist/, plain files any static host serves. Two pages: the
// root, one line and a link, which every path without a dot serves (vercel.json), however deep; and
// the test page at /test. test-page/public/ (the old app's leaving, sw.js) is copied as it is. Paths
// from the root. The standards' packages come by
// name through their file: links (package.json), their own dependencies from standard/node_modules.
// package.json's sideEffects names test-page/ alone, so a module of the inside the pages use nothing
// of, as the checks and host-next's client with its Privacy Pass pieces, is left out of the build.
// The browser test builds with this same file. No module preload polyfill: the page has one script
// and imports nothing later, and the polyfill would fetch, which the CSP's connect-src (vercel.json)
// keeps to the hosts alone.
import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite'

export default defineConfig({
  root: fileURLToPath(new URL('./test-page', import.meta.url)),
  base: '/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    modulePreload: { polyfill: false },
    rolldownOptions: { input: [fileURLToPath(new URL('./test-page/index.html', import.meta.url)), fileURLToPath(new URL('./test-page/test/index.html', import.meta.url))] },
  },
})
