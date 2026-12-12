// The site's build: test-page/ to test-page/dist/, plain files any static host serves. Four pages:
// the root, one line and a link, which every path without a dot serves (vercel.json), however deep;
// the test page at /test; the connect page at /test/connect; and the proofs page at /test/proofs,
// whose worker is built as a module, the kind the page starts. That worker alone is put under
// test/proofs/, so it is served with that path's own headers, the only ones that let it start
// snarkjs's blob: workers; any other worker is built with the rest, under assets/ and the headers
// every other path has. test-page/public/ (the old app's leaving, sw.js) is copied as it is. Paths
// from the root. The standards' packages come by name through their file: links (package.json),
// their own dependencies from standard/node_modules. The proofs' setup files, the standards' own
// from standard/ (test-page/proofs/setups.ts), go to setups/, each named by its contents, so
// vercel.json can keep them a year. The browser test builds with this same file. No module preload
// polyfill: the pages need none, and it would only add a fetch.
import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite'

/** The proofs page's worker, the one worker built under test/proofs/. */
const PROOFS_WORKER = fileURLToPath(new URL('./test-page/proofs/worker.ts', import.meta.url))
/** Where a worker is built: the proofs page's under test/proofs/, any other under assets/. */
export const workerFile = (chunk: { facadeModuleId: string | null }) => (chunk.facadeModuleId === PROOFS_WORKER ? 'test/proofs/[name]-[hash].js' : 'assets/[name]-[hash].js')

export default defineConfig({
  root: fileURLToPath(new URL('./test-page', import.meta.url)),
  base: '/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    modulePreload: { polyfill: false },
    rolldownOptions: {
      input: ['./test-page/index.html', './test-page/test/index.html', './test-page/test/proofs/index.html', './test-page/test/connect/index.html'].map((page) => fileURLToPath(new URL(page, import.meta.url))),
      output: { assetFileNames: (asset) => (/\.(wasm|zkey)$/.test(asset.names[0] ?? '') ? 'setups/[name]-[hash][extname]' : 'assets/[name]-[hash][extname]') },
    },
  },
  worker: { format: 'es', rolldownOptions: { output: { entryFileNames: workerFile } } },
})
