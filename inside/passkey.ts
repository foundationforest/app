// Getting in: a passkey's secret is its PRF output (the WebAuthn PRF extension) for one fixed salt,
// which the person's password manager gives only after their device's unlock: the same 32 bytes
// every time for the same passkey, on every device it syncs to. No server checks these passkeys: the
// challenge is random and nobody reads the signature; only the PRF secret is used.
//
// The relying party is the page's own host. On app.forest.foundation that gives the passkeys people
// already have; anywhere else, passkeys of that host's own, named "Forest test".
//
// One person, one seed, so nothing here makes a second passkey on its own. There are two ways in,
// and the person picks one: `ask`, for the passkeys this device knows, by their ids, or, knowing
// none, any Forest passkey, through the browser's own window, which also reaches a passkey on
// another device; or `make`, which every passkey this device knows refuses. Nothing looks for a
// passkey quietly.
//
// A passkey is of one of two kinds, and says which in its user handle, which every sign-in gives
// back: a main passkey, whose secret is the person's seed, or a backup, whose secret opens only a
// folder that holds the person's seed (backup.ts). So a passkey gives a secret, and only unlocking
// (unlock.ts) gives the seed. A handle in no form this code makes is refused; only where a manager
// gives no handle at all is the kind this device kept beside the passkey's id used. With neither,
// the passkey is refused, never guessed.

import { base64urlnopad } from '@scure/base'

/**
 * The PRF salt. Its bytes never change: the same passkey must give the same secret on every device and
 * at every visit. "v1" is part of the bytes, not a version of this code.
 */
export const SALT = new TextEncoder().encode('forest-seed-v1')

/** The app's own host: the only one whose passkeys are named Forest. */
export const APP_HOST = 'app.forest.foundation'

/** The relying party for a page on `hostname`: that host, without a trailing dot. */
export function rpId(hostname: string = globalThis.location?.hostname ?? ''): string {
  return hostname.replace(/\.$/, '')
}

/** What a passkey is for: `main`, its secret the person's seed; `backup`, its secret opening only a folder that holds the person's seed. */
export const KINDS = ['main', 'backup'] as const
export type Kind = (typeof KINDS)[number]

/** A passkey this device knows: its id, and its kind, kept for a manager that gives no handle back. */
export type Known = { id: string; kind: Kind }

/**
 * Bytes in a passkey's user handle: its kind's byte, 1 for main and 2 for backup, then 16 random
 * bytes. Before the rebuild a handle was the 16 random bytes alone, so the lengths tell the forms
 * apart.
 */
export const HANDLE_BYTES = 17
const KIND_BYTE: Record<Kind, number> = { main: 1, backup: 2 }
const OLD_HANDLE_BYTES = 16

/** A new user handle for a passkey of `kind`: its byte, then 16 random bytes, so a manager never takes it for one it keeps. */
export function handleOf(kind: Kind): Uint8Array<ArrayBuffer> {
  const handle = new Uint8Array(HANDLE_BYTES)
  handle[0] = KIND_BYTE[kind]
  crypto.getRandomValues(handle.subarray(1))
  return handle
}

/** The kind a user handle says; `old` for the form made before the rebuild; null for none, or a form it does not know. */
export function kindOfHandle(handle: Uint8Array | null | undefined): Kind | 'old' | null {
  if (!handle?.length) return null
  if (handle.length === OLD_HANDLE_BYTES) return 'old'
  if (handle.length !== HANDLE_BYTES) return null
  return KINDS.find((kind) => KIND_BYTE[kind] === handle[0]) ?? null
}

const two = (n: number) => String(n).padStart(2, '0')
/** A day as the name of a backup shows it, in the device's own time: 2026-12-11. */
export const dayOf = (d: Date): string => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`

/**
 * The name of the relying party on `host`: Forest on the app's own host, else Forest test, so nobody
 * takes one for the other. Always one of the two, so a manager files every Forest passkey together.
 */
export const rpName = (host: string = rpId()): string => (rpId(host) === APP_HOST ? 'Forest' : 'Forest test')

/**
 * The user's name a new passkey gets on `host`: the relying party's name for a main passkey; for a
 * backup, that name, "backup" and the day it was made, so a person tells their backups apart in
 * their password manager.
 */
export function passkeyName(host: string = rpId(), kind: Kind = 'main', now: Date = new Date()): string {
  return kind === 'main' ? rpName(host) : `${rpName(host)} backup ${dayOf(now)}`
}

/** This page is open in an app's own browser, which reaches no password manager. */
export class InAppBrowser extends Error {
  constructor() {
    super('Passkeys cannot work in an app’s own browser. Open this page in your browser.')
    this.name = 'InAppBrowser'
  }
}

/** This browser cannot ask a passkey for its PRF secret at all. */
export class OldBrowser extends Error {
  constructor() {
    super('This browser cannot give a passkey its PRF secret.')
    this.name = 'OldBrowser'
  }
}

/**
 * The passkey's browser or manager gives no 32-byte PRF secret: the passkey made there was dropped
 * (`made`), or the one asked for, `id`, gave none.
 */
export class NoPrf extends Error {
  readonly made: boolean
  readonly id: string | undefined
  constructor(made: boolean, id?: string) {
    super(made ? 'This browser or password manager cannot keep a Forest passkey.' : 'This passkey gives no PRF secret.')
    this.name = 'NoPrf'
    this.made = made
    this.id = id
  }
}

/** A passkey more, asked of a manager that already keeps one of the passkeys excluded: a backup goes to another manager or device. */
export class SameManager extends Error {
  constructor() {
    super('This password manager already keeps a Forest passkey. Pick another password manager or device.')
    this.name = 'SameManager'
  }
}

/**
 * A passkey made before the rebuild, by the old app or by this test page before kinds: its handle is
 * the old form, so it cannot say what it is. Nothing opens with its secret any more, so it is
 * refused, and asking drops it where the browser can (`dropped`).
 */
export class MadeBeforeRebuild extends Error {
  readonly id: string
  /** Whether the browser told the passkey's manager to drop it. A manager may still ignore that. */
  dropped = false
  constructor(id: string) {
    super('This passkey was made before the rebuild and no longer works.')
    this.name = 'MadeBeforeRebuild'
    this.id = id
  }
}

/** A passkey whose handle is in no form this code makes, or, with no handle, whose kind this device did not keep: refused, never guessed. */
export class NoKind extends Error {
  constructor() {
    super('This passkey does not say whether it is a main passkey or a backup.')
    this.name = 'NoKind'
  }
}

/** No passkey answered: none was there, or the person closed the sheet, which a browser can't tell apart. */
export class NoAnswer extends Error {
  constructor() {
    super('No passkey answered.')
    this.name = 'NoAnswer'
  }
}

/**
 * A passkey was made, and the ask for its secret that follows on some managers was closed or failed
 * (`cause`, what it failed with). The passkey stays: the caller keeps its id, and asking names it
 * next time. Never a reason to make another.
 */
export class MadeNotOpened extends Error {
  readonly id: string
  readonly kind: Kind
  constructor(id: string, kind: Kind, cause?: unknown) {
    super('A passkey was made, but its secret was not given. Ask for it to open it.', { cause })
    this.name = 'MadeNotOpened'
    this.id = id
    this.kind = kind
  }
}

/**
 * A passkey's answer: the secret it gave (a main passkey's is the seed; unlock.ts gives the seed for
 * either kind), its id as a device keeps it, and its kind.
 */
export type Passkey = { secret: Uint8Array; id: string; kind: Kind }

/** A passkey's id as a device keeps it and a manager is told it: base64url, no padding. Not secret. */
export const idText = (id: Uint8Array): string => base64urlnopad.encode(id)
const idBytes = (text: string): Uint8Array<ArrayBuffer> => new Uint8Array(base64urlnopad.decode(text))
const descriptors = (ids: readonly string[]) => ids.map((id) => ({ type: 'public-key' as const, id: idBytes(id) }))
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

/**
 * The browsers an app opens a link in, inside itself, by their user agent: Instagram's, Facebook's
 * (and Messenger's), TikTok's, LinkedIn's and Snapchat's. Each keeps a storage of its own and reaches
 * no password manager, so a passkey can't work there, whatever it says it can do.
 */
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|BytedanceWebview|musical_ly|TikTok|LinkedInApp|Snapchat/

/** Whether `agent` is one of those apps' own browsers. */
export const inAppBrowser = (agent: string = globalThis.navigator?.userAgent ?? ''): boolean => IN_APP.test(agent)

/**
 * Why a Forest passkey cannot work in this browser: it is an app's own browser, or it cannot ask a
 * passkey for a PRF secret. Null where it can, and where a browser does not say whether it gives PRF:
 * it is let try.
 */
export async function browserRefusal(): Promise<InAppBrowser | OldBrowser | null> {
  if (inAppBrowser()) return new InAppBrowser()
  if (typeof PublicKeyCredential === 'undefined' || !globalThis.navigator?.credentials) return new OldBrowser()
  const said = await (PublicKeyCredential as { getClientCapabilities?: () => Promise<Record<string, boolean>> }).getClientCapabilities?.().catch(() => undefined)
  return said?.['extension:prf'] === false ? new OldBrowser() : null
}

/** What every passkey function does first: refuse an app's own browser and a browser without PRF. */
async function refuseBrowsersThatCannot(): Promise<void> {
  const refusal = await browserRefusal()
  if (refusal) throw refusal
}

/** A PRF secret's 32 bytes, not copied, so zeroing them zeroes the manager's answer too; null for any other length. */
function secretOf(prf: BufferSource): Uint8Array | null {
  const secret = ArrayBuffer.isView(prf) ? new Uint8Array(prf.buffer, prf.byteOffset, prf.byteLength) : new Uint8Array(prf)
  return secret.length === 32 ? secret : null
}

type PrfOutput = { enabled?: boolean; results?: { first?: BufferSource } }
const prfOf = (credential: Credential): PrfOutput | undefined => (credential as PublicKeyCredential).getClientExtensionResults().prf as PrfOutput | undefined

/** What a Forest passkey is asked: its PRF secret for the salt, after the device's unlock; `allow`, the passkeys that may answer, else any. */
const asking = (allow?: readonly string[]): PublicKeyCredentialRequestOptions => ({
  rpId: rpId(),
  challenge: random(32),
  ...(allow?.length && { allowCredentials: descriptors(allow) }),
  userVerification: 'required',
  extensions: { prf: { eval: { first: SALT } } },
})

/**
 * A passkey's kind: what its user handle says. The old form refuses it, and so does a handle in any
 * other form: only where the manager gave no handle at all is what `known` kept for its id used.
 */
function kindOf(credential: Credential, id: string, known: readonly Known[]): Kind {
  const handle = ((credential as PublicKeyCredential).response as AuthenticatorAssertionResponse).userHandle
  if (handle?.byteLength) {
    const said = kindOfHandle(new Uint8Array(handle))
    if (said === 'old') throw new MadeBeforeRebuild(id)
    if (said) return said
    throw new NoKind()
  }
  const kept = known.find((k) => k.id === id)
  if (kept) return kept.kind
  throw new NoKind()
}

/**
 * A passkey's answer: its secret, its id and its kind. Its kind is settled first, so a passkey made
 * before the rebuild says so whatever its manager gives. No kind, or no 32-byte PRF secret, says so,
 * and the secret is zeroed.
 */
function answerOf(credential: Credential, known: readonly Known[]): Passkey {
  const first = prfOf(credential)?.results?.first
  const secret = first ? secretOf(first) : null
  const id = idText(new Uint8Array((credential as PublicKeyCredential).rawId))
  let kind: Kind
  try {
    kind = kindOf(credential, id, known)
  } catch (err) {
    secret?.fill(0)
    throw err
  }
  if (!secret) throw new NoPrf(false, id)
  return { secret, id, kind }
}

const notAllowed = (err: unknown): boolean => err instanceof DOMException && err.name === 'NotAllowedError'

/**
 * A Forest passkey's secret, after the device's unlock, through the browser's sheet, which also
 * offers a passkey on another device (a phone through its QR code, or a security key). `allow` names
 * the passkeys that may answer, with the kinds this device kept for them; left out, any Forest
 * passkey of this relying party may.
 */
export async function ask({ allow = [] }: { allow?: readonly Known[] } = {}): Promise<Passkey> {
  await refuseBrowsersThatCannot()
  const credential = await navigator.credentials.get({ publicKey: asking(allow.map((k) => k.id)) }).catch((err: unknown) => {
    throw notAllowed(err) ? new NoAnswer() : err
  })
  if (!credential) throw new NoAnswer()
  try {
    return answerOf(credential, allow)
  } catch (err) {
    if (err instanceof MadeBeforeRebuild) err.dropped = await dropPasskey(err.id)
    throw err
  }
}

/**
 * How long Chrome takes at most to say it holds no passkey to show, in ms, with room to spare: it
 * gives up after half a second when it has nothing to draw (Chromium's immediate timeout, 500 ms). A
 * "none" that comes later is a window the person saw and closed: the browser answers both the same.
 */
export const QUICK_NONE_MS = 1_000

/** Start's look was not run from the person's press: Chrome would answer "none" at once, and the sheet to make a passkey would open on its own. */
export class NotPressed extends Error {
  constructor() {
    super('Start looks for a passkey only from the person\'s press.')
    this.name = 'NotPressed'
  }
}

/** Whether this browser can look for a passkey without showing anything when it holds none: Chrome's `uiMode: 'immediate'`, as getClientCapabilities says. */
async function canLookFirst(): Promise<boolean> {
  const said = await (globalThis.PublicKeyCredential as { getClientCapabilities?: () => Promise<Record<string, boolean>> } | undefined)?.getClientCapabilities?.().catch(() => undefined)
  return said?.immediateGet === true
}

/**
 * Start's one call, from the person's press: a Forest passkey this browser already knows, else a new
 * one, and whether it was made.
 * - Knowing passkeys (`known`), it asks for those, in the browser's own window, and makes none.
 * - Knowing none, where the browser can look first (Chrome), it looks, showing nothing unless its
 *   managers keep a Forest passkey: one picked answers. None there, said at once, and one is made.
 *   Said later, it was a window the person closed: NoAnswer, and none is made. Called from anything
 *   but a press, NotPressed, and nothing is asked.
 * - Where the browser can't look first (Safari, Firefox), it makes one, as Start did.
 * The look reaches only this browser's own password managers, never a passkey on a phone, so asking
 * for any Forest passkey (`ask`, "I already use Forest") stays beside Start.
 */
export async function findOrMake({ known = [] }: { known?: readonly Known[] } = {}): Promise<{ passkey: Passkey; made: boolean }> {
  if (known.length) return { passkey: await ask({ allow: known }), made: false }
  // Read before anything waits: the press is the browser's to count, and it does not last.
  const pressed = (globalThis.navigator as { userActivation?: { isActive: boolean } } | undefined)?.userActivation?.isActive
  await refuseBrowsersThatCannot()
  if (!(await canLookFirst())) return { passkey: await make(), made: true }
  if (pressed === false) throw new NotPressed()
  const began = Date.now()
  let credential: Credential | null
  try {
    // Beside publicKey, where Chrome reads it; it names no passkey, as Chrome takes none with it.
    credential = await navigator.credentials.get({ publicKey: asking(), uiMode: 'immediate' } as CredentialRequestOptions)
  } catch (err) {
    if (!notAllowed(err)) throw err
    if (Date.now() - began > QUICK_NONE_MS) throw new NoAnswer()
    return { passkey: await make(), made: true }
  }
  if (!credential) throw new NoAnswer()
  try {
    return { passkey: answerOf(credential, []), made: false }
  } catch (err) {
    if (err instanceof MadeBeforeRebuild) err.dropped = await dropPasskey(err.id)
    throw err
  }
}

/**
 * A new passkey of `kind` and its secret, made only when the person chose to. `exclude`, the ids of
 * every passkey this device knows, makes a manager that keeps one of them refuse (`SameManager`).
 * Some managers give the PRF secret as the passkey is made; the others (Safari's) only when it is
 * asked for, so one ask follows, naming it. A manager that says it gives none has the passkey dropped
 * at once, and so does one whose secret is not 32 bytes.
 */
export async function make({ kind = 'main', exclude = [] }: { kind?: Kind; exclude?: readonly string[] } = {}): Promise<Passkey> {
  await refuseBrowsersThatCannot()
  const name = passkeyName(rpId(), kind)
  const credential = await navigator.credentials
    .create({
      publicKey: {
        rp: { id: rpId(), name: rpName() },
        // Its kind, then random bytes, every time: a manager replaces a passkey made again with the same user id.
        user: { id: handleOf(kind), name, displayName: name },
        challenge: random(32),
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        // No attachment named, so the sheet offers a phone (the QR code) where this device has no PRF.
        authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
        ...(exclude.length && { excludeCredentials: descriptors(exclude) }),
        extensions: { prf: { eval: { first: SALT } } },
      },
    })
    .catch((err: unknown) => {
      if (notAllowed(err)) throw new NoAnswer()
      if (err instanceof DOMException && err.name === 'InvalidStateError') throw new SameManager()
      throw err
    })
  if (!credential) throw new NoAnswer()
  const id = idText(new Uint8Array((credential as PublicKeyCredential).rawId))
  const prf = prfOf(credential)
  if (prf?.enabled === false) {
    await dropPasskey(id)
    throw new NoPrf(true)
  }
  if (prf?.results?.first) {
    const secret = secretOf(prf.results.first)
    if (secret) return { secret, id, kind }
    await dropPasskey(id)
    throw new NoPrf(true)
  }
  try {
    // The kind it was made with, for a manager that gives no handle back.
    return await ask({ allow: [{ id, kind }] })
  } catch (err) {
    if (err instanceof NoPrf) {
      await dropPasskey(id)
      throw new NoPrf(true)
    }
    // Closed, or failed any other way: the passkey stays, and is found next time by its id. Not
    // dropped, and never made again, so its id is given back whatever stopped the ask.
    throw new MadeNotOpened(id, kind, err)
  }
}

/**
 * Asks the manager to drop a passkey that will never give a secret: whether the browser could tell it
 * (signalUnknownCredential). Some managers then drop it; the rest ignore it.
 */
export async function dropPasskey(id: string): Promise<boolean> {
  const signals = globalThis.PublicKeyCredential as { signalUnknownCredential?: (o: { rpId: string; credentialId: string }) => Promise<void> } | undefined
  if (!signals?.signalUnknownCredential) return false
  return signals.signalUnknownCredential({ rpId: rpId(), credentialId: id }).then(
    () => true,
    () => false,
  )
}
