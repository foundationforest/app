// The site's deploy settings (vercel.json): its CSP lets the pages reach their own address and the
// hosts the test page reads and nothing else, run WebAssembly, which the proofs are, and start only
// their own workers; no other site's window keeps a handle on them; the build they name is the one
// npm run build makes; /test serves the test page, /test/proofs the proofs page, and every other
// path without a dot the root's one line; the proofs' setup files are kept a year, and sw.js is
// never kept stale. The browser test serves the pages with these same settings and checks the CSP
// refused nothing.

import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'

import { HOSTS } from '../test-page/hosts.ts'

type Vercel = {
  installCommand: string
  buildCommand: string
  outputDirectory: string
  rewrites: Array<{ source: string; destination: string }>
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>
}
const vercel: Vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const header = (key: string, source = '/(.*)') => vercel.headers.find((h) => h.source === source)!.headers.find((h) => h.key === key)?.value
const csp = new Map(
  header('Content-Security-Policy')!
    .split(';')
    .map((d) => d.trim().split(/\s+/))
    .map(([name, ...values]) => [name!, values]),
)

test('the CSP: everything from the page itself, WebAssembly but no eval, its own workers alone, connections to itself and the hosts it reads alone, never framed', () => {
  assert.deepEqual(csp.get('default-src'), ["'self'"])
  assert.deepEqual(csp.get('script-src'), ["'self'", "'wasm-unsafe-eval'"])
  assert.deepEqual(csp.get('worker-src'), ["'self'"])
  assert.deepEqual(csp.get('style-src'), ["'self'"])
  assert.deepEqual(csp.get('connect-src'), ["'self'", ...HOSTS.map((h) => new URL(h).origin)])
  assert.doesNotMatch(header('Content-Security-Policy')!, /'unsafe-eval'|'unsafe-inline'|blob:|data:/)
  assert.deepEqual(csp.get('frame-ancestors'), ["'none'"])
  assert.deepEqual(csp.get('object-src'), ["'none'"])
  assert.equal(header('Referrer-Policy'), 'no-referrer')
})

test('a window the page opens, or that opens it, shares no handle with it unless it is the page too', () => {
  assert.equal(header('Cross-Origin-Opener-Policy'), 'same-origin')
})

test('the deploy builds what npm run build builds, where it builds it', () => {
  assert.equal(vercel.installCommand, './standard.sh && npm ci')
  assert.equal(vercel.buildCommand, 'npm run build')
  assert.equal(vercel.outputDirectory, 'test-page/dist')
})

/** The page a path serves: the first rewrite whose source it matches, as Vercel takes them. */
const served = (path: string) => vercel.rewrites.find((r) => new RegExp(`^${r.source}$`).test(path))?.destination

test('/test serves the test page, /test/proofs the proofs page, and every other path without a dot the root, so old links land on its one line; sw.js is checked at every load', () => {
  for (const path of ['/test', '/test/']) assert.equal(served(path), '/test/index.html', path)
  for (const path of ['/test/proofs', '/test/proofs/']) assert.equal(served(path), '/test/proofs/index.html', path)
  for (const path of ['/', '/message', '/id', '/you', '/ai-apps/connect', '/test/more', '/test/proofs/more', '/tests']) assert.equal(served(path), '/index.html', path)
  for (const path of ['/sw.js', '/assets/index-0a1b2c3d.js', '/style.css', '/setups/reports-C1fElMqK.zkey']) assert.equal(served(path), undefined, path)
  assert.equal(header('Cache-Control', '/sw.js'), 'no-cache')
})

/** The proofs' setup files, the standards' own (./standard.sh), each proof's two. */
const SETUP_FILES = ['verifiers/proof/verification/setup/verification', 'verifiers/proof/facts/setup/facts', 'indexes/proof/reports/setup/reports', 'indexes/proof/trust/setup/trust'].flatMap((p) => [`${p}.wasm`, `${p}.zkey`])

test('the setup files are kept a year, safe since each is named by its contents (vite.config.ts); the proofs page says how much its first run downloads', () => {
  assert.equal(header('Cache-Control', '/setups/(.*)'), 'public, max-age=31536000, immutable')
  const bytes = SETUP_FILES.reduce((sum, file) => sum + statSync(new URL(`../standard/${file}`, import.meta.url)).size, 0)
  const page = readFileSync(new URL('../test-page/test/proofs/index.html', import.meta.url), 'utf8')
  assert.match(page, new RegExp(`downloads about ${Math.round(bytes / 1e6)} MB of setup files`))
})

test('the root is one line and a link to forest.foundation; the test page links the proofs page, and both ask not to be indexed', () => {
  const root = readFileSync(new URL('../test-page/index.html', import.meta.url), 'utf8')
  assert.match(root, /<p>Forest is being rebuilt for launch\. <a href="https:\/\/forest\.foundation">forest\.foundation<\/a><\/p>/)
  assert.doesNotMatch(root, /<script|<link|style=/)
  const page = readFileSync(new URL('../test-page/test/index.html', import.meta.url), 'utf8')
  assert.match(page, /<meta name="robots" content="noindex" \/>/)
  assert.match(page, /<a href="\/test\/proofs">/)
  const proofs = readFileSync(new URL('../test-page/test/proofs/index.html', import.meta.url), 'utf8')
  assert.match(proofs, /<meta name="robots" content="noindex" \/>/)
})
