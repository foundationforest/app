// Getting in: the seed is a passkey's PRF secret (the WebAuthn PRF extension) for one fixed salt,
// which the person's password manager gives only after their device's unlock: the same 32 bytes
// every time for the same passkey, on every device it syncs to. No server checks these passkeys: the
// challenge is random and nobody reads the signature; only the PRF secret is used. The seed is then
// held in the page's memory (hold.ts), never stored.
//
// The relying party is app.forest.foundation on that host and on any host under it, so a passkey
// made for the running app gives the same seed on a test address under it; anywhere else (a
// preview, localhost) it is the page's own host, whose passkeys are its own. So any page served from
// a host under app.forest.foundation can ask for the seed: that name holds our own deploys only.
//
// Finding one or making one (`getIn`): where the browser can look quietly (Chrome's immediate
// mediation), a passkey this device's managers hold answers, and none answers at once with nothing
// shown, so a new one is made in the same gesture. Where it cannot, `ask` shows the browser's sheet,
// which also offers a passkey on another device through its QR code; a browser can't tell a closed
// sheet from no passkey, so making one is then the person's own choice (`make`).

import { base64urlnopad } from '@scure/base'

/**
 * The PRF salt. Its bytes never change: the same passkey must give the same seed on every device and
 * at every visit, and the passkeys made by the running app give theirs for these bytes. "v1" is part
 * of the bytes, not a version of this code.
 */
export const SALT = new TextEncoder().encode('forest-seed-v1')

/** The app's own host, and the relying party of every page on it or under it. */
export const APP_HOST = 'app.forest.foundation'

/** The relying party for a page on `hostname`: app.forest.foundation on that host and any under it, else the host itself. */
export function rpId(hostname: string = globalThis.location?.hostname ?? ''): string {
  return hostname === APP_HOST || hostname.endsWith(`.${APP_HOST}`) ? APP_HOST : hostname
}

/** This browser cannot ask a passkey for its PRF secret at all. */
export class OldBrowser extends Error {
  constructor() {
    super('This browser cannot give a passkey its PRF secret.')
    this.name = 'OldBrowser'
  }
}

/** The passkey's manager gives no PRF secret: the passkey made there was dropped (`made`), or one asked for gave none. */
export class NoPrf extends Error {
  readonly made: boolean
  constructor(made: boolean) {
    super(made ? 'This password manager cannot keep a Forest passkey.' : 'This passkey gives no PRF secret.')
    this.name = 'NoPrf'
    this.made = made
  }
}

/** A passkey more, asked of a manager that already keeps one of the passkeys excluded. */
export class SameManager extends Error {
  constructor() {
    super('This password manager already keeps a Forest passkey.')
    this.name = 'SameManager'
  }
}

/** No passkey answered: none was there, or the person closed the sheet, which a browser can't tell apart. */
export class NoAnswer extends Error {
  constructor() {
    super('No passkey answered.')
    this.name = 'NoAnswer'
  }
}

/** A passkey's answer: the seed it gave, its id as a device keeps it, and, when the browser says so, that it answered from another device (a phone through the sheet's QR code, or a security key). */
export type Passkey = { seed: Uint8Array; id: string; elsewhere?: true }

/** A passkey's id as a device keeps it and a manager is told it: base64url, no padding. */
export const idText = (id: Uint8Array): string => base64urlnopad.encode(id)
const idBytes = (text: string): Uint8Array<ArrayBuffer> => new Uint8Array(base64urlnopad.decode(text))
const descriptors = (ids: string[]) => ids.map((id) => ({ type: 'public-key' as const, id: idBytes(id) }))
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

type Capabilities = Record<string, boolean>
const capabilities = async (): Promise<Capabilities> =>
  (await (globalThis.PublicKeyCredential as { getClientCapabilities?: () => Promise<Capabilities> } | undefined)?.getClientCapabilities?.().catch(() => undefined)) ?? {}

/** Whether this browser cannot ask a passkey for a PRF secret. One that does not say is let try. */
export async function oldBrowser(): Promise<boolean> {
  if (typeof PublicKeyCredential === 'undefined' || !globalThis.navigator?.credentials) return true
  return (await capabilities())['extension:prf'] === false
}

/**
 * The browsers an app opens a link in, inside itself, by their user agent: Instagram's, Facebook's
 * (and Messenger's), TikTok's, LinkedIn's and Snapchat's. Each keeps a storage of its own and reaches
 * no password manager, so a passkey can't work there, whatever it says it can do.
 */
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|BytedanceWebview|musical_ly|TikTok|LinkedInApp|Snapchat/

/** Whether `agent` is one of those apps' own browsers. */
export const inAppBrowser = (agent: string = globalThis.navigator?.userAgent ?? ''): boolean => IN_APP.test(agent)

/** Whether a Forest passkey can work in this browser: WebAuthn with PRF, not inside another app. */
export async function passkeysWork(): Promise<boolean> {
  return !inAppBrowser() && !(await oldBrowser())
}

/** The seed from a PRF secret: its 32 bytes, not copied, so zeroing the seed zeroes them. */
function seedOf(secret: BufferSource): Uint8Array {
  const seed = ArrayBuffer.isView(secret) ? new Uint8Array(secret.buffer, secret.byteOffset, secret.byteLength) : new Uint8Array(secret)
  if (seed.length !== 32) throw new NoPrf(false)
  return seed
}

const prfOf = (credential: Credential | null) => (credential as PublicKeyCredential | null)?.getClientExtensionResults().prf?.results?.first

/** What a Forest passkey is asked: its PRF secret for the salt, after the device's unlock; `allow`, the passkeys that may answer, else any. */
const asking = (allow?: string[]): PublicKeyCredentialRequestOptions => ({
  rpId: rpId(),
  challenge: random(32),
  ...(allow?.length && { allowCredentials: descriptors(allow) }),
  userVerification: 'required',
  extensions: { prf: { eval: { first: SALT } } },
})

/** Whether a passkey answered from another device: its authenticatorAttachment is cross-platform, so it isn't on this one. */
const elsewhere = (credential: Credential): boolean => (credential as PublicKeyCredential).authenticatorAttachment === 'cross-platform'

/** A passkey's answer: its seed, its id, and whether it answered from another device. None, or no PRF secret, says so. */
function answerOf(credential: Credential | null): Passkey {
  if (!credential) throw new NoAnswer()
  const first = prfOf(credential)
  if (!first) throw new NoPrf(false)
  return { seed: seedOf(first), id: idText(new Uint8Array((credential as PublicKeyCredential).rawId)), ...(elsewhere(credential) && { elsewhere: true as const }) }
}

/** The seed, from a Forest passkey, after the device's unlock. `allow` names the passkeys that may answer; left out, any Forest passkey the person holds may. */
export async function ask({ allow }: { allow?: string[] } = {}): Promise<Passkey> {
  if (await oldBrowser()) throw new OldBrowser()
  const credential = await navigator.credentials.get({ publicKey: asking(allow) }).catch((err: unknown) => {
    throw err instanceof DOMException && err.name === 'NotAllowedError' ? new NoAnswer() : err
  })
  return answerOf(credential)
}

/** Whether this browser can look for a passkey quietly, showing nothing when it holds none: Chrome's immediate mediation. */
export async function quietWorks(): Promise<boolean> {
  return (await capabilities()).immediateGet === true
}

/**
 * How long the browser may take to say it holds none and still mean none was there: past about a
 * second, it showed its own sign-in window, and the person closed it.
 */
export const CLOSED_AFTER_MS = 1000

/**
 * A Forest passkey this device's managers hold, asked quietly (`uiMode: 'immediate'`, beside
 * `publicKey`, where the browser reads it): with one, the browser's own sign-in window offers it;
 * with none, NotAllowedError at once and nothing shown, as a private window always answers. No list
 * of passkeys, which makes it fail. It uses up none of the person's gesture, so a passkey can be made
 * in the same one. Gives back the passkey, or, for none, how long the browser took to say so.
 */
export async function askQuietly(): Promise<Passkey | { none: number }> {
  const began = performance.now()
  const options = { publicKey: asking(), uiMode: 'immediate' } as CredentialRequestOptions
  let credential: Credential | null
  try {
    credential = await navigator.credentials.get(options)
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotAllowedError') return { none: performance.now() - began }
    throw err
  }
  if (!credential) return { none: performance.now() - began }
  return answerOf(credential)
}

/**
 * A new passkey, named Forest, and its seed. Some managers give the PRF secret as the passkey is
 * made; the others (Safari's) only when it is asked for, so one ask follows, naming it. Where neither
 * gives it, the manager is asked to drop it. `exclude`, the passkeys this device knows, makes a
 * manager that keeps one of them refuse.
 */
export async function make({ exclude = [] }: { exclude?: string[] } = {}): Promise<Passkey> {
  if (await oldBrowser()) throw new OldBrowser()
  const credential = await navigator.credentials
    .create({
      publicKey: {
        rp: { id: rpId(), name: 'Forest' },
        // A user id of its own, at random: a manager replaces a passkey made again with the same one.
        user: { id: random(16), name: 'Forest', displayName: 'Forest' },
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
      if (err instanceof DOMException && err.name === 'NotAllowedError') throw new NoAnswer()
      if (err instanceof DOMException && err.name === 'InvalidStateError') throw new SameManager()
      throw err
    })
  if (!credential) throw new NoAnswer()
  const id = idText(new Uint8Array((credential as PublicKeyCredential).rawId))
  const first = prfOf(credential)
  if (first) return { seed: seedOf(first), id, ...(elsewhere(credential) && { elsewhere: true as const }) }
  try {
    return await ask({ allow: [id] })
  } catch (err) {
    if (!(err instanceof NoPrf)) throw err
    await dropPasskey(id)
    throw new NoPrf(true)
  }
}

/** Asks the manager to drop a passkey that will never give a seed. Some managers do; the rest ignore it. */
export async function dropPasskey(id: string): Promise<void> {
  const signals = globalThis.PublicKeyCredential as { signalUnknownCredential?: (o: { rpId: string; credentialId: string }) => Promise<void> } | undefined
  await signals?.signalUnknownCredential?.({ rpId: rpId(), credentialId: id }).catch(() => undefined)
}

/**
 * Getting in: a Forest passkey found, or made now (`made`). Where the browser looks quietly, one this
 * device's managers hold answers, and with none a new one is made at once; a sign-in window the
 * person closed (the quiet ask answering after `CLOSED_AFTER_MS`) makes none. Where it cannot look
 * quietly, the browser's sheet asks for any Forest passkey, and none answering is `NoAnswer`.
 */
export async function getIn(): Promise<Passkey & { made?: true }> {
  if (!(await quietWorks())) return ask()
  const found = await askQuietly()
  if (!('none' in found)) return found
  if (found.none > CLOSED_AFTER_MS) throw new NoAnswer()
  return { ...(await make()), made: true }
}
