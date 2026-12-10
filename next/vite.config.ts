// The test page's build: test-page/ to test-page/dist/, plain files any static host serves. Relative
// paths, so it works at any address. The standards' packages come by name through their file: links
// (package.json), their own dependencies from standard/node_modules.
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'test-page',
  base: './',
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
})
