// The site's deploy settings (vercel.json): its CSP lets the pages reach their own address, the hosts
// the test page reads, the verifier its first run checks at and the connectors the connect page
// hands keys to, and nothing else, run WebAssembly, which the proofs are and which the verifiers
// package compiles as it loads, and start only their own workers; no other site's window keeps a
// handle on them. /test/proofs, and every path under it, alone has a policy of its own: the same but
// for snarkjs's blob: workers and no verifier or connector, which it never asks; every path, line
// breaks in it and all, gets one of the two. The build they name is the one npm run build makes, and
// only the proofs page's worker is built under /test/proofs; /test serves the test page,
// /test/connect the connect page, /test/proofs the proofs page, and every other path without a dot
// the root's one line; the proofs' setup files are kept a year, and sw.js is never kept stale. The
// browser test serves the pages with these same settings and checks the CSP refused nothing.

import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { CONNECTORS } from '../test-page/connectors.ts'
import { HOSTS, VERIFIER } from '../test-page/hosts.ts'
import { workerFile } from '../vite.config.ts'

type Vercel = {
  installCommand: string
  buildCommand: string
  outputDirectory: string
  rewrites: Array<{ source: string; destination: string }>
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>
}
const vercel: Vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
/** The headers every path gets but /test/proofs and the paths under it, which get PROOFS'. */
const EVERY = '/((?!test/proofs(?:/|$))[\\s\\S]*)'
const PROOFS = '/test/proofs((?:/[\\s\\S]*)?)'
const header = (key: string, source = EVERY) => vercel.headers.find((h) => h.source === source)!.headers.find((h) => h.key === key)?.value
const policy = (source: string) =>
  new Map(
    header('Content-Security-Policy', source)!
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .map(([name, ...values]) => [name!, values]),
  )
const csp = policy(EVERY)

test('the CSP: everything from the page itself, WebAssembly but no eval, its own workers alone, connections to itself, the hosts it reads, the verifier and the connectors it lists alone, never framed', () => {
  assert.deepEqual(csp.get('default-src'), ["'self'"])
  assert.deepEqual(csp.get('script-src'), ["'self'", "'wasm-unsafe-eval'"])
  assert.deepEqual(csp.get('worker-src'), ["'self'"])
  assert.deepEqual(csp.get('style-src'), ["'self'"])
  assert.deepEqual(csp.get('connect-src'), ["'self'", ...[...HOSTS, VERIFIER, ...CONNECTORS].map((h) => new URL(h).origin)])
  assert.doesNotMatch(header('Content-Security-Policy')!, /'unsafe-eval'|'unsafe-inline'|blob:|data:/)
  assert.deepEqual(csp.get('frame-ancestors'), ["'none'"])
  assert.deepEqual(csp.get('object-src'), ["'none'"])
  assert.equal(header('Referrer-Policy'), 'no-referrer')
})

test('a window the page opens, or that opens it, shares no handle with it unless it is the page too', () => {
  assert.equal(header('Cross-Origin-Opener-Policy'), 'same-origin')
})

/** The rules whose source a path matches, as Vercel takes them (path-to-regexp; for these sources a RegExp reads the same). */
const rulesFor = (path: string) => vercel.headers.filter((h) => new RegExp(`^${h.source}$`).test(path)).map((h) => h.source)

test('/test/proofs alone may start blob: workers: its policy is everyone’s with blob: in worker-src and no verifier or connector, and no path is isolated', () => {
  for (const path of ['/test/proofs', '/test/proofs/', '/test/proofs/worker-B5Nyu_7o.js']) assert.deepEqual(rulesFor(path), [PROOFS], path)
  for (const path of ['/', '/test', '/test/', '/test/connect', '/test/proofsx', '/test/more/test/proofs', '/assets/index-D6vXeAss.js', '/style.css']) assert.deepEqual(rulesFor(path), [EVERY], path)
  assert.deepEqual(rulesFor('/setups/reports-C1fElMqK.zkey'), [EVERY, '/setups/(.*)'])
  const proofs = policy(PROOFS)
  assert.deepEqual(proofs.get('worker-src'), ["'self'", 'blob:'])
  assert.deepEqual(proofs.get('connect-src'), ["'self'", ...HOSTS.map((h) => new URL(h).origin)])
  const others = (p: Map<string, string[]>) => new Map([...p].filter(([name]) => name !== 'worker-src' && name !== 'connect-src'))
  assert.deepEqual(others(proofs), others(csp))
  assert.doesNotMatch(header('Content-Security-Policy', PROOFS)!, /'unsafe-eval'|'unsafe-inline'|data:/)
  assert.ok(!vercel.headers.some((h) => h.headers.some((k) => k.key === 'Cross-Origin-Embedder-Policy')))
  for (const key of ['Cross-Origin-Opener-Policy', 'Referrer-Policy', 'X-Content-Type-Options']) assert.equal(header(key, PROOFS), header(key), key)
})

test('every path the pages are served at gets one policy alone, a line break in it or not', () => {
  const policies = (path: string) => vercel.headers.filter((h) => h.headers.some((k) => k.key === 'Content-Security-Policy') && new RegExp(`^${h.source}$`).test(path))
  const breaks = ['\n', '\r', '\u2028', '\u2029']
  const paths = ['/', '/message', '/test', '/test/proofs', '/test/proofs/', '/test/proofs/worker-t5ymagky.js', '/test/proofsx', '/setups/reports-C1fElMqK.zkey']
  for (const path of paths.flatMap((p) => [p, ...breaks.flatMap((b) => [`${p}${b}`, `${p}${b}x`, `/${b}${p.slice(1)}`])])) {
    assert.equal(policies(path).length, 1, JSON.stringify(path))
  }
})

test('only the proofs page’s worker is built under test/proofs/, with its headers; any other worker with the rest', () => {
  assert.equal(workerFile({ facadeModuleId: fileURLToPath(new URL('../test-page/proofs/worker.ts', import.meta.url)) }), 'test/proofs/[name]-[hash].js')
  assert.equal(workerFile({ facadeModuleId: fileURLToPath(new URL('../test-page/other/worker.ts', import.meta.url)) }), 'assets/[name]-[hash].js')
  assert.equal(workerFile({ facadeModuleId: null }), 'assets/[name]-[hash].js')
})

test('the deploy builds what npm run build builds, where it builds it', () => {
  assert.equal(vercel.installCommand, './standard.sh && ./shapes.sh && npm ci')
  assert.equal(vercel.buildCommand, 'npm run build')
  assert.equal(vercel.outputDirectory, 'test-page/dist')
})

/** The page a path serves: the first rewrite whose source it matches, as Vercel takes them. */
const served = (path: string) => vercel.rewrites.find((r) => new RegExp(`^${r.source}$`).test(path))?.destination

test('/test serves the test page, /test/connect the connect page, /test/proofs the proofs page, and every other path without a dot the root, so old links land on its one line; sw.js is checked at every load', () => {
  for (const path of ['/test', '/test/']) assert.equal(served(path), '/test/index.html', path)
  for (const path of ['/test/proofs', '/test/proofs/']) assert.equal(served(path), '/test/proofs/index.html', path)
  for (const path of ['/test/connect', '/test/connect/']) assert.equal(served(path), '/test/connect/index.html', path)
  for (const path of ['/', '/message', '/id', '/you', '/ai-apps/connect', '/test/more', '/test/proofs/more', '/test/connect/more', '/tests']) assert.equal(served(path), '/index.html', path)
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

test('the root is one line and a link to forest.foundation; the test page links the proofs page, and the three test pages ask not to be indexed', () => {
  const root = readFileSync(new URL('../test-page/index.html', import.meta.url), 'utf8')
  assert.match(root, /<p>Forest is being rebuilt for launch\. <a href="https:\/\/forest\.foundation">forest\.foundation<\/a><\/p>/)
  assert.doesNotMatch(root, /<script|<link|style=/)
  const page = readFileSync(new URL('../test-page/test/index.html', import.meta.url), 'utf8')
  assert.match(page, /<meta name="robots" content="noindex" \/>/)
  assert.match(page, /<a href="\/test\/proofs">/)
  for (const other of ['proofs', 'connect']) {
    const html = readFileSync(new URL(`../test-page/test/${other}/index.html`, import.meta.url), 'utf8')
    assert.match(html, /<meta name="robots" content="noindex" \/>/, other)
  }
})
