// The inside and the test page in headless Chromium, through Playwright, with Chrome's virtual
// passkey authenticator, which gives a PRF secret. The page is built with its own vite.config.ts,
// the harness beside it, and both are served from loopback with the page's deploy headers
// (vercel.json, its CSP among them); app.forest.foundation is mapped there and taken as a secure
// origin, so passkeys are made for it.
//
//   npm run test:browser
//
// 1. The key functions: a profile's keys and words made in Chromium are, byte for byte, those Node
//    makes for the same seeds; a profile entry and a locked entry made on one side check and open on
//    the other.
// 2. The test page at app.forest.foundation, on a device with no passkey: finding finds none and
//    makes nothing; Make makes one, named Forest; the first word; the keys for a label, each step
//    timed; a profile entry and a locked entry built and checked in the page; GET / of the host,
//    answered here by a stand-in, as no request leaves this machine.
// 3. Opened again: finding asks for the passkey this device knows, and finds it; Make is refused by
//    the manager that keeps it.
// 4. The empty label, the Profiles folder: no profile id, no spare.
// 5. At localhost: its own relying party, so that passkey is not found; one made there is named
//    Forest test and gives another seed.
// 6. Another browser with an empty passkey manager: none found, nothing made.
// 7. The hold, on the page's own clock: the first word asks nothing while the seed is held, and
//    asks the passkey again once 15 minutes pass.
// Throughout, the pages send no request but GETs, nothing leaves this machine, and the CSP refuses
// nothing.

import assert from 'node:assert/strict'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { type Browser, type BrowserContext, type CDPSession, type Page, chromium } from 'playwright'
import { build } from 'vite'

import { HOLD_MS } from '../../inside/hold.ts'
import { HOSTS } from '../../test-page/hosts.ts'
import type { Shared } from './harness.ts'
import { entriesChecked, entriesMade, summary } from './shared.ts'

const here = fileURLToPath(new URL('.', import.meta.url))
const next = join(here, '..', '..')
const out = join(here, 'out')

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }

/** The test page's deploy headers, from vercel.json, as Vercel sends them with every file. */
const DEPLOY: Record<string, string> = Object.fromEntries(
  (JSON.parse(readFileSync(join(next, 'vercel.json'), 'utf8')) as { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> }).headers
    .find((h) => h.source === '/(.*)')!
    .headers.map((h) => [h.key, h.value]),
)

/** The built pages, under /page/ (with the deploy headers) and /harness/, as a static host serves files. */
function serve(): Promise<Server> {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
    let file = join(out, path)
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    if (!file.startsWith(out) || !existsSync(file)) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', ...(path.startsWith('/page/') && DEPLOY) })
    createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

/** A browser context with a virtual passkey authenticator on its page, empty. */
type Device = { context: BrowserContext; page: Page; cdp: CDPSession; authenticator: string; made: number; asked: number }

let server: Server
let browser: Browser
let port: number
let device: Device
const at = (host: string, path: string) => `http://${host}:${port}${path}`
/** Every request the pages sent, as its method and URL. */
const sent: string[] = []
/** Every request the CSP refused. */
const refused: string[] = []
const HOST = HOSTS[0]!
const ABOUT = 'A Forest host: a stand-in for GET / in the browser test.'

async function newDevice(): Promise<Device> {
  const context = await browser.newContext()
  await context.exposeBinding('refusedByCsp', (_source, what: string) => void refused.push(what))
  await context.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) => void (globalThis as unknown as { refusedByCsp: (w: string) => void }).refusedByCsp(`${e.violatedDirective} ${e.blockedURI}`)),
  )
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
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('WebAuthn.enable', { enableUI: false })
  const { authenticatorId: authenticator } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true },
  })
  const d: Device = { context, page, cdp, authenticator, made: 0, asked: 0 }
  cdp.on('WebAuthn.credentialAdded', () => void d.made++)
  cdp.on('WebAuthn.credentialAsserted', () => void d.asked++)
  return d
}

before(async () => {
  await build({ configFile: join(next, 'vite.config.ts'), logLevel: 'warn', build: { outDir: join(out, 'page'), emptyOutDir: true } })
  await build({ configFile: false, root: here, base: './', logLevel: 'warn', build: { outDir: join(out, 'harness'), emptyOutDir: true, target: 'es2022', rollupOptions: { input: join(here, 'harness.html') } } })
  server = await serve()
  port = (server.address() as AddressInfo).port
  browser = await chromium.launch({ channel: 'chromium', args: ['--host-resolver-rules=MAP app.forest.foundation 127.0.0.1', `--unsafely-treat-insecure-origin-as-secure=http://app.forest.foundation:${port}`] })
  device = await newDevice()
})

after(async () => {
  await browser?.close()
  server?.closeAllConnections()
  await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)))
})

/** The passkeys a device's virtual authenticator holds: the relying party each was made for, and its name. */
const passkeys = async (d: Device = device) =>
  (await d.cdp.send('WebAuthn.getCredentials', { authenticatorId: d.authenticator })).credentials.map((c) => ({ rpId: c.rpId, name: c.userName, shown: c.userDisplayName }))

/** A button pressed on the test page, and the lines it shows once done; an error or a failed check fails the test unless `failing`. */
async function press(button: string, output: string, { failing = false, page = device.page }: { failing?: boolean; page?: Page } = {}): Promise<string[]> {
  await page.evaluate((id) => void (document.getElementById(id)!.textContent = ''), output)
  await page.click(`#${button}`)
  await page.waitForFunction((id) => {
    const text = document.getElementById(id)!.textContent
    return text !== '' && text !== '…'
  }, output)
  const lines = (await page.textContent(`#${output}`))!.split('\n')
  if (!failing) assert.ok(!lines.some((l) => l.startsWith('ERROR') || l.endsWith('FAILED')), lines.join('\n'))
  return lines
}

const lineOf = (lines: string[], start: string) => lines.find((l) => l.startsWith(start))?.slice(start.length)

/** The test page at `host`, opened afresh: what it says of the browser. */
async function open(host: string, page: Page = device.page): Promise<string[]> {
  await page.goto(at(host, '/page/'))
  await page.waitForFunction(() => document.getElementById('about')!.textContent !== '')
  return (await page.textContent('#about'))!.split('\n')
}

test('the key functions in Chromium make what Node makes, and entries made on one side check on the other', async () => {
  const { page } = device
  await page.goto(at('localhost', '/harness/harness.html'))
  await page.waitForFunction(() => document.title === 'ready')
  const inPage = <K extends keyof Shared>(name: K, ...args: Parameters<Shared[K]>) =>
    page.evaluate(([name, args]) => (globalThis as unknown as { shared: Record<string, (...a: unknown[]) => unknown> }).shared[name]!(...args), [name, args] as const) as ReturnType<Shared[K]>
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
  assert.equal(pinned.spare?.id, '281a7b91d41739a51d6ee560bfa49efe')
  assert.deepEqual(pinned.whose, { '781cd8d8b7fd50ebe5e7bb7db807e6ac': { family: 'app', count: 1 }, '281a7b91d41739a51d6ee560bfa49efe': { family: 'handed', count: 1 } })
})

/** What the first passkey gave, to compare with later visits. */
let first: { word: string; folder: string }

test('the test page at app.forest.foundation, on a device with none: nothing found, nothing made; Make makes one, named Forest', async () => {
  const about = await open('app.forest.foundation')
  for (const line of ['relying party: app.forest.foundation', 'a new passkey is named: Forest', 'looks quietly: true', 'passkeys work here: true', 'passkeys this device knows: 0']) assert.ok(about.includes(line), `${line}\n${about.join('\n')}`)

  const found = await press('find', 'passkey')
  assert.ok(found.includes('knows no passkey: looks quietly'), found.join('\n'))
  assert.ok(lineOf(found, 'none here'), found.join('\n'))
  assert.equal(device.made, 0, 'finding made nothing')

  const made = await press('make', 'passkey')
  assert.ok(made.includes('made a new passkey, named Forest'), made.join('\n'))
  assert.ok(made.includes('its secret is 32 bytes: ok'))
  assert.deepEqual(await passkeys(), [{ rpId: 'app.forest.foundation', name: 'Forest', shown: 'Forest' }])

  const asked = device.asked
  const word = lineOf(await press('word', 'first-word'), 'first word: ')!
  assert.match(word, /^[a-z]+$/)
  assert.equal(device.asked, asked, 'the seed was held: nothing asked')

  const keys = await press('keys', 'keys-out')
  for (const step of ['profile id', 'main key', 'folder id', "the app's key", 'the spare key', 'knock key 1', 'folder key 1']) {
    assert.match(lineOf(keys, `${step} took `) ?? '', /^[\d.]+ ms$/, `${step} is timed`)
  }
  assert.equal(lineOf(keys, 'label: '), 'test/next')
  const folder = lineOf(keys, 'folder id: ')!
  assert.match(lineOf(keys, "the app's key id: ")!, /^[0-9a-f]{32}$/)
  assert.match(lineOf(keys, "the spare's key id: ")!, /^[0-9a-f]{32}$/)
  assert.notEqual(lineOf(keys, "the app's key id: "), lineOf(keys, "the spare's key id: "))

  const entries = await press('entries', 'entries-out')
  for (const ok of ['its signature checks: ok', 'the note holds folder key 1: ok', 'both entries count: ok', 'it opens to what was locked: ok']) assert.ok(entries.includes(ok), `${ok}\n${entries.join('\n')}`)
  assert.match(lineOf(entries, 'profile entry: ')!, /, 2 keys listed$/)
  assert.match(lineOf(entries, 'sign the profile entry (main key) took ')!, /ms$/)

  const host = await press('host', 'host-out')
  assert.ok(host.includes(`200: ${ABOUT}`), host.join('\n'))
  first = { word, folder }
})

test('opened again, the page asks for the passkey it knows and finds it; Make is refused, and nothing is made', async () => {
  const about = await open('app.forest.foundation')
  assert.ok(about.includes('passkeys this device knows: 1'), about.join('\n'))
  const made = device.made
  const found = await press('find', 'passkey')
  assert.ok(found.includes('asks for the 1 passkey this device knows'), found.join('\n'))
  assert.ok(found.includes('found a passkey'), found.join('\n'))
  assert.equal(lineOf(await press('word', 'first-word'), 'first word: '), first.word)
  assert.equal(lineOf(await press('keys', 'keys-out'), 'folder id: '), first.folder)

  const again = await press('make', 'passkey', { failing: true })
  assert.ok(again.some((l) => l.startsWith('ERROR SameManager')), again.join('\n'))
  assert.equal(device.made, made)
  assert.equal((await passkeys()).length, 1)
})

test('the empty label is the Profiles folder: no profile id, no spare, no knock key', async () => {
  await device.page.fill('#label', '')
  const keys = await press('keys', 'keys-out')
  assert.equal(lineOf(keys, 'profile id: '), 'none, for the empty label')
  assert.equal(lineOf(keys, "the spare's key id: "), 'none, for the empty label')
  assert.equal(lineOf(keys, 'profile id took '), undefined, 'no profile id asked for')
  assert.equal(lineOf(keys, 'knock key 1 took '), undefined)
  const entries = await press('entries', 'entries-out')
  assert.match(lineOf(entries, 'profile entry: ')!, /, 1 key listed$/)
  assert.ok(entries.includes('it opens to what was locked: ok'), entries.join('\n'))
})

test('anywhere else the page has passkeys of its own: that one is not found, and a new one is named Forest test and gives another seed', async () => {
  const about = await open('localhost')
  assert.ok(about.includes('relying party: localhost'))
  assert.ok(about.includes('a new passkey is named: Forest test'))
  assert.ok(about.includes('passkeys this device knows: 0'), 'what a device knows is kept per host')
  const made = device.made
  assert.ok(lineOf(await press('find', 'passkey'), 'none here'))
  assert.equal(device.made, made, 'finding made nothing')
  const there = await press('make', 'passkey')
  assert.ok(there.includes('made a new passkey, named Forest test'), there.join('\n'))
  assert.deepEqual((await passkeys()).find((p) => p.rpId === 'localhost'), { rpId: 'localhost', name: 'Forest test', shown: 'Forest test' })
  assert.notEqual(lineOf(await press('keys', 'keys-out'), 'folder id: '), first.folder)
})

test('another browser, its passkey manager empty, as a private window is: none found, nothing made', async () => {
  const other = await newDevice()
  try {
    await open('app.forest.foundation', other.page)
    const found = await press('find', 'passkey', { page: other.page })
    assert.ok(lineOf(found, 'none here'), found.join('\n'))
    assert.equal(other.made, 0)
    assert.deepEqual(await passkeys(other), [])
  } finally {
    await other.context.close()
  }
})

test('the seed is held 15 minutes, then the passkey is asked again', async () => {
  const { page } = device
  await page.clock.install()
  await open('app.forest.foundation')
  await press('find', 'passkey')
  const asked = device.asked
  assert.equal(lineOf(await press('word', 'first-word'), 'first word: '), first.word)
  await page.clock.runFor(HOLD_MS - 60_000)
  await press('word', 'first-word')
  assert.equal(device.asked, asked, 'held: nothing asked')
  await page.clock.runFor(HOLD_MS + 1000)
  assert.equal(lineOf(await press('word', 'first-word'), 'first word: '), first.word)
  assert.equal(device.asked, asked + 1, 'dropped: the passkey asked again')
})

test('nothing was written or refused: every request a GET, none leaving this machine but the stand-in host’s, none refused by the CSP', () => {
  assert.ok(sent.length > 0)
  for (const request of sent) {
    assert.match(request, /^GET /, request)
    const url = new URL(request.slice(4))
    assert.ok(url.port === String(port) || url.origin === HOST, request)
  }
  assert.deepEqual(refused, [])
})
