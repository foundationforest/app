// The checks: a person proves at a verifier that they are one real person, by their face or a
// government ID, and the verifier signs for their number at it. The app keeps each verifier's
// signature, locked in the person's Profiles folder, and a new one brings a gift of credits at a
// host, which pays for that folder's start. The verifier's API is verifier-next's (services, at the
// commit in SERVICES); the gift's side at the host is host-next's own client (host-next/client.ts,
// which ./standard.sh copies from there). See README.md, The checks.
//
// The person leaves the app for each check and comes back, maybe after a reload. So each step is its
// own call, and what must survive between steps (a check's session, payment and gift salt) is given
// back to the caller to keep, as plain JSON. The inside keeps nothing. Every error the verifier
// answers is thrown as VerifierSaid, with its own code, for a screen to say what happened.

import { type Body, type Entry, folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey, verifierNumber } from '@foundationforest/keys'
import { hex } from '@scure/base'

import * as credits from '../host-next/client.ts'
import { openLocked, writeEntries } from './folders.ts'
import { NotAnswered, readFolderAt } from './read.ts'
import { type Reach, oneAtATime } from './send.ts'

/** The verifier said no: its HTTP status and its code (verifier-next's README, Its API), or no code where the answer was not the verifier's. */
export class VerifierSaid extends Error {
  readonly status: number
  readonly code: string | undefined
  constructor(status: number, code: string | undefined) {
    super(`The verifier answered ${code ?? `status ${status}`}.`)
    this.name = 'VerifierSaid'
    this.status = status
    this.code = code
  }
}

/** The host's refusal of a gift, with its own code: host-next's client's error, as it throws it. */
export { HostSaid } from '../host-next/client.ts'

/** A request to the verifier is given up after a minute, as the standard's reads are. */
const TIMEOUT_MS = 60_000

/** One of the verifier's strong ways: a country, by ISO 3166-1 alpha-3, and its government step, a register or the identity apps it takes. */
export type Way = { country: string; register?: string; wallets?: string[]; tries?: number }

/**
 * What a verifier offers, as its `GET /` says it, and the address it was read from: its name, which
 * the person's number at it is made from; for each key, face, ID and strong, the key and the names
 * of its facts; the texts an app shows (each consent screen, what deleting a face means, the line
 * the person ticks, the right to cancel); whether the ID check is for sale, at what price and for
 * how many tries; the strong way's countries; and, with gifts, the host and each check's credits.
 */
export type Offer = {
  address: string
  name: string
  face: { key: string; facts: string[]; consent: string; deletion: string }
  id: { key: string; facts: string[]; forSale: boolean; testPayments: boolean; price: { amount: number; currency: string } | null; tries: number; cancelRight: string }
  strong: { key: string; facts: string[]; ways: Way[] }
  recipe: string
  consent: string
  agree: string
  gift?: { host: string; face: number; id: number; strong: number; sponsor: string }
}

/** A verifier's signature, in the standard's JSON (verifiers/README.md, The verifier's signature), its facts list beside it when the verifier gave it. */
export type VerifierSignature = { key: string; name: string; number: string; facts: string; signature: string; factList?: { name: string; value: string; salt: string }[] }

/** A gift's ticket, kept till it is redeemed: the host it is for, the sponsor's ticket, and the salt its reference was made with. */
export type Ticket = { host: string; ticket: string; salt: string }

/** A check's gift: its ticket, or why the verifier gave none (`no_gift`, `bad_gift`, `given`). None where the verifier offers no gifts. */
export type Gift = Ticket | { error: string }

/** A face check under way, kept while the person is at the check's page: its session, and its gift's salt. */
export type FaceCheck = { sessionId: string; salt: string }

/** An ID check under way, kept from before the payment's page opens: its payment, its gift's salt and, once opened, its session. */
export type IdCheck = { payment: string; salt: string; sessionId?: string }

/** What the verifier already holds for a number: its face signature, every ID and strong one, each without its list; the free face tries left; and a face deletion asked, or null. */
export type VerifierHolds = {
  face: VerifierSignature | null
  id: VerifierSignature[]
  strong: VerifierSignature[]
  faceTriesLeft: number
  deletion: Deletion | null
}

/** A face deletion: asked, and the day it runs; done, and the day it ran; or undone. Days are UTC, YYYY-MM-DD. */
export type Deletion = { state: 'requested'; runsOn: string } | { state: 'done'; doneOn: string } | { state: 'undone' }

/** The verifier's answer to `path`, a GET with no body, else a POST of `body` as JSON; VerifierSaid for any other status. */
async function ask<T>(address: string, path: string, body: object | undefined, reach: Reach): Promise<T> {
  const res = await (reach.fetch ?? fetch)(`${address}${path}`, {
    ...(body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const said = (await res.json().catch(() => null)) as { error?: unknown } | null
  if (!res.ok) throw new VerifierSaid(res.status, typeof said?.error === 'string' ? said.error : undefined)
  return said as T
}

/** What the verifier at `address`, an origin, offers. Its name must be text, and its gift's host an origin: the inside uses both. */
export async function readVerifier(address: string, reach: Reach = {}): Promise<Offer> {
  credits.originOf(address)
  const offer = await ask<Omit<Offer, 'address'>>(address, '/', undefined, reach)
  if (typeof offer?.name !== 'string' || !offer.name) throw new Error(`${address} names no verifier`)
  if (offer.gift) credits.originOf(offer.gift.host)
  return { ...offer, address }
}

/** The person's number at the verifier, from the seed and the verifier's name (the standard's verifierNumber), as the decimal text the verifier takes. */
export async function numberAt(seed: Uint8Array, offer: Pick<Offer, 'name'>): Promise<string> {
  return (await verifierNumber(seed, offer.name)).toString()
}

/** The Profiles folder's id: where a gift goes, and where the signatures are kept. */
const profilesFolder = async (seed: Uint8Array) => folderIdOf((await mainKey(seed, '')).publicKey)

/** A gift asked for, when the verifier gives them: the reference the verifier signs, made from the salt and the Profiles folder's id, never the folder itself. */
const giftAsked = async (seed: Uint8Array, offer: Offer, salt: string) => (offer.gift ? { gift: await credits.giftReference(await profilesFolder(seed), salt) } : {})

/** The gift the verifier answered, as the caller keeps it. */
function giftOf(offer: Offer, salt: string, said: { ticket?: string; error?: string } | undefined): Gift | undefined {
  if (!offer.gift || !said) return undefined
  return said.ticket ? { host: offer.gift.host, ticket: said.ticket, salt } : { error: said.error ?? 'no_gift' }
}

/**
 * A face check opened for the person's number: the page they go to, and what to keep till they come
 * back. Didit sends them back to `returnUrl`, when the verifier takes its origin. On `face_kept`,
 * Didit already keeps their face: the face signature is fetched with `verifierHolds`, not by a check.
 */
export async function openFaceCheck(seed: Uint8Array, offer: Offer, options: { returnUrl?: string } = {}, reach: Reach = {}): Promise<{ check: FaceCheck; url: string }> {
  const number = await numberAt(seed, offer)
  const { sessionId, url } = await ask<{ sessionId: string; url: string }>(offer.address, '/face/session', { number, ...options }, reach)
  return { check: { sessionId, salt: credits.newSalt() }, url }
}

/**
 * A face check finished: its signature, with its facts list, and its gift. Asked again within the
 * hour after it was first signed, the same signature and the same ticket. Until the person is done,
 * VerifierSaid `not_approved`: ask again.
 */
export async function finishFaceCheck(seed: Uint8Array, offer: Offer, check: FaceCheck, reach: Reach = {}): Promise<{ signature: VerifierSignature; gift?: Gift }> {
  const body = { sessionId: check.sessionId, number: await numberAt(seed, offer), ...(await giftAsked(seed, offer, check.salt)) }
  const said = await ask<{ signature: VerifierSignature; gift?: { ticket?: string; error?: string } }>(offer.address, '/face/signature', body, reach)
  const gift = giftOf(offer, check.salt, said.gift)
  return { signature: said.signature, ...(gift && { gift }) }
}

/**
 * An ID check paid for: its payment, which holds the price at Stripe and is taken only for a new
 * signature, and the page the person pays on. Keep `check` before opening `url`, since the payment
 * comes back nowhere else. With `returnUrl`, Stripe's own page, which sends them back there; without,
 * the verifier's payment page, framed in the app, which posts `payment_done` when they have paid.
 */
export async function payIdCheck(seed: Uint8Array, offer: Offer, options: { returnUrl?: string } = {}, reach: Reach = {}): Promise<{ check: IdCheck; url: string }> {
  const said = await ask<{ payment: string; url?: string; clientSecret?: string }>(offer.address, '/id/payment', { number: await numberAt(seed, offer), ...options }, reach)
  return { check: { payment: said.payment, salt: credits.newSalt() }, url: said.url ?? `${offer.address}/id/pay#${said.clientSecret}` }
}

/** How an ID check is taken: its way, the document's country (ISO 3166-1 alpha-3), and, when the person picks one, its type: `P`, `ID`, `DL` or `RP`. */
export type IdHow = { way: 'photo' | 'strong'; country: string; documentType?: string; returnUrl?: string }

/** An ID check's session opened with its payment: the page the person goes to, and the check to keep, its session added. A payment opens up to the tries `GET /` says. */
export async function openIdCheck(offer: Offer, check: IdCheck, how: IdHow, reach: Reach = {}): Promise<{ check: IdCheck; url: string }> {
  const { sessionId, url } = await ask<{ sessionId: string; url: string }>(offer.address, '/id/session', { payment: check.payment, ...how }, reach)
  return { check: { ...check, sessionId }, url }
}

/**
 * An ID check finished: its signatures, each with its facts list, or null (the ID key's on the photo
 * way, the strong key's on the strong way, and beside it each the number held none of), and its gift.
 */
export async function finishIdCheck(
  seed: Uint8Array,
  offer: Offer,
  check: IdCheck,
  reach: Reach = {},
): Promise<{ face: VerifierSignature | null; id: VerifierSignature | null; strong: VerifierSignature | null; gift?: Gift }> {
  if (!check.sessionId) throw new Error('This ID check has no session yet: open it first.')
  const body = { sessionId: check.sessionId, number: await numberAt(seed, offer), payment: check.payment, ...(await giftAsked(seed, offer, check.salt)) }
  const said = await ask<{ face: VerifierSignature | null; id: VerifierSignature | null; strong: VerifierSignature | null; gift?: { ticket?: string; error?: string } }>(offer.address, '/id/signature', body, reach)
  const gift = giftOf(offer, check.salt, said.gift)
  return { face: said.face, id: said.id, strong: said.strong, ...(gift && { gift }) }
}

/** An ID check cancelled, its hold with it, until its price is taken: then VerifierSaid `payment_used`. */
export async function cancelIdCheck(offer: Offer, check: IdCheck, reach: Reach = {}): Promise<void> {
  await ask(offer.address, '/id/cancel', { payment: check.payment }, reach)
}

/** What the verifier already holds for the person's number. */
export async function verifierHolds(seed: Uint8Array, offer: Offer, reach: Reach = {}): Promise<VerifierHolds> {
  return ask<VerifierHolds>(offer.address, '/signature', { number: await numberAt(seed, offer) }, reach)
}

/** The person's face deleted at the verifier's provider, 28 days on, unless undone before: `offer.face.deletion` says what it means. VerifierSaid `nothing_to_delete` when no face is kept. */
export async function deleteFace(seed: Uint8Array, offer: Offer, reach: Reach = {}): Promise<Deletion> {
  return (await ask<{ deletion: Deletion }>(offer.address, '/delete', { number: await numberAt(seed, offer) }, reach)).deletion
}

/** A face deletion undone while it waits; VerifierSaid `nothing_to_undo` otherwise. */
export async function undoDeleteFace(seed: Uint8Array, offer: Offer, reach: Reach = {}): Promise<Deletion> {
  return (await ask<{ deletion: Deletion }>(offer.address, '/delete/undo', { number: await numberAt(seed, offer) }, reach)).deletion
}

/**
 * A gift's ticket redeemed into the Profiles folder's balance at its host, before or after the
 * folder starts: the millionths of a credit it added. Redeemed before, as when its answer was lost,
 * it adds 0. Any other refusal is the client's HostSaid, with the host's code.
 */
export async function redeemGift(seed: Uint8Array, gift: Ticket, reach: Reach = {}): Promise<number> {
  try {
    return await credits.redeemGift(gift.host, await profilesFolder(seed), gift.salt, gift.ticket, reach.fetch ?? fetch)
  } catch (err) {
    if (err instanceof credits.HostSaid && err.code === 'used') return 0
    throw err
  }
}

/** Where a signature is kept in the Profiles folder: `signature/<16 random bytes in lower-case hex>` (verifiers/README.md, The verifier's signature). */
export const SIGNATURE_PATH = 'signature'

/** A signature kept, and its path. */
export type Kept = { path: string; signature: VerifierSignature }

const isText = (v: unknown): v is string => typeof v === 'string'

/** The signature an entry holds; null for a delete, a plain entry, one that does not open, or one that is no signature: skipped, never a crash. */
async function keptIn(main: Awaited<ReturnType<typeof mainKey>>, e: Entry): Promise<VerifierSignature | null> {
  if (isDelete(e) || e.fields.locked === undefined) return null
  try {
    const body = await openLocked(main, e)
    return [body.key, body.name, body.number, body.facts, body.signature].every(isText) ? (body as unknown as VerifierSignature) : null
  } catch {
    return null
  }
}

/** The signatures kept in the person's Profiles folder: any device holding the seed reads them. NotAnswered when no host answered. */
export async function keptSignatures(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<Kept[]> {
  const main = await mainKey(seed, '')
  const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [SIGNATURE_PATH])
  if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
  const kept: Kept[] = []
  for (const [path, e] of read.current) {
    if (!path.startsWith(`${SIGNATURE_PATH}/`)) continue
    const signature = await keptIn(main, e)
    if (signature) kept.push({ path, signature })
  }
  return kept
}

/**
 * A signature kept in the person's Profiles folder, locked with its folder key, once the folder is
 * started (NotStarted before). One kept already, by its 64 bytes, is not written again, unless this
 * one brings the facts list that one lacks: then it takes its path. Gives the path it is kept at.
 */
export function keepSignature(seed: Uint8Array, signature: VerifierSignature, hosts: readonly string[], reach: Reach = {}): Promise<string> {
  return oneAtATime(reach, async (reach) => {
    const same = (await keptSignatures(seed, hosts, reach)).find((k) => k.signature.signature === signature.signature)
    if (same && (same.signature.factList || !signature.factList)) return same.path
    const path = same?.path ?? `${SIGNATURE_PATH}/${hex.encode(crypto.getRandomValues(new Uint8Array(16)))}`
    await writeEntries(await mainKey(seed, ''), [{ path, body: signature as unknown as Body, locked: true }], hosts, reach)
    return path
  })
}
