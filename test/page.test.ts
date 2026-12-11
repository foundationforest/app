// The site's deploy settings (vercel.json): its CSP lets the pages reach the hosts the test page reads
// and nothing else, no other site's window keeps a handle on them, the build they name is the one npm
// run build makes, /test serves the test page and every other path without a dot the root's one
// line, and sw.js is never kept stale. The browser test serves the pages with these same settings and
// checks the CSP refused nothing.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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

test('the CSP: everything from the page itself, connections to the hosts it reads alone, never framed', () => {
  assert.deepEqual(csp.get('default-src'), ["'self'"])
  assert.deepEqual(csp.get('script-src'), ["'self'"])
  assert.deepEqual(csp.get('style-src'), ["'self'"])
  assert.deepEqual(csp.get('connect-src'), HOSTS.map((h) => new URL(h).origin))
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

test('/test serves the test page, and every other path without a dot the root, so old links land on its one line; sw.js is checked at every load', () => {
  for (const path of ['/test', '/test/']) assert.equal(served(path), '/test/index.html', path)
  for (const path of ['/', '/message', '/id', '/you', '/ai-apps/connect', '/test/more', '/tests']) assert.equal(served(path), '/index.html', path)
  for (const path of ['/sw.js', '/assets/index-0a1b2c3d.js', '/style.css']) assert.equal(served(path), undefined, path)
  assert.equal(header('Cache-Control', '/sw.js'), 'no-cache')
})

test('the root is one line and a link to forest.foundation; the test page asks not to be indexed', () => {
  const root = readFileSync(new URL('../test-page/index.html', import.meta.url), 'utf8')
  assert.match(root, /<p>Forest is being rebuilt for launch\. <a href="https:\/\/forest\.foundation">forest\.foundation<\/a><\/p>/)
  assert.doesNotMatch(root, /<script|<link|style=/)
  const page = readFileSync(new URL('../test-page/test/index.html', import.meta.url), 'utf8')
  assert.match(page, /<meta name="robots" content="noindex" \/>/)
})
