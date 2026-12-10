// Getting in (inside/passkey.ts), against a stand-in for the browser's WebAuthn: the relying party
// rule, the salt, and each way getIn goes. The browser test runs the same against Chromium's own
// virtual passkey (test/browser/run.ts).

import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'

import { NoAnswer, NoPrf, OldBrowser, SALT, SameManager, getIn, inAppBrowser, make, rpId } from '../inside/passkey.ts'

test('the relying party: app.forest.foundation on it and under it, else the page’s own host', () => {
  assert.equal(rpId('app.forest.foundation'), 'app.forest.foundation')
  assert.equal(rpId('test.app.forest.foundation'), 'app.forest.foundation')
  assert.equal(rpId('a.b.app.forest.foundation'), 'app.forest.foundation')
  assert.equal(rpId('xapp.forest.foundation'), 'xapp.forest.foundation')
  assert.equal(rpId('forest.foundation'), 'forest.foundation')
  assert.equal(rpId('app.forest.foundation.example.com'), 'app.forest.foundation.example.com')
  assert.equal(rpId('my-preview.vercel.app'), 'my-preview.vercel.app')
  assert.equal(rpId('localhost'), 'localhost')
})

test("the salt keeps the running app's bytes", () => {
  assert.deepEqual(SALT, new TextEncoder().encode('forest-seed-v1'))
})

test('the browsers apps open links in are told apart', () => {
  assert.ok(inAppBrowser('Mozilla/5.0 (iPhone) Instagram 300.0'))
  assert.ok(inAppBrowser('Mozilla/5.0 [FBAN/FBIOS;FBAV/400.0]'))
  assert.ok(!inAppBrowser('Mozilla/5.0 (iPhone) Version/18.0 Mobile Safari/604.1'))
})

// The stand-in: each call to get or create answered by the next answer given.
type Options = { publicKey?: Record<string, unknown>; uiMode?: string }
type Answer = (options: Options) => Promise<unknown>
let calls: Array<{ kind: 'get' | 'create'; options: Options }>
let answers: Answer[]
let capabilities: Record<string, boolean>
let dropped: Array<{ rpId: string; credentialId: string }>

const secret = (byte: number) => new Uint8Array(32).fill(byte)
const credential = (id: number, prf?: Uint8Array, attachment = 'platform') => ({
  rawId: new Uint8Array([id, id, id]).buffer,
  authenticatorAttachment: attachment,
  getClientExtensionResults: () => (prf ? { prf: { results: { first: prf } } } : {}),
})
const refused = (name: string) => () => Promise.reject(new DOMException('no', name))

beforeEach(() => {
  calls = []
  answers = []
  capabilities = {}
  dropped = []
  const next = (kind: 'get' | 'create') => (options: Options) => {
    calls.push({ kind, options })
    const answer = answers.shift()
    if (!answer) throw new Error(`no answer left for ${kind}`)
    return answer(options)
  }
  Object.defineProperty(globalThis, 'location', { value: { hostname: 'test.app.forest.foundation' }, configurable: true })
  Object.defineProperty(globalThis.navigator, 'credentials', { value: { get: next('get'), create: next('create') }, configurable: true })
  Object.defineProperty(globalThis, 'PublicKeyCredential', {
    value: {
      getClientCapabilities: async () => capabilities,
      signalUnknownCredential: async (o: { rpId: string; credentialId: string }) => void dropped.push(o),
    },
    configurable: true,
  })
})

afterEach(() => {
  mock.restoreAll()
  for (const name of ['location', 'PublicKeyCredential']) Reflect.deleteProperty(globalThis, name)
  Reflect.deleteProperty(globalThis.navigator, 'credentials')
})

test('a browser that looks quietly: a passkey this device holds answers, and nothing is made', async () => {
  capabilities = { immediateGet: true }
  answers = [async () => credential(1, secret(5))]
  const got = await getIn()
  assert.deepEqual(got.seed, secret(5))
  assert.equal(got.made, undefined)
  assert.equal(calls.length, 1)
  const { options } = calls[0]!
  assert.equal(options.uiMode, 'immediate')
  assert.equal(options.publicKey!.rpId, 'app.forest.foundation')
  assert.equal(options.publicKey!.allowCredentials, undefined, 'a quiet ask names no passkey')
  assert.deepEqual((options.publicKey!.extensions as { prf: { eval: { first: Uint8Array } } }).prf.eval.first, SALT)
})

test('a browser that looks quietly and finds none at once: a passkey is made, for app.forest.foundation', async () => {
  capabilities = { immediateGet: true }
  answers = [refused('NotAllowedError'), async () => credential(2, secret(6))]
  const got = await getIn()
  assert.equal(got.made, true)
  assert.deepEqual(got.seed, secret(6))
  assert.equal(calls[1]!.kind, 'create')
  assert.deepEqual(calls[1]!.options.publicKey!.rp, { id: 'app.forest.foundation', name: 'Forest' })
})

test('a sign-in window the person closed makes nothing', async () => {
  capabilities = { immediateGet: true }
  let now = 0
  mock.method(performance, 'now', () => now)
  answers = [
    () => {
      now += 1500
      return Promise.reject(new DOMException('closed', 'NotAllowedError'))
    },
  ]
  await assert.rejects(getIn(), NoAnswer)
  assert.equal(calls.length, 1)
})

test('a browser that cannot look quietly shows its sheet for any passkey; none answering says so', async () => {
  answers = [async () => credential(3, secret(7), 'cross-platform')]
  const got = await getIn()
  assert.deepEqual(got.seed, secret(7))
  assert.equal(got.elsewhere, true)
  assert.equal(calls[0]!.options.uiMode, undefined)
  answers = [refused('NotAllowedError')]
  await assert.rejects(getIn(), NoAnswer)
})

test('a manager that gives the secret only when asked: one ask follows, naming the passkey made', async () => {
  answers = [async () => credential(4), async () => credential(4, secret(8))]
  const got = await make()
  assert.deepEqual(got.seed, secret(8))
  assert.equal(calls[1]!.kind, 'get')
  assert.equal((calls[1]!.options.publicKey!.allowCredentials as unknown[]).length, 1)
})

test('a manager that never gives it: the passkey is dropped, and the person told', async () => {
  answers = [async () => credential(4), async () => credential(4)]
  await assert.rejects(make(), (err: unknown) => err instanceof NoPrf && err.made)
  assert.deepEqual(dropped, [{ rpId: 'app.forest.foundation', credentialId: 'BAQE' }])
})

test('a manager that keeps one already refuses another; an old browser is told', async () => {
  answers = [refused('InvalidStateError')]
  await assert.rejects(make({ exclude: ['BAQE'] }), SameManager)
  assert.equal((calls[0]!.options.publicKey!.excludeCredentials as unknown[]).length, 1)
  capabilities = { 'extension:prf': false }
  await assert.rejects(getIn(), OldBrowser)
})
