// Getting in (inside/passkey.ts), against a stand-in for the browser's WebAuthn: the relying party,
// the salt, what every ask and every make requires, the browsers refused, every way a second
// passkey could be made without the person choosing it, that asking never looks quietly, that Start
// looks first only where the browser can and only from a press (findOrMake), and each passkey's kind.
// The browser test runs the same against Chromium's own virtual passkey (test/browser/run.ts).

import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'

import {
  HANDLE_BYTES,
  InAppBrowser,
  MadeBeforeRebuild,
  MadeNotOpened,
  NoAnswer,
  NoKind,
  NoPrf,
  NotPressed,
  OldBrowser,
  QUICK_NONE_MS,
  SALT,
  SameManager,
  ask,
  findOrMake,
  handleOf,
  inAppBrowser,
  kindOfHandle,
  make,
  passkeyName,
  rpId,
  rpName,
} from '../inside/passkey.ts'

test('the relying party is the page’s own host, without a trailing dot', () => {
  assert.equal(rpId('app.forest.foundation'), 'app.forest.foundation')
  assert.equal(rpId('app.forest.foundation.'), 'app.forest.foundation')
  assert.equal(rpId('test.app.forest.foundation'), 'test.app.forest.foundation')
  assert.equal(rpId('my-preview.vercel.app'), 'my-preview.vercel.app')
  assert.equal(rpId('localhost'), 'localhost')
})

test('a passkey is named Forest on app.forest.foundation alone, Forest test anywhere else; so is the relying party, whatever its kind', () => {
  for (const name of [rpName, passkeyName]) {
    assert.equal(name('app.forest.foundation'), 'Forest')
    assert.equal(name('app.forest.foundation.'), 'Forest')
    assert.equal(name('localhost'), 'Forest test')
  }
  assert.equal(passkeyName('app.forest.foundation'), 'Forest')
  assert.equal(passkeyName('app.forest.foundation.'), 'Forest')
  assert.equal(passkeyName('test.app.forest.foundation'), 'Forest test')
  assert.equal(passkeyName('localhost'), 'Forest test')
})

test('a backup is named for its host, then backup and the day it is made', () => {
  const day = new Date(2026, 11, 11, 23, 30)
  assert.equal(passkeyName('app.forest.foundation', 'backup', day), 'Forest backup 2026-12-11')
  assert.equal(passkeyName('localhost', 'backup', day), 'Forest test backup 2026-12-11')
  assert.equal(passkeyName('app.forest.foundation', 'main', day), 'Forest')
})

test('a user handle says its kind in its first byte; 16 bytes alone is the form made before the rebuild', () => {
  const main = handleOf('main')
  const backup = handleOf('backup')
  assert.equal(HANDLE_BYTES, 17)
  assert.deepEqual([main.length, main[0], backup.length, backup[0]], [17, 1, 17, 2])
  assert.notDeepEqual([...handleOf('main')], [...main], 'random past the kind')
  assert.equal(kindOfHandle(main), 'main')
  assert.equal(kindOfHandle(backup), 'backup')
  assert.equal(kindOfHandle(new Uint8Array(16)), 'old')
  for (const unknown of [null, new Uint8Array(0), new Uint8Array(17).fill(3), new Uint8Array(32)]) assert.equal(kindOfHandle(unknown), null)
})

test('the salt never changes its bytes', () => {
  assert.deepEqual(SALT, new TextEncoder().encode('forest-seed-v1'))
})

test('the browsers apps open links in are told apart', () => {
  assert.ok(inAppBrowser('Mozilla/5.0 (iPhone) Instagram 300.0'))
  assert.ok(inAppBrowser('Mozilla/5.0 [FBAN/FBIOS;FBAV/400.0]'))
  assert.ok(inAppBrowser('Mozilla/5.0 (Linux; Android 14) TikTok 33.0 BytedanceWebview'))
  assert.ok(!inAppBrowser('Mozilla/5.0 (iPhone) Version/18.0 Mobile Safari/604.1'))
})

// The stand-in: each call to get or create answered by the next answer given.
type Options = { publicKey?: Record<string, unknown>; uiMode?: string }
type Answer = (options: Options) => Promise<unknown>
let calls: Array<{ kind: 'get' | 'create'; options: Options }>
let answers: Answer[]
let capabilities: Record<string, boolean>
let dropped: Array<{ rpId: string; credentialId: string }>
let agent: string

const secret = (byte: number, length = 32) => new Uint8Array(length).fill(byte)
/** A passkey's answer: its id bytes, the PRF secret if it gives one, what create says of PRF, and its user handle, a main passkey's unless told. */
const credential = (id: number, prf?: Uint8Array, { enabled, handle = handleOf('main') }: { enabled?: boolean; handle?: Uint8Array | null } = {}) => ({
  rawId: new Uint8Array([id, id, id]).buffer,
  response: { userHandle: handle && handle.slice().buffer },
  getClientExtensionResults: () => ({ prf: { ...(enabled !== undefined && { enabled }), ...(prf && { results: { first: prf } }) } }),
})
const refused = (name: string) => () => Promise.reject(new DOMException('no', name))
const closedAfter = (ms: number) => () => new Promise((_, reject) => setTimeout(() => reject(new DOMException('closed', 'NotAllowedError')), ms))
const host = (hostname: string) => Object.defineProperty(globalThis, 'location', { value: { hostname }, configurable: true })
const made = () => calls.filter((c) => c.kind === 'create').length
const prfSalt = (options: Options) => (options.publicKey!.extensions as { prf: { eval: { first: Uint8Array } } }).prf.eval.first
const ids = (list: unknown) => (list as Array<{ id: Uint8Array }>).map((c) => [...c.id])

beforeEach(() => {
  calls = []
  answers = []
  capabilities = {}
  dropped = []
  agent = 'Mozilla/5.0 Chrome/140.0'
  const next = (kind: 'get' | 'create') => (options: Options) => {
    calls.push({ kind, options })
    const answer = answers.shift()
    if (!answer) throw new Error(`no answer left for ${kind}`)
    return answer(options)
  }
  host('app.forest.foundation')
  Object.defineProperty(globalThis.navigator, 'credentials', { value: { get: next('get'), create: next('create') }, configurable: true })
  Object.defineProperty(globalThis.navigator, 'userAgent', { get: () => agent, configurable: true })
  Object.defineProperty(globalThis, 'PublicKeyCredential', {
    value: {
      getClientCapabilities: async () => capabilities,
      signalUnknownCredential: async (o: { rpId: string; credentialId: string }) => void dropped.push(o),
    },
    configurable: true,
  })
})

afterEach(() => {
  for (const name of ['location', 'PublicKeyCredential']) Reflect.deleteProperty(globalThis, name)
  for (const name of ['credentials', 'userAgent']) Reflect.deleteProperty(globalThis.navigator, name)
})

test('every passkey function refuses an app’s own browser and a browser without PRF, before asking anything', async () => {
  const all = { ask: () => ask(), askKnown: () => ask({ allow: [{ id: 'AQEB', kind: 'main' }] }), make: () => make(), makeBackup: () => make({ kind: 'backup' }) }
  agent = 'Mozilla/5.0 (iPhone) Instagram 300.0'
  for (const [name, run] of Object.entries(all)) await assert.rejects(run(), InAppBrowser, name)
  agent = 'Mozilla/5.0 Chrome/140.0'
  capabilities = { 'extension:prf': false }
  for (const [name, run] of Object.entries(all)) await assert.rejects(run(), OldBrowser, name)
  assert.equal(calls.length, 0)
})

test('ask, naming the passkeys this device knows, asks for those only, in the browser’s own window, never quietly; closed, no answer', async () => {
  capabilities = { immediateGet: true }
  answers = [async () => credential(1, secret(5))]
  assert.deepEqual((await ask({ allow: [{ id: 'AQEB', kind: 'main' }, { id: 'AgIC', kind: 'backup' }] })).secret, secret(5))
  const { options } = calls[0]!
  assert.equal(options.uiMode, undefined, 'never quiet, even where the browser could')
  assert.deepEqual(ids(options.publicKey!.allowCredentials), [
    [1, 1, 1],
    [2, 2, 2],
  ])
  assert.equal(options.publicKey!.rpId, 'app.forest.foundation')
  assert.equal(options.publicKey!.userVerification, 'required')
  assert.deepEqual(prfSalt(options), SALT)
  answers = [refused('NotAllowedError')]
  await assert.rejects(ask({ allow: [{ id: 'AQEB', kind: 'main' }] }), NoAnswer)
  assert.equal(made(), 0)
})

test('no second passkey from asking: none there, or a window closed fast or slowly, is no answer, and nothing is made', async () => {
  for (const answer of [refused('NotAllowedError'), closedAfter(5), closedAfter(50)]) {
    answers = [answer]
    await assert.rejects(ask(), NoAnswer)
  }
  answers = [closedAfter(5)]
  await assert.rejects(ask({ allow: [{ id: 'AQEB', kind: 'main' }] }), NoAnswer)
  assert.equal(made(), 0)
})

test('ask: the sheet, for any Forest passkey or the ones named, after the device’s unlock; closed, no answer', async () => {
  answers = [async () => credential(4, secret(8))]
  assert.deepEqual((await ask()).secret, secret(8))
  assert.equal(calls[0]!.options.publicKey!.allowCredentials, undefined, 'any Forest passkey may answer')
  assert.equal(calls[0]!.options.publicKey!.userVerification, 'required')
  assert.deepEqual(prfSalt(calls[0]!.options), SALT)
  answers = [refused('NotAllowedError')]
  await assert.rejects(ask(), NoAnswer)
  answers = [async () => null]
  await assert.rejects(ask(), NoAnswer)
})

test('the kind: the handle says it, else what this device kept; neither, or the old form, refuses the passkey and zeroes its secret', async () => {
  answers = [async () => credential(1, secret(5), { handle: handleOf('backup') })]
  assert.equal((await ask()).kind, 'backup')
  answers = [async () => credential(1, secret(5), { handle: null })]
  assert.equal((await ask({ allow: [{ id: 'AQEB', kind: 'backup' }] })).kind, 'backup', 'no handle: the kind kept')
  answers = [async () => credential(1, secret(5), { handle: handleOf('main') })]
  assert.equal((await ask({ allow: [{ id: 'AQEB', kind: 'backup' }] })).kind, 'main', 'the handle wins')
  const given = secret(5)
  answers = [async () => credential(1, given, { handle: null })]
  await assert.rejects(ask(), NoKind)
  assert.deepEqual(given, secret(0), 'zeroed')
  answers = [async () => credential(1, secret(5), { handle: null })]
  await assert.rejects(ask({ allow: [{ id: 'AgIC', kind: 'main' }] }), NoKind, 'kept for another id')
  for (const handle of [new Uint8Array(17).fill(3), new Uint8Array(32), new Uint8Array(1)]) {
    const kept = secret(5)
    answers = [async () => credential(1, kept, { handle })]
    await assert.rejects(ask({ allow: [{ id: 'AQEB', kind: 'main' }] }), NoKind, `a handle of ${handle.length} bytes in no known form: what this device kept is not used`)
    assert.deepEqual(kept, secret(0), 'zeroed')
  }
})

test('a passkey made before the rebuild is refused with its own error, which names it, and is dropped where the browser can, saying which', async () => {
  const given = secret(5)
  answers = [async () => credential(1, given, { handle: new Uint8Array(16).fill(9) })]
  await assert.rejects(ask(), (err: unknown) => err instanceof MadeBeforeRebuild && err.id === 'AQEB' && err.dropped)
  assert.deepEqual(given, secret(0), 'zeroed')
  assert.deepEqual(dropped, [{ rpId: 'app.forest.foundation', credentialId: 'AQEB' }])
  answers = [async () => credential(1, secret(5), { handle: new Uint8Array(16).fill(9) })]
  await assert.rejects(ask({ allow: [{ id: 'AQEB', kind: 'main' }] }), MadeBeforeRebuild, 'whatever this device kept')
  answers = [async () => credential(1, undefined, { handle: new Uint8Array(16).fill(9) })]
  await assert.rejects(ask(), MadeBeforeRebuild, 'even when it gives no secret')
  assert.equal(dropped.length, 3)

  Reflect.deleteProperty(globalThis.PublicKeyCredential, 'signalUnknownCredential')
  answers = [async () => credential(1, secret(5), { handle: new Uint8Array(16).fill(9) })]
  await assert.rejects(ask(), (err: unknown) => err instanceof MadeBeforeRebuild && !err.dropped, 'a browser that cannot drop it says so')
})

test('a secret that is not 32 bytes is refused', async () => {
  answers = [async () => credential(1, secret(5, 16))]
  await assert.rejects(ask(), (err: unknown) => err instanceof NoPrf && !err.made && err.id === 'AQEB', 'it names the passkey, for a device to forget it')
  answers = [async () => credential(1, secret(5, 64))]
  await assert.rejects(ask(), NoPrf)
  answers = [async () => credential(1)]
  await assert.rejects(ask(), NoPrf)
})

test('make: named for its host, a resident key, the device’s unlock, the passkeys known excluded, the salt', async () => {
  answers = [async () => credential(2, secret(6))]
  assert.deepEqual((await make({ exclude: ['AQEB'] })).secret, secret(6))
  const options = calls[0]!.options.publicKey!
  assert.deepEqual(options.rp, { id: 'app.forest.foundation', name: 'Forest' })
  const user = options.user as { name: string; displayName: string }
  assert.deepEqual([user.name, user.displayName], ['Forest', 'Forest'])
  assert.deepEqual(options.authenticatorSelection, { residentKey: 'required', requireResidentKey: true, userVerification: 'required' })
  assert.deepEqual(ids(options.excludeCredentials), [[1, 1, 1]])
  assert.deepEqual(prfSalt(calls[0]!.options), SALT)

  host('localhost')
  answers = [async () => credential(3, secret(7))]
  await make()
  const there = calls[1]!.options.publicKey!
  assert.deepEqual(there.rp, { id: 'localhost', name: 'Forest test' })
  const thereUser = there.user as { name: string; displayName: string }
  assert.deepEqual([thereUser.name, thereUser.displayName], ['Forest test', 'Forest test'])
  assert.equal(there.excludeCredentials, undefined)
})

test('make: a different user id every time, its kind in its first byte', async () => {
  answers = [async () => credential(2, secret(6)), async () => credential(3, secret(7)), async () => credential(4, secret(8))]
  assert.equal((await make()).kind, 'main')
  await make({ kind: 'main' })
  assert.equal((await make({ kind: 'backup' })).kind, 'backup')
  const [a, b, c] = calls.map((call) => (call.options.publicKey!.user as { id: Uint8Array }).id)
  assert.deepEqual([a!.length, a![0], b![0], c![0]], [17, 1, 1, 2])
  assert.notDeepEqual([...a!], [...b!])
})

test('make a backup: named backup and the day, the passkeys known excluded; a manager keeping one says pick another', async () => {
  answers = [async () => credential(2, secret(6))]
  await make({ kind: 'backup', exclude: ['AQEB'] })
  const options = calls[0]!.options.publicKey!
  const user = options.user as { name: string; displayName: string }
  assert.match(user.name, /^Forest backup \d{4}-\d{2}-\d{2}$/)
  assert.equal(user.displayName, user.name)
  assert.deepEqual(options.rp, { id: 'app.forest.foundation', name: 'Forest' }, 'only the user’s name says backup')
  assert.deepEqual(ids(options.excludeCredentials), [[1, 1, 1]])
  answers = [refused('InvalidStateError')]
  await assert.rejects(make({ kind: 'backup', exclude: ['AQEB'] }), (err: unknown) => err instanceof SameManager && /another password manager or device/.test(err.message))
})

test('make: the kind it was made with stands when the ask that follows gives no handle', async () => {
  answers = [async () => credential(4, undefined, { enabled: true }), async () => credential(4, secret(8), { handle: null })]
  const got = await make({ kind: 'backup' })
  assert.equal(got.kind, 'backup')
  assert.deepEqual(got.secret, secret(8))
})

test('make: a manager that gives the secret only when asked gets one ask, naming the passkey made', async () => {
  answers = [async () => credential(4, undefined, { enabled: true }), async () => credential(4, secret(8))]
  assert.deepEqual((await make()).secret, secret(8))
  assert.equal(calls[1]!.kind, 'get')
  assert.deepEqual(ids(calls[1]!.options.publicKey!.allowCredentials), [[4, 4, 4]])
})

test('make: a manager that says it gives no secret has the passkey dropped at once, with no second prompt', async () => {
  answers = [async () => credential(4, undefined, { enabled: false })]
  await assert.rejects(make(), (err: unknown) => err instanceof NoPrf && err.made)
  assert.equal(calls.length, 1)
  assert.deepEqual(dropped, [{ rpId: 'app.forest.foundation', credentialId: 'BAQE' }])
})

test('make: a secret given at once that is not 32 bytes has the passkey dropped', async () => {
  answers = [async () => credential(4, secret(6, 16), { enabled: true })]
  await assert.rejects(make(), (err: unknown) => err instanceof NoPrf && err.made)
  assert.equal(calls.length, 1)
  assert.deepEqual(dropped, [{ rpId: 'app.forest.foundation', credentialId: 'BAQE' }])
})

test('make: the ask that follows, closed, leaves the passkey, its id and kind given back to be found later', async () => {
  answers = [async () => credential(4), refused('NotAllowedError')]
  await assert.rejects(make(), (err: unknown) => err instanceof MadeNotOpened && err.id === 'BAQE' && err.kind === 'main')
  answers = [async () => credential(5), refused('NotAllowedError')]
  await assert.rejects(make({ kind: 'backup' }), (err: unknown) => err instanceof MadeNotOpened && err.id === 'BQUF' && err.kind === 'backup')
  assert.deepEqual(dropped, [], 'not dropped')
  assert.equal(made(), 2)
})

test('make: the ask that follows failing any other way still gives back the passkey’s id, so it is never lost', async () => {
  answers = [async () => credential(4), refused('AbortError')]
  await assert.rejects(make(), (err: unknown) => err instanceof MadeNotOpened && err.id === 'BAQE' && (err.cause as DOMException).name === 'AbortError')
  assert.deepEqual(dropped, [], 'not dropped')
  assert.equal(made(), 1)
})

test('make: the ask that follows gives no secret either: the passkey is dropped', async () => {
  answers = [async () => credential(4), async () => credential(4)]
  await assert.rejects(make(), (err: unknown) => err instanceof NoPrf && err.made)
  assert.deepEqual(dropped, [{ rpId: 'app.forest.foundation', credentialId: 'BAQE' }])
})

test('make: a manager that keeps one of the passkeys excluded refuses another; one closed is no answer', async () => {
  answers = [refused('InvalidStateError')]
  await assert.rejects(make({ exclude: ['BAQE'] }), SameManager)
  answers = [refused('NotAllowedError')]
  await assert.rejects(make(), NoAnswer)
})

// Start's one call (findOrMake): it looks first only where the browser can, and only from a press.
const pressed = (isActive: boolean) => Object.defineProperty(globalThis.navigator, 'userActivation', { value: { isActive }, configurable: true })
const unpressed = () => Reflect.deleteProperty(globalThis.navigator, 'userActivation')

test('Start, knowing passkeys: asks for those, never quietly, and makes none', async () => {
  capabilities = { immediateGet: true }
  answers = [async () => credential(1, secret(5))]
  const got = await findOrMake({ known: [{ id: 'AQEB', kind: 'main' }] })
  assert.equal(got.made, false)
  assert.deepEqual(got.passkey.secret, secret(5))
  assert.equal(calls[0]!.options.uiMode, undefined)
  assert.deepEqual(ids(calls[0]!.options.publicKey!.allowCredentials), [[1, 1, 1]])
  answers = [refused('NotAllowedError')]
  await assert.rejects(findOrMake({ known: [{ id: 'AQEB', kind: 'main' }] }), NoAnswer)
  assert.equal(made(), 0)
})

test('Start, knowing none, where the browser can look first: one its managers keep answers, looked for with no list and after the device’s unlock; nothing made', async () => {
  capabilities = { immediateGet: true }
  pressed(true)
  try {
    answers = [async () => credential(4, secret(6))]
    const got = await findOrMake()
    assert.deepEqual(got, { passkey: { secret: secret(6), id: 'BAQE', kind: 'main' }, made: false })
    const { options } = calls[0]!
    assert.equal(options.uiMode, 'immediate')
    assert.equal(options.publicKey!.allowCredentials, undefined, 'Chrome takes no list with it')
    assert.equal(options.publicKey!.userVerification, 'required')
    assert.deepEqual(prfSalt(options), SALT)
    assert.equal(made(), 0)
  } finally {
    unpressed()
  }
})

test('Start, knowing none: "none" at once makes one; "none" after a window the person closed makes nothing', async () => {
  capabilities = { immediateGet: true }
  pressed(true)
  try {
    answers = [refused('NotAllowedError'), async () => credential(2, secret(8))]
    const got = await findOrMake()
    assert.equal(got.made, true)
    assert.deepEqual(got.passkey.secret, secret(8))
    assert.deepEqual(calls.map((c) => c.kind), ['get', 'create'])

    calls = []
    answers = [closedAfter(QUICK_NONE_MS + 100)]
    await assert.rejects(findOrMake(), NoAnswer)
    assert.deepEqual(calls.map((c) => c.kind), ['get'], 'nothing made')
  } finally {
    unpressed()
  }
})

test('Start, knowing none, not from a press: NotPressed, and nothing is asked or made', async () => {
  capabilities = { immediateGet: true }
  pressed(false)
  try {
    await assert.rejects(findOrMake(), NotPressed)
    assert.equal(calls.length, 0)
  } finally {
    unpressed()
  }
})

test('Start, knowing none, where the browser can’t look first: it makes one, as Start did; and refuses what every passkey function refuses', async () => {
  for (const said of [{}, { immediateGet: false }] as Array<Record<string, boolean>>) {
    calls = []
    capabilities = said
    answers = [async () => credential(3, secret(9))]
    const got = await findOrMake()
    assert.equal(got.made, true)
    assert.deepEqual(calls.map((c) => c.kind), ['create'])
  }
  capabilities = { 'extension:prf': false, immediateGet: true }
  calls = []
  await assert.rejects(findOrMake(), OldBrowser)
  assert.equal(calls.length, 0)
})

test('Start finds a passkey made before the rebuild: refused, named, and dropped where the browser can', async () => {
  capabilities = { immediateGet: true }
  pressed(true)
  try {
    answers = [async () => credential(7, secret(1), { handle: new Uint8Array(16).fill(3) })]
    const err = (await findOrMake().catch((e: unknown) => e)) as MadeBeforeRebuild
    assert.ok(err instanceof MadeBeforeRebuild)
    assert.equal(err.dropped, true)
    assert.deepEqual(dropped.map((d) => d.credentialId), ['BwcH'])
    assert.equal(made(), 0)
  } finally {
    unpressed()
  }
})
