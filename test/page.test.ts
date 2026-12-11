// The test page's deploy settings (vercel.json): its CSP lets the page reach the hosts it reads and
// nothing else, no other site's window keeps a handle on it, the build they name is the one npm run build makes, every path without a dot serves
// the page, and sw.js is never kept stale. The browser test serves the page with these same settings
// and checks the CSP refused nothing.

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

test('every path without a dot serves the page, so old links land on it; sw.js is checked at every load', () => {
  assert.deepEqual(vercel.rewrites, [{ source: '/([^.]*)', destination: '/index.html' }])
  const rewritten = new RegExp(`^${vercel.rewrites[0]!.source}$`)
  for (const path of ['/', '/message', '/id', '/you', '/ai-apps/connect']) assert.ok(rewritten.test(path), path)
  for (const path of ['/sw.js', '/assets/index-0a1b2c3d.js', '/style.css']) assert.ok(!rewritten.test(path), path)
  assert.equal(header('Cache-Control', '/sw.js'), 'no-cache')
})
