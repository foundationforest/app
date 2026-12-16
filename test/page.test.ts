// The site's deploy settings (vercel.json): one CSP for every path, line breaks in it and all. It
// lets the pages reach their own address, the hosts the test page reads, the verifier its first run
// checks at, the notify service, the index the app proves to and the connectors the connect page
// hands keys to, and nothing else; run WebAssembly,
// which the proofs are and which the verifiers package compiles as it loads; and start their own
// workers, and blob: workers, which snarkjs starts to prove on more than one thread. No other site's
// window keeps a handle on them. The build they name is the one npm run build makes; /test serves
// the test page, /test/connect the connect page, /test/proofs the proofs page, and every other path
// without a dot the app, and the tab icon its own files; the proofs' setup files are kept a year, and
// sw.js is never kept stale. The browser test serves the pages with these same settings and checks
// the CSP refused nothing.

import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'

import { CONNECTORS } from '../test-page/connectors.ts'
import { HOSTS, INDEX, NOTIFY, VERIFIER } from '../test-page/hosts.ts'

type Vercel = {
  installCommand: string
  buildCommand: string
  outputDirectory: string
  rewrites: Array<{ source: string; destination: string }>
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>
}
const vercel: Vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
/** The headers every path gets. */
const EVERY = '/([\\s\\S]*)'
const header = (key: string, source = EVERY) => vercel.headers.find((h) => h.source === source)!.headers.find((h) => h.key === key)?.value
const policy = (source: string) =>
  new Map(
    header('Content-Security-Policy', source)!
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .map(([name, ...values]) => [name!, values]),
  )
const csp = policy(EVERY)

test('the CSP: everything from the page itself, WebAssembly but no eval, its own workers and blob: workers, its own images and blob: images (a listing\'s photos, shown from memory), connections to itself, the hosts it reads, the verifier, the notify service, the index and the connectors it lists alone, never framed', () => {
  assert.deepEqual(csp.get('default-src'), ["'self'"])
  assert.deepEqual(csp.get('script-src'), ["'self'", "'wasm-unsafe-eval'"])
  assert.deepEqual(csp.get('worker-src'), ["'self'", 'blob:'])
  assert.deepEqual(csp.get('style-src'), ["'self'"])
  assert.deepEqual(csp.get('connect-src'), ["'self'", ...[...HOSTS, VERIFIER, NOTIFY, INDEX, ...CONNECTORS].map((h) => new URL(h).origin)])
  assert.doesNotMatch(header('Content-Security-Policy')!, /'unsafe-eval'|'unsafe-inline'|data:/)
  assert.deepEqual(csp.get('img-src'), ["'self'", 'blob:'])
  assert.deepEqual(
    [...csp].filter(([, values]) => values.includes('blob:')).map(([name]) => name),
    ['worker-src', 'img-src'],
    'blob: in worker-src and img-src alone',
  )
  assert.deepEqual(csp.get('frame-ancestors'), ["'none'"])
  assert.deepEqual(csp.get('object-src'), ["'none'"])
  assert.equal(header('Referrer-Policy'), 'no-referrer')
  assert.ok(!vercel.headers.some((h) => h.headers.some((k) => k.key === 'Cross-Origin-Embedder-Policy')), 'no path is isolated')
})

test('a window the page opens, or that opens it, shares no handle with it unless it is the page too', () => {
  assert.equal(header('Cross-Origin-Opener-Policy'), 'same-origin')
})

test('every path the pages are served at gets the one policy, a line break in it or not', () => {
  const policies = (path: string) => vercel.headers.filter((h) => h.headers.some((k) => k.key === 'Content-Security-Policy') && new RegExp(`^${h.source}$`).test(path))
  const breaks = ['\n', '\r', '\u2028', '\u2029']
  const paths = ['/', '/message', '/test', '/test/proofs', '/test/proofs/', '/assets/worker-t5ymagky.js', '/assets/prover-worker-Bq3x9.js', '/setups/reports-C1fElMqK.zkey']
  for (const path of paths.flatMap((p) => [p, ...breaks.flatMap((b) => [`${p}${b}`, `${p}${b}x`, `/${b}${p.slice(1)}`])])) {
    assert.deepEqual(policies(path).map((h) => h.source), [EVERY], JSON.stringify(path))
  }
})

test('the deploy builds what npm run build builds, where it builds it', () => {
  assert.equal(vercel.installCommand, './standard.sh && npm ci')
  assert.equal(vercel.buildCommand, 'npm run build')
  assert.equal(vercel.outputDirectory, 'test-page/dist')
})

/** The page a path serves: the first rewrite whose source it matches, as Vercel takes them. */
const served = (path: string) => vercel.rewrites.find((r) => new RegExp(`^${r.source}$`).test(path))?.destination

test('/test serves the test page, /test/connect the connect page, /test/proofs the proofs page, and every other path without a dot the root, so old links land in the app; sw.js is checked at every load', () => {
  for (const path of ['/test', '/test/']) assert.equal(served(path), '/test/index.html', path)
  for (const path of ['/test/proofs', '/test/proofs/']) assert.equal(served(path), '/test/proofs/index.html', path)
  for (const path of ['/test/connect', '/test/connect/']) assert.equal(served(path), '/test/connect/index.html', path)
  for (const path of ['/', '/message', '/id', '/you', '/ai-apps/connect', '/test/more', '/test/proofs/more', '/test/connect/more', '/tests']) assert.equal(served(path), '/index.html', path)
  for (const path of ['/sw.js', '/assets/index-0a1b2c3d.js', '/style.css', '/setups/reports-C1fElMqK.zkey']) assert.equal(served(path), undefined, path)
  assert.equal(header('Cache-Control', '/sw.js'), 'no-cache')
})

test('the tab icon is the landing page\'s: icon.svg and icon-180.png served as files, from the page itself as the CSP allows, and every page links both', () => {
  for (const file of ['icon.svg', 'icon-180.png']) {
    assert.ok(statSync(new URL(`../test-page/public/${file}`, import.meta.url)).size > 0, file)
    assert.equal(served(`/${file}`), undefined, `${file} is a file, not the app`)
  }
  assert.ok(csp.get('img-src')!.includes("'self'"))
  for (const page of ['index.html', 'test/index.html', 'test/connect/index.html', 'test/proofs/index.html']) {
    const html = readFileSync(new URL(`../test-page/${page}`, import.meta.url), 'utf8')
    assert.match(html, /<link rel="icon" href="\/icon\.svg" type="image\/svg\+xml" \/>/, page)
    assert.match(html, /<link rel="apple-touch-icon" href="\/icon-180\.png" \/>/, page)
  }
})

/** The proofs' setup files, the standards' own (./standard.sh), each proof's two. */
const SETUP_FILES = ['verifiers/proof/verification/setup/verification', 'verifiers/proof/facts/setup/facts', 'indexes/proof/reports/setup/reports', 'indexes/proof/trust/setup/trust'].flatMap((p) => [`${p}.wasm`, `${p}.zkey`])

test('the setup files are kept a year, safe since each is named by its contents (vite.config.ts); the proofs page says how much its first run downloads', () => {
  assert.equal(header('Cache-Control', '/setups/(.*)'), 'public, max-age=31536000, immutable')
  const bytes = SETUP_FILES.reduce((sum, file) => sum + statSync(new URL(`../standard/${file}`, import.meta.url)).size, 0)
  const page = readFileSync(new URL('../test-page/test/proofs/index.html', import.meta.url), 'utf8')
  assert.match(page, new RegExp(`downloads about ${Math.round(bytes / 1e6)} MB of setup files`))
})

test('the root is the app: one root to draw in, its one script, and no inline style; the test page links the proofs page, and the three test pages ask not to be indexed', () => {
  const root = readFileSync(new URL('../test-page/index.html', import.meta.url), 'utf8')
  assert.match(root, /<div id="root"><\/div>/)
  assert.match(root, /<script type="module" src="\/root\.ts"><\/script>/)
  assert.doesNotMatch(root, /style=|<style/)
  const page = readFileSync(new URL('../test-page/test/index.html', import.meta.url), 'utf8')
  assert.match(page, /<meta name="robots" content="noindex" \/>/)
  assert.match(page, /<a href="\/test\/proofs">/)
  for (const other of ['proofs', 'connect']) {
    const html = readFileSync(new URL(`../test-page/test/${other}/index.html`, import.meta.url), 'utf8')
    assert.match(html, /<meta name="robots" content="noindex" \/>/, other)
  }
})
