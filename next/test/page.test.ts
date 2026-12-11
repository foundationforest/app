// The test page's deploy settings (vercel.json): its CSP lets the page reach the hosts it reads and
// nothing else, and the build they name is the one npm run build makes. The browser test serves the
// page with these same headers and checks the CSP refused nothing.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { HOSTS } from '../test-page/hosts.ts'

type Vercel = { installCommand: string; buildCommand: string; outputDirectory: string; headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> }
const vercel: Vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const header = (key: string) => vercel.headers.find((h) => h.source === '/(.*)')!.headers.find((h) => h.key === key)?.value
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

test('the deploy builds what npm run build builds, where it builds it', () => {
  assert.equal(vercel.installCommand, './standard.sh && npm ci')
  assert.equal(vercel.buildCommand, 'npm run build')
  assert.equal(vercel.outputDirectory, 'test-page/dist')
})
