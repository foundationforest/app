// The checks: a person proves at a verifier that they are one real person, by their face or a
// government ID, and the verifier signs for their number at it. The app keeps each verifier's
// signature, locked in the person's Profiles folder, and a new one brings a gift of credits at a
// host, which pays for that folder's start. The verifier's API is the Forest Foundation's verifier's
// (services, at the commit in SERVICES); the gift's side at the host is the host's own client
// (host/client.ts, which ./standard.sh copies from there). See README.md, The checks.
//
// The person leaves the app for each check and comes back, maybe after a reload. So each step is its
// own call, and what must survive between steps (a check's session, payment and gift salt) is given
// back to the caller to keep, as plain JSON. The inside keeps nothing. Every error the verifier
// answers is thrown as VerifierSaid, with its own code, for a screen to say what happened; an answer
// the inside cannot use, as one lacking what the step needs or a signature that is not this person's
// at this verifier, is VerifierSaid too, with the inside's own code, `bad_answer`.

import { type Body, type Entry, folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey, verifierNumber } from '@foundationforest/keys'
import type { VerifierSignature } from '@foundationforest/verifiers'

import * as credits from '../host/client.ts'
import { BAD_ANSWER, isCheckCode } from './check-codes.ts'
import { openLocked, writeEntries } from './folders.ts'
import { NotAnswered, readFolderAt } from './read.ts'
import { type Reach, oneAtATime } from './send.ts'

export { BAD_ANSWER } from './check-codes.ts'

/**
 * The verifier said no: its HTTP status and its code (the verifier's README, Its API), or no code
 * where the answer was not the verifier's. Or the inside refused what it answered: `bad_answer`,
 * with what was wrong. `unknown` when the code is none the app knows (CHECK_CODES).
 */
export class VerifierSaid extends Error {
  readonly status: number
  readonly code: string | undefined
  readonly unknown: boolean
  constructor(status: number, code: string | undefined, what?: string) {
    super(`The verifier answered ${code ?? `status ${status}`}${what ? `: ${what}` : ''}.`)
    this.name = 'VerifierSaid'
    this.status = status
    this.code = code
    this.unknown = code !== undefined && !isCheckCode(code)
  }
}

/** A host's refusal, with its own code: the host's client's error, as it throws it; `bad_answer` when it took a gift and said no whole number of millionths above zero, or gave a balance that is no whole number from zero up. */
export { HostSaid } from '../host/client.ts'

/** A verifier's signature: the standard's JSON (verifiers/README.md, The verifier's signature), its facts list beside it when the verifier gave it. */
export { type VerifierSignature } from '@foundationforest/verifiers'

/**
 * The standard's verifiers package, loaded when a signature is first checked or kept. It brings
 * snarkjs and compiles WebAssembly as it loads (snarkjs's blake2b, for its proofs), so a page that
 * checks nothing loads none of it.
 */
const verifiers = () => import('@foundationforest/verifiers')

/** A request to the verifier is given up after a minute, as the standard's reads are. */
const TIMEOUT_MS = 60_000

/** One of the verifier's strong ways: a country, by ISO 3166-1 alpha-3, and its government step, a register or the identity apps it takes. */
export type Way = { country: string; register?: string; wallets?: string[]; tries?: number }

/** A verifier's three keys, each signing one check: the face check's, the ID check's photo way, its strong way. */
type Kind = 'face' | 'id' | 'strong'

/**
 * What a verifier offers, as its `GET /` says it, and the address it was read from: its name, which
 * the person's number at it is made from; for each key, face, ID and strong, the key and the names
 * of its facts; the texts an app shows (each consent screen, what deleting a face means, the line
 * the person ticks, the right to cancel); whether free face checks are open; whether the ID check
 * is for sale, at what price and for how many tries; the strong way's countries; and, with gifts,
 * the host and each check's credits.
 */
export type Offer = {
  address: string
  name: string
  /** `open`: whether free face checks are open, `face.open` in `GET /`, true where the verifier says nothing. */
  face: { key: string; facts: string[]; consent: string; deletion: string; open: boolean }
  id: { key: string; facts: string[]; forSale: boolean; testPayments: boolean; price: { amount: number; currency: string } | null; tries: number; cancelRight: string }
  strong: { key: string; facts: string[]; ways: Way[] }
  recipe: string
  consent: string
  agree: string
  gift?: { host: string; face: number; id: number; strong: number; sponsor: string }
}

/** A gift's ticket, kept till it is redeemed: the host it is for, the sponsor's ticket, and the salt its reference was made with. */
export type Ticket = { host: string; ticket: string; salt: string }

/** A check's gift: its ticket, or why there is none: the verifier's `no_gift`, `bad_gift` or `given`, or `bad_answer`. None where the verifier offers no gifts. */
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

/**
 * A face deletion: done, and the day it ran; or asked and not yet run, as when the verifier's
 * provider did not answer, and the day the verifier runs it, which it does by itself within minutes.
 * Nothing undoes one. Days are UTC, YYYY-MM-DD.
 */
export type Deletion = { state: 'done'; doneOn: string } | { state: 'requested'; runsOn: string }

/** What is wrong with an answer, thrown while it is read: `ask` gives it as VerifierSaid `bad_answer`. */
class Wrong extends Error {}

type Said = { [field: string]: unknown }
const isObject = (v: unknown): v is Said => v !== null && typeof v === 'object' && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v !== ''
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0
/** A price as Stripe's Price gives it: a whole amount in the currency's smallest unit, and its three-letter currency. */
const isPrice = (v: unknown) => isObject(v) && isCount(v.amount) && isText(v.currency) && /^[a-z]{3}$/i.test(v.currency)
/** A strong way: a country, three capitals, with one government step, a register or identity apps, and any tries of its own, a whole number from one up. */
const isWay = (v: unknown) =>
  isObject(v) &&
  typeof v.country === 'string' &&
  /^[A-Z]{3}$/.test(v.country) &&
  (isText(v.register) !== (Array.isArray(v.wallets) && v.wallets.length > 0 && v.wallets.every(isText))) &&
  (v.register === undefined || isText(v.register)) &&
  (v.wallets === undefined || Array.isArray(v.wallets)) &&
  (v.tries === undefined || (isCount(v.tries) && v.tries >= 1))

/** A field the step needs, as text. */
function text(said: Said, field: string): string {
  const v = said[field]
  if (!isText(v)) throw new Wrong(`no ${field}`)
  return v
}

/** A page's address the person is sent to: https alone, so no one on the way reads or changes it. */
function page(said: Said): string {
  const url = text(said, 'url')
  let protocol: string
  try {
    protocol = new URL(url).protocol
  } catch {
    throw new Wrong('a page that is no address')
  }
  if (protocol !== 'https:') throw new Wrong('a page that is not https')
  return url
}

/**
 * The verifier's answer to `path`, a GET with no body, else a POST of `body` as JSON, read by `read`:
 * VerifierSaid with its code for a refusal, and `bad_answer` for an answer `read` cannot use.
 */
async function ask<T>(address: string, path: string, body: object | undefined, reach: Reach, read: (said: Said) => T | Promise<T>): Promise<T> {
  const res = await (reach.fetch ?? fetch)(`${address}${path}`, {
    ...(body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const said: unknown = await res.json().catch(() => null)
  if (!res.ok) throw new VerifierSaid(res.status, isObject(said) && typeof said.error === 'string' ? said.error : undefined)
  try {
    if (!isObject(said)) throw new Wrong('no JSON object')
    return await read(said)
  } catch (err) {
    if (err instanceof Wrong) throw new VerifierSaid(res.status, BAD_ANSWER, err.message)
    throw err
  }
}

/**
 * What the verifier at `address`, an origin, offers. Taken only when its name is its address's host
 * (`verifier.forest.foundation` at https://verifier.forest.foundation), or the name the caller says
 * it expects: a verifier answering another's name would learn the person's number there, which opens
 * that verifier's free face check and its face deletion to whoever holds it.
 */
export async function readVerifier(address: string, expect: { name?: string } = {}, reach: Reach = {}): Promise<Offer> {
  const { host } = credits.originOf(address)
  return ask(address, '/', undefined, reach, (said) => {
    const name = text(said, 'name')
    if (name !== host && name !== expect.name) throw new Wrong(`the name ${name}, neither ${host} nor the one expected`)
    for (const kind of ['face', 'id', 'strong'] as const) {
      const key = said[kind]
      if (!isObject(key) || !isText(key.key)) throw new Wrong(`no ${kind} key`)
      if (!Array.isArray(key.facts) || !key.facts.every(isText)) throw new Wrong(`${kind} facts that are no list of texts`)
    }
    const face = said.face as Said
    const id = said.id as Said
    for (const [where, field] of TEXTS.map((key) => key.split('.') as [string, string?])) {
      if (!isText(field ? (said[where] as Said)[field] : said[where])) throw new Wrong(`no text at ${field ? `${where}.${field}` : where}`)
    }
    if (face.open !== undefined && typeof face.open !== 'boolean') throw new Wrong('free face checks neither open nor not')
    if (typeof id.forSale !== 'boolean' || typeof id.testPayments !== 'boolean') throw new Wrong('an ID check neither for sale nor not')
    if (!isCount(id.tries) || id.tries < 1) throw new Wrong('ID tries that are no whole number from one up')
    if (id.price !== null && !isPrice(id.price)) throw new Wrong('a price that is neither null nor an amount and a currency')
    const ways = (said.strong as Said).ways
    if (!Array.isArray(ways) || !ways.every(isWay)) throw new Wrong('strong ways that are no list of countries, each with one government step')
    if (said.gift !== undefined) {
      const gift = said.gift
      if (!isObject(gift)) throw new Wrong('a gift that is no object')
      try {
        credits.originOf(text(gift, 'host'))
      } catch {
        throw new Wrong('a gift at no host')
      }
      for (const kind of ['face', 'id', 'strong'] as const) {
        const amount = gift[kind]
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) throw new Wrong(`a gift whose ${kind} credits are no number from zero up`)
      }
      if (!isText(gift.sponsor)) throw new Wrong('a gift with no sponsor')
    }
    const offer = said as Omit<Offer, 'address'>
    return { ...offer, face: { ...offer.face, open: face.open !== false }, address }
  })
}

/** The texts a verifier serves for an app to show before each step, by their keys in `GET /`. */
export const TEXTS = ['face.consent', 'face.deletion', 'consent', 'agree', 'id.cancelRight'] as const

/** The key of one of a verifier's texts. */
export type TextKey = (typeof TEXTS)[number]

/** A verifier's texts by their keys, word for word as it serves them: each consent screen, what deleting a face means, the line the person ticks, the right to cancel. */
export function checkTexts(offer: Offer): Record<TextKey, string> {
  return { 'face.consent': offer.face.consent, 'face.deletion': offer.face.deletion, consent: offer.consent, agree: offer.agree, 'id.cancelRight': offer.id.cancelRight }
}

/**
 * A country's government step on the strong way, by its id as Didit names it: its register, or the
 * identity apps it takes (the verifier's `wallets`); null where the strong way has none for the
 * country. The words a person reads for each id are the screens'.
 */
export function governmentStep(offer: Offer, country: string): { register: string } | { apps: string[] } | null {
  const way = offer.strong.ways.find((w) => w.country === country)
  if (!way) return null
  return way.register !== undefined ? { register: way.register } : { apps: way.wallets! }
}

/** The person's number at the verifier, from the seed and the verifier's name (the standard's verifierNumber), as the decimal text the verifier takes. Not exported: only the checks send it. */
async function numberAt(seed: Uint8Array, offer: Pick<Offer, 'name'>): Promise<string> {
  return (await verifierNumber(seed, offer.name)).toString()
}

/** Exactly the standard's fields of a signature, `factList` when it is there: anything else a verifier added stays out. */
function fieldsOf(value: unknown): VerifierSignature {
  if (!isObject(value)) throw new Wrong('no signature')
  const { key, name, number, facts, signature, factList } = value
  return { key, name, number, facts, signature, ...(factList !== undefined && { factList }) } as VerifierSignature
}

/**
 * A signature the verifier gave, taken only when it is this person's at this verifier: its name the
 * offer's, its number the person's there, its key the offer's for `kind` (any of its three when no
 * kind is given), and it checks. Its standard fields alone.
 */
async function theirs(offer: Offer, number: string, kind: Kind | undefined, value: unknown): Promise<VerifierSignature> {
  const s = fieldsOf(value)
  if (s.name !== offer.name) throw new Wrong(`a signature under another name, ${String(s.name)}`)
  if (s.number !== number) throw new Wrong("a signature for another number than the person's")
  const keys = kind ? [offer[kind].key] : [offer.face.key, offer.id.key, offer.strong.key]
  if (!keys.includes(s.key)) throw new Wrong(kind ? `a signature by another key than the verifier's ${kind} key` : "a signature by none of the verifier's keys")
  if (!(await verifiers()).checkSignature(s)) throw new Wrong('a signature that does not check')
  return s
}

/** A signature of `kind`, or null. */
const theirsOrNull = async (offer: Offer, number: string, kind: Kind, value: unknown) => (value === null ? null : theirs(offer, number, kind, value))

/** A signature a check just finished, which comes with its facts list: without it, the person could not show its facts. `checkSignature` checked the list makes its facts. */
function listed<S extends VerifierSignature | null>(s: S): S {
  if (s && s.factList === undefined) throw new Wrong('a new signature with no facts list')
  return s
}

/** The Profiles folder's id: where a gift goes, and where the signatures are kept. */
const profilesFolder = async (seed: Uint8Array) => folderIdOf((await mainKey(seed, '')).publicKey)

/** A gift asked for, when the verifier gives them: the reference the verifier signs, made from the salt and the Profiles folder's id, never the folder itself. */
const giftAsked = async (seed: Uint8Array, offer: Offer, salt: string) => (offer.gift ? { gift: await credits.giftReference(await profilesFolder(seed), salt) } : {})

/** The gift the verifier answered, as the caller keeps it. One it answered wrongly is `bad_answer`, never a refusal of the signature beside it. */
function giftOf(offer: Offer, salt: string, said: unknown): Gift | undefined {
  if (!offer.gift) return undefined
  if (isObject(said) && isText(said.ticket)) return { host: offer.gift.host, ticket: said.ticket, salt }
  return { error: isObject(said) && isText(said.error) ? said.error : BAD_ANSWER }
}

/**
 * A face check opened for the person's number: the page they go to, and what to keep till they come
 * back. Didit sends them back to `returnUrl`, when the verifier takes its origin. On `face_kept`,
 * Didit already keeps their face: the face signature is fetched with `verifierHolds`, not by a check.
 */
export async function openFaceCheck(seed: Uint8Array, offer: Offer, options: { returnUrl?: string } = {}, reach: Reach = {}): Promise<{ check: FaceCheck; url: string }> {
  const number = await numberAt(seed, offer)
  return ask(offer.address, '/face/session', { number, ...options }, reach, (said) => ({ check: { sessionId: text(said, 'sessionId'), salt: credits.newSalt() }, url: page(said) }))
}

/**
 * A face check finished: its signature, with its facts list (`bad_answer` without), and its gift. Asked again within the
 * hour after it was first signed, the same signature and the same ticket. Until the person is done,
 * VerifierSaid `not_approved`: ask again. Keep what it gives on the device at once (README.md, The
 * checks): the facts list and the gift come in this answer alone, and again only within that hour.
 */
export async function finishFaceCheck(seed: Uint8Array, offer: Offer, check: FaceCheck, reach: Reach = {}): Promise<{ signature: VerifierSignature; gift?: Gift }> {
  const number = await numberAt(seed, offer)
  const body = { sessionId: check.sessionId, number, ...(await giftAsked(seed, offer, check.salt)) }
  return ask(offer.address, '/face/signature', body, reach, async (said) => {
    const gift = giftOf(offer, check.salt, said.gift)
    return { signature: listed(await theirs(offer, number, 'face', said.signature)), ...(gift && { gift }) }
  })
}

/**
 * An ID check paid for: its payment, which holds the price at Stripe and is taken only for a new
 * signature, and Stripe's own page, which sends the person back to `returnUrl` when they are done,
 * paid or not. `returnUrl` must be on an origin the verifier takes. Keep `check` before opening
 * `url`, since the payment comes back nowhere else.
 */
export async function payIdCheck(seed: Uint8Array, offer: Offer, options: { returnUrl: string }, reach: Reach = {}): Promise<{ check: IdCheck; url: string }> {
  const body = { number: await numberAt(seed, offer), returnUrl: options.returnUrl }
  return ask(offer.address, '/id/payment', body, reach, (said) => ({ check: { payment: text(said, 'payment'), salt: credits.newSalt() }, url: page(said) }))
}

/**
 * An ID check paid for in a frame of the app's page: its payment, as `payIdCheck`'s, and the address
 * of the verifier's payment page to frame, `GET /id/pay`, with the client secret of its Stripe form
 * after the `#`, which no browser sends. The verifier sends the person nowhere: the page says when
 * they have paid (check-frames.ts). Keep `check` before framing it.
 */
export async function payIdCheckInFrame(seed: Uint8Array, offer: Offer, reach: Reach = {}): Promise<{ check: IdCheck; frame: string }> {
  const body = { number: await numberAt(seed, offer) }
  return ask(offer.address, '/id/payment', body, reach, (said) => ({
    check: { payment: text(said, 'payment'), salt: credits.newSalt() },
    frame: `${new URL('/id/pay', offer.address).href}#${text(said, 'clientSecret')}`,
  }))
}

/** How an ID check is taken: its way, the document's country (ISO 3166-1 alpha-3), and where Didit sends the person back. Never the document's type: the app does not ask it, and Didit's page does. */
export type IdHow = { way: 'photo' | 'strong'; country: string; returnUrl?: string }

/**
 * An ID check's session opened with its payment: the page the person goes to, the check to keep, its session added, and
 * the tries the payment has left after it, as the verifier counts them, a whole number from zero up (`bad_answer` else).
 * A payment opens up to the tries `GET /` says.
 */
export async function openIdCheck(offer: Offer, check: IdCheck, how: IdHow, reach: Reach = {}): Promise<{ check: IdCheck; url: string; triesLeft: number }> {
  return ask(offer.address, '/id/session', { payment: check.payment, ...how }, reach, (said) => {
    if (!isCount(said.triesLeft)) throw new Wrong('tries left that are no whole number from zero up')
    return { check: { ...check, sessionId: text(said, 'sessionId') }, url: page(said), triesLeft: said.triesLeft }
  })
}

/**
 * An ID check finished: its signatures, each with its facts list (`bad_answer` without), or null (the ID key's on the photo
 * way, the strong key's on the strong way, and beside it each the number held none of), and its gift.
 * Keep what it gives on the device at once, as for a face check.
 */
export async function finishIdCheck(
  seed: Uint8Array,
  offer: Offer,
  check: IdCheck,
  reach: Reach = {},
): Promise<{ face: VerifierSignature | null; id: VerifierSignature | null; strong: VerifierSignature | null; gift?: Gift }> {
  if (!check.sessionId) throw new Error('This ID check has no session yet: open it first.')
  const number = await numberAt(seed, offer)
  const body = { sessionId: check.sessionId, number, payment: check.payment, ...(await giftAsked(seed, offer, check.salt)) }
  return ask(offer.address, '/id/signature', body, reach, async (said) => {
    const signed = {
      face: listed(await theirsOrNull(offer, number, 'face', said.face)),
      id: listed(await theirsOrNull(offer, number, 'id', said.id)),
      strong: listed(await theirsOrNull(offer, number, 'strong', said.strong)),
    }
    if (!signed.id && !signed.strong) throw new Wrong('no ID signature')
    const gift = giftOf(offer, check.salt, said.gift)
    return { ...signed, ...(gift && { gift }) }
  })
}

/** An ID check cancelled, its hold with it, until its price is taken: then VerifierSaid `payment_used`. */
export async function cancelIdCheck(offer: Offer, check: IdCheck, reach: Reach = {}): Promise<void> {
  await ask(offer.address, '/id/cancel', { payment: check.payment }, reach, () => undefined)
}

/** A deletion as the verifier answers it: done with its day, or asked with the day it runs. */
function deletionOf(value: unknown): Deletion {
  if (isObject(value) && value.state === 'done' && isText(value.doneOn)) return { state: 'done', doneOn: value.doneOn }
  if (isObject(value) && value.state === 'requested' && isText(value.runsOn)) return { state: 'requested', runsOn: value.runsOn }
  throw new Wrong('no deletion')
}

/** What the verifier already holds for the person's number, each signature this person's at this verifier by its key for its kind. */
export async function verifierHolds(seed: Uint8Array, offer: Offer, reach: Reach = {}): Promise<VerifierHolds> {
  const number = await numberAt(seed, offer)
  return ask(offer.address, '/signature', { number }, reach, async (said) => {
    if (!Array.isArray(said.id) || !Array.isArray(said.strong) || typeof said.faceTriesLeft !== 'number') throw new Wrong('no signatures held')
    return {
      face: await theirsOrNull(offer, number, 'face', said.face),
      id: await Promise.all(said.id.map((s) => theirs(offer, number, 'id', s))),
      strong: await Promise.all(said.strong.map((s) => theirs(offer, number, 'strong', s))),
      faceTriesLeft: said.faceTriesLeft,
      deletion: said.deletion === null ? null : deletionOf(said.deletion),
    }
  })
}

/**
 * The person's face deleted at the verifier's provider, at once, and nothing undoes it:
 * `offer.face.deletion` says what it means. Done, as a rule; asked, where the provider did not
 * answer, and the verifier finishes it by itself. VerifierSaid `nothing_to_delete` when no face is kept.
 */
export async function deleteFace(seed: Uint8Array, offer: Offer, reach: Reach = {}): Promise<Deletion> {
  return ask(offer.address, '/delete', { number: await numberAt(seed, offer) }, reach, (said) => deletionOf(said.deletion))
}

/**
 * A gift's ticket redeemed into the Profiles folder's balance at its host, before or after the
 * folder starts: the millionths of a credit it added. Only at a host the caller names as the
 * person's own, since redeeming sends the Profiles folder's id there, and a verifier must not choose
 * where. Redeemed before, as when its answer was lost, it adds 0. Any other refusal is the client's
 * HostSaid, with the host's code; a host that took it and said no whole number of millionths above
 * zero, HostSaid `bad_answer`.
 */
export async function redeemGift(seed: Uint8Array, gift: Ticket, hosts: readonly string[], reach: Reach = {}): Promise<number> {
  if (!hosts.includes(gift.host)) throw new Error(`${gift.host} is not one of the person's hosts: the gift is not redeemed there.`)
  let added: unknown
  try {
    added = await credits.redeemGift(gift.host, await profilesFolder(seed), gift.salt, gift.ticket, reach.fetch ?? fetch)
  } catch (err) {
    if (err instanceof credits.HostSaid && err.code === 'used') return 0
    throw err
  }
  // A host that took the ticket and added nothing would leave the app dropping a gift for nothing.
  if (typeof added !== 'number' || !Number.isSafeInteger(added) || added <= 0) throw new credits.HostSaid(200, BAD_ANSWER, `${gift.host} took the gift and said no whole number of millionths above zero`)
  return added
}

/** Where signatures are kept in the Profiles folder: under `signature/`, each at the path the standard's `signaturePath` makes. */
const SIGNATURES = 'signature'

/** A signature kept, and its path. */
export type Kept = { path: string; signature: VerifierSignature }

/**
 * The signature an entry holds, its standard fields alone; null for a delete, a plain entry, one
 * that does not open, one that does not check, or one for another number than the seed's at its
 * name: skipped, never a crash.
 */
async function keptIn(seed: Uint8Array, main: Awaited<ReturnType<typeof mainKey>>, e: Entry): Promise<VerifierSignature | null> {
  if (isDelete(e) || e.fields.locked === undefined) return null
  try {
    const s = fieldsOf(await openLocked(main, e))
    return (await verifiers()).checkSignature(s) && s.number === (await numberAt(seed, s)) ? s : null
  } catch {
    return null
  }
}

/** The signatures kept in the person's Profiles folder, by their paths: any device holding the seed reads them. NotAnswered when no host answered. */
export async function keptSignatures(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<Kept[]> {
  const main = await mainKey(seed, '')
  const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [SIGNATURES])
  if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
  const kept: Kept[] = []
  for (const [path, e] of read.current) {
    if (!path.startsWith(`${SIGNATURES}/`)) continue
    const signature = await keptIn(seed, main, e)
    if (signature) kept.push({ path, signature })
  }
  return kept.sort((a, b) => (a.path < b.path ? -1 : 1))
}

/**
 * A check's signatures kept in the person's Profiles folder, in one write, each locked with its
 * folder key and holding the standard's fields alone, once the folder is started (NotStarted before).
 * Each must be this person's at this verifier, by one of its keys, and check, or none is kept. One
 * kept already, by its 64 bytes, is not written again, unless this one brings the facts list that one
 * lacks: then it takes its path. Gives the path each is kept at.
 */
export async function keepSignatures(seed: Uint8Array, offer: Offer, signatures: readonly VerifierSignature[], hosts: readonly string[], reach: Reach = {}): Promise<string[]> {
  const number = await numberAt(seed, offer)
  const keeping: VerifierSignature[] = []
  for (const s of signatures) {
    try {
      keeping.push(await theirs(offer, number, undefined, s))
    } catch (err) {
      throw err instanceof Wrong ? new Error(`Not kept: ${err.message}.`) : err
    }
  }
  const { signaturePath } = await verifiers()
  return oneAtATime(reach, async (reach) => {
    const held = await keptSignatures(seed, hosts, reach)
    const paths = new Map<string, string>()
    const writing: { path: string; body: Body; locked: true }[] = []
    for (const s of keeping) {
      if (paths.has(s.signature)) continue
      const same = held.find((k) => k.signature.signature === s.signature)
      if (same && (same.signature.factList || !s.factList)) {
        paths.set(s.signature, same.path)
        continue
      }
      const path = same?.path ?? signaturePath()
      paths.set(s.signature, path)
      writing.push({ path, body: s as unknown as Body, locked: true })
    }
    if (writing.length) await writeEntries(await mainKey(seed, ''), writing, hosts, reach)
    return keeping.map((s) => paths.get(s.signature)!)
  })
}
