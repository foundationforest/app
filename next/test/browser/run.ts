// The inside and the test page in headless Chromium, through Playwright, with Chrome's virtual
// passkey authenticator, which gives a PRF secret. Both pages are built here with Vite, as the test
// page's own build makes it, and served from loopback, where app.forest.foundation and
// test.app.forest.foundation are mapped and taken as secure origins, so passkeys are made for them.
//
//   npm run test:browser
//
// 1. The key functions: a profile's keys and words made in Chromium are, byte for byte, those Node
//    makes for the same seeds; a profile entry and a locked entry made on one side check and open on
//    the other.
// 2. The test page at app.forest.foundation: no passkey there, so getting in makes one, for
//    app.forest.foundation; the first word; the keys for a label, each step timed; a profile entry
//    and a locked entry built and checked in the page; GET / of the host, answered here by a
//    stand-in, as no request leaves this machine.
// 3. At test.app.forest.foundation, a host under it: the same passkey is found, nothing is made, and
//    the same seed gives the same first word and folder id.
// 4. At localhost, anywhere else: that passkey is not offered; a new one is made, for localhost, and
//    it gives another seed.
// 5. The hold, on the page's own clock: the first word asks nothing while the seed is held, and
//    asks the passkey again once 15 minutes pass.
// Throughout, the pages send no request but GETs: nothing is written anywhere.

import assert from 'node:assert/strict'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { type Browser, type BrowserContext, type CDPSession, type Page, chromium } from 'playwright'
import { build } from 'vite'

import { HOSTS } from '../../inside/config.ts'
import { HOLD_MS } from '../../inside/hold.ts'
import type { Shared } from './harness.ts'
import { entriesChecked, entriesMade, summary } from './shared.ts'

const here = fileURLToPath(new URL('.', import.meta.url))
const next = join(here, '..', '..')
const out = join(here, 'out')

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' }

/** The built pages, under /page/ and /harness/, as any static host serves files. */
function serve(): Promise<Server> {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
    let file = join(out, path)
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    if (!file.startsWith(out) || !existsSync(file)) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

let server: Server
let browser: Browser
let context: BrowserContext
let page: Page
let cdp: CDPSession
let authenticator: string
let port: number
const at = (host: string, path: string) => `http://${host}:${port}${path}`
const counts = { made: 0, asked: 0 }
/** Every request the pages sent, as its method and URL. */
const sent: string[] = []
const HOST = HOSTS[0]!
const ABOUT = 'A Forest host: a stand-in for GET / in the browser test.'

before(async () => {
  await build({ configFile: false, root: join(next, 'test-page'), base: './', logLevel: 'warn', build: { outDir: join(out, 'page'), emptyOutDir: true, target: 'es2022' } })
  await build({ configFile: false, root: here, base: './', logLevel: 'warn', build: { outDir: join(out, 'harness'), emptyOutDir: true, target: 'es2022', rollupOptions: { input: join(here, 'harness.html') } } })
  server = await serve()
  port = (server.address() as AddressInfo).port
  const secure = ['app.forest.foundation', 'test.app.forest.foundation'].map((h) => `http://${h}:${port}`).join(',')
  browser = await chromium.launch({ channel: 'chromium', args: ['--host-resolver-rules=MAP app.forest.foundation 127.0.0.1, MAP test.app.forest.foundation 127.0.0.1', `--unsafely-treat-insecure-origin-as-secure=${secure}`] })
  context = await browser.newContext()
  await context.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    sent.push(`${request.method()} ${url.origin}${url.pathname}`)
    if (url.origin === HOST && url.pathname === '/' && request.method() === 'GET') {
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/plain', 'access-control-allow-origin': '*' }, body: `${ABOUT}\n` })
    }
    if (url.port === String(port)) return route.continue()
    return route.abort()
  })
  page = await context.newPage()
  cdp = await context.newCDPSession(page)
  await cdp.send('WebAuthn.enable', { enableUI: false })
  ;({ authenticatorId: authenticator } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true },
  }))
  cdp.on('WebAuthn.credentialAdded', () => void counts.made++)
  cdp.on('WebAuthn.credentialAsserted', () => void counts.asked++)
})

after(async () => {
  await browser?.close()
  server?.close()
})

/** The passkeys the virtual authenticator holds, by the relying party each was made for. */
const passkeys = async () => (await cdp.send('WebAuthn.getCredentials', { authenticatorId: authenticator })).credentials.map((c) => c.rpId)

/** A button pressed on the test page, and the lines it shows once done. */
async function press(button: string, output: string): Promise<string[]> {
  await page.evaluate((id) => void (document.getElementById(id)!.textContent = ''), output)
  await page.click(`#${button}`)
  await page.waitForFunction((id) => {
    const text = document.getElementById(id)!.textContent
    return text !== '' && text !== '…'
  }, output)
  const lines = (await page.textContent(`#${output}`))!.split('\n')
  assert.ok(!lines.some((l) => l.startsWith('ERROR') || l.endsWith('FAILED')), lines.join('\n'))
  return lines
}

const lineOf = (lines: string[], start: string) => lines.find((l) => l.startsWith(start))?.slice(start.length)

/** The test page at `host`, opened afresh: what it says of the browser. */
async function open(host: string): Promise<string[]> {
  await page.goto(at(host, '/page/'))
  await page.waitForFunction(() => document.getElementById('about')!.textContent !== '')
  return (await page.textContent('#about'))!.split('\n')
}

test('the key functions in Chromium make what Node makes, and entries made on one side check on the other', async () => {
  await page.goto(at('localhost', '/harness/harness.html'))
  await page.waitForFunction(() => document.title === 'ready')
  const inPage = <K extends keyof Shared>(name: K, ...args: Parameters<Shared[K]>) =>
    page.evaluate(([name, args]) => ((globalThis as unknown as { shared: Record<string, (...a: unknown[]) => unknown> }).shared[name]!(...args)), [name, args] as const) as ReturnType<Shared[K]>
  const seeds = ['000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex')]
  for (const seed of seeds) {
    for (const label of ['tutoring/tutor', '', 'Tutoring/Tutor']) {
      const start = Date.now()
      assert.deepEqual(await inPage('summary', seed, label, start), await summary(seed, label, start), `${label || 'the empty label'}`)
    }
    const start = Date.now()
    const want = { signed: true, counting: ['profile', 'test/locked'], opened: true }
    assert.deepEqual(await entriesChecked(seed, 'tutoring/tutor', start, await inPage('entriesMade', seed, 'tutoring/tutor', start)), want, 'made in Chromium, checked in Node')
    assert.deepEqual(await inPage('entriesChecked', seed, 'tutoring/tutor', start, await entriesMade(seed, 'tutoring/tutor', start)), want, 'made in Node, checked in Chromium')
  }
  const pinned = await inPage('summary', seeds[0]!, 'tutoring/tutor', 1765400000000)
  assert.equal(pinned.folder, '8mX1jDhDDehQHZKE1Ar5iBC19f4rJbGYiqadSaZPq34n')
  assert.equal(pinned.app.id, '781cd8d8b7fd50ebe5e7bb7db807e6ac')
  assert.equal(pinned.spare.id, '281a7b91d41739a51d6ee560bfa49efe')
})

/** What the first visit found, to compare with the next. */
let first: { word: string; folder: string }

test('the test page at app.forest.foundation: a passkey made there, the first word, the keys, the entries, the host', async () => {
  const about = await open('app.forest.foundation')
  assert.ok(about.includes('relying party: app.forest.foundation'), about.join('\n'))
  assert.ok(about.includes('looks quietly: true'), 'this Chromium looks quietly')
  assert.ok(about.includes('passkeys work here: true'))

  const gotIn = await press('get-in', 'passkey')
  assert.ok(gotIn.includes('made a new passkey'), gotIn.join('\n'))
  assert.ok(gotIn.includes('its secret is 32 bytes: ok'))
  assert.deepEqual(await passkeys(), ['app.forest.foundation'])

  const asked = counts.asked
  const word = lineOf(await press('word', 'first-word'), 'first word: ')!
  assert.match(word, /^[a-z]+$/)
  assert.equal(counts.asked, asked, 'the seed was held: nothing asked')

  const keys = await press('keys', 'keys-out')
  for (const step of ['profile id', 'main key', 'folder id', "the app's key", 'the spare key', 'knock key 1', 'folder key 1']) {
    assert.match(lineOf(keys, `${step} took `) ?? '', /^[\d.]+ ms$/, `${step} is timed`)
  }
  assert.equal(lineOf(keys, 'label: '), 'test/next')
  const folder = lineOf(keys, 'folder id: ')!
  assert.match(lineOf(keys, "the app's key id: ")!, /^[0-9a-f]{32}$/)
  assert.notEqual(lineOf(keys, "the app's key id: "), lineOf(keys, "the spare's key id: "))

  const entries = await press('entries', 'entries-out')
  for (const ok of ['its signature checks: ok', 'the note holds folder key 1: ok', 'both entries count: ok', 'it opens to what was locked: ok']) assert.ok(entries.includes(ok), `${ok}\n${entries.join('\n')}`)
  assert.match(lineOf(entries, 'sign the profile entry (main key) took ')!, /ms$/)

  const host = await press('host', 'host-out')
  assert.ok(host.includes(`200: ${ABOUT}`), host.join('\n'))
  first = { word, folder }
})

test('at a host under app.forest.foundation the same passkey opens the same seed, and nothing is made', async () => {
  const about = await open('test.app.forest.foundation')
  assert.ok(about.includes('relying party: app.forest.foundation'))
  const made = counts.made
  const gotIn = await press('get-in', 'passkey')
  assert.ok(gotIn.includes('found a passkey'), gotIn.join('\n'))
  assert.equal(counts.made, made)
  assert.equal(lineOf(await press('word', 'first-word'), 'first word: '), first.word)
  assert.equal(lineOf(await press('keys', 'keys-out'), 'folder id: '), first.folder)
})

test('anywhere else the page has passkeys of its own: a new one, for that host, and another seed', async () => {
  const about = await open('localhost')
  assert.ok(about.includes('relying party: localhost'))
  const gotIn = await press('get-in', 'passkey')
  assert.ok(gotIn.includes('made a new passkey'), gotIn.join('\n'))
  assert.deepEqual((await passkeys()).sort(), ['app.forest.foundation', 'localhost'])
  assert.notEqual(lineOf(await press('keys', 'keys-out'), 'folder id: '), first.folder)
})

test('the seed is held 15 minutes, then the passkey is asked again', async () => {
  await page.clock.install()
  await open('test.app.forest.foundation')
  await press('get-in', 'passkey')
  const asked = counts.asked
  assert.equal(lineOf(await press('word', 'first-word'), 'first word: '), first.word)
  await page.clock.runFor(HOLD_MS - 60_000)
  await press('word', 'first-word')
  assert.equal(counts.asked, asked, 'held: nothing asked')
  await page.clock.runFor(HOLD_MS + 1000)
  assert.equal(lineOf(await press('word', 'first-word'), 'first word: '), first.word)
  assert.equal(counts.asked, asked + 1, 'dropped: the passkey asked again')
})

test('nothing was written: every request was a GET, and none left this machine but the stand-in host’s', () => {
  assert.ok(sent.length > 0)
  for (const request of sent) {
    assert.match(request, /^GET /, request)
    const url = new URL(request.slice(4))
    assert.ok(url.port === String(port) || url.origin === HOST, request)
  }
})
