// The site's build: test-page/ to test-page/dist/, plain files any static host serves. Four pages:
// the root, the app's screens (screens/, React), which every path without a dot serves (vercel.json), however deep;
// the test page at /test; the connect page at /test/connect; and the proofs page at /test/proofs.
// Every worker, the proofs page's and the inside's (inside/prover-worker.ts), is built as a module,
// the kind a page starts, under assets/: one policy serves every path (vercel.json), and it lets each
// start snarkjs's blob: workers. test-page/public/ (the old app's leaving, sw.js) is copied as it is.
// Paths from the root. The standards' packages come by name through their file: links
// (package.json), their own dependencies from standard/node_modules. The proofs' setup files, the
// standards' own from standard/ (test-page/setups.ts), go to setups/, each named by its contents, so
// vercel.json can keep them a year. The browser test builds with this same file. No module preload
// polyfill: the pages need none, and it would only add a fetch.
import { fileURLToPath } from 'node:url'

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    // THE WALK ONLY: the screens' inside swapped for stand-ins (screens/walk/inside.ts).
    {
      name: 'walk',
      enforce: 'pre',
      resolveId(source, importer) {
        if (!importer || !source.endsWith('inside/index.ts') || importer.includes('/screens/walk/')) return null
        if (!importer.includes('/screens/')) return null
        return fileURLToPath(new URL('./screens/walk/inside.ts', import.meta.url))
      },
    },
  ],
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
  worker: { format: 'es' },
})
