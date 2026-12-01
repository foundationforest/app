// The person's trust, kept showing at the index (services' index/README.md, How trust works). A market
// profile shows trust there only when its person has a personal profile, label `personal`, in no
// market, showing a reports proof the index counts, and the market profile shows a trust proof the
// index counts; without them it is Outdated, and its reviews and reports weigh nothing. The device
// makes both from the seed (the standard's proofs/README.md, The reports proof, The trust proof):
//
// - the personal profile, made as the reference app makes it (services' mcp/test/app.ts,
//   `addProfile('personal')`): its profile entry with its label, its host, its main key's open key,
//   both pay addresses, a verification of each stamp that counts, and its reports proof; its folder
//   funded with one credit from the wallet, as any new profile's is; its label in the Profiles folder.
//   Made only for a person with a stamp that counts and a market profile, never for a test seed,
//   which counts at no index;
// - its reports proof: every label the index's reports list stands for walked, in slices of four,
//   each slice a proof, all on one signing of the list, shown on the personal profile;
// - a trust proof on each market profile, copying the personal profile's numbers from the index's
//   trust list, once it holds them.
//
// Each profile entry shows its verifications and at most one of these, the newest, as the reference
// app's `showProofs` writes it. A proof is made again only when it is needed, since each write is a
// moment someone watching the host can see (the profile entry itself is free to write again at the
// host): when the index no longer counts it, when the numbers it shows moved, either way, or when the
// signing it was made on is no longer its list's newest and is past two thirds of how old one may be.
// Which, is worked out here from the two lists, served whole, and from what the index says of each
// market profile on the page the app reads for its rating; never by asking it of the personal
// profile, so the index is never told which personal profile is the person's.
//
// What runs it, when, and how its writes are spaced, is the page's (../trust.ts).

import { type Body, entry, nextTime, proofsOf } from '@foundationforest/folders'
import { mainKey, openingHalf, payAddresses } from '@foundationforest/keys'

import type { Services } from '../config.ts'
import { PERSONAL, listed } from '../markets.ts'
import { balanceOf, fund } from '../services/credits.ts'
import { readView, writeAll } from '../services/host.ts'
import type { ReportsList, TrustList } from '../services/index.ts'
import { counted, stamps as standard } from '../services/verifier.ts'
import { isTestSeed } from '../test-seed.ts'
import { paid } from './paid.ts'
import type { Prove } from './profile.ts'
import { oneAtATime, rewrite } from './profile-entry.ts'
import { type Opened, addTo, openProfiles } from './profiles.ts'
import { MAX_PROOFS, fitting } from './stamps.ts'

/** One slice of a reports proof, as the profile entry carries it: the labels it walked, their reports added up, and its proof's 256 bytes in base64url. */
export type Slice = { labels: string[]; total: number; proof: string }
/** A trust proof, as the profile entry carries it: the three numbers it copied, and its proof's 256 bytes in base64url. */
export type Copied = { numbers: number[]; proof: string }
/** One slice of the reports proof, made from the seed on the list, shown on the personal profile; checked. */
export type ProveSlice = (seed: Uint8Array, labels: string[], list: ReportsList) => Promise<Slice>
/** A trust proof, made from the seed on the list, copying the personal profile's numbers onto the profile of `profileLabel`; checked. */
export type CopyTrust = (seed: Uint8Array, list: TrustList, profileLabel: string) => Promise<Copied>

const DAY_MS = 86_400_000
/** The labels one reports proof walks: the circuit's slots. */
const SLICE = 4

/** Whether a signing makes a proof made on it due again for its age: not its list's newest, and past two thirds of `days`, how old one may be. */
export const aged = (time: number, newest: number, days: number, now: number): boolean => time !== newest && now - time > ((2 / 3) * days) * DAY_MS

/** The one proof of `circuit` a profile entry shows, if any. */
export const shownOf = (body: Body | null | undefined, circuit: 'reports' | 'trust'): Body | undefined => proofsOf(body).find((p) => p.circuit === circuit) as Body | undefined

/** A profile entry's verifications that fit beside one more proof, four in all (stamps.ts, `fitting`). */
const verificationsOf = (body: Body): Body[] => fitting(proofsOf(body).filter((p) => p.circuit === 'verification') as Body[], MAX_PROOFS - 1)

/** The labels a reports proof walks, in slices of four, in the order its signing gives them. */
export function slicesOf(labels: string[]): string[][] {
  const out: string[][] = []
  for (let i = 0; i < labels.length; i += SLICE) out.push(labels.slice(i, i + SLICE))
  return out
}

/**
 * The reports the list holds on the person's profiles under every label it stands for, added up, as
 * the proof adds them: each label's profile is the one the seed gives, made or not, and one the list
 * holds no leaf for counts 0. Worked out on the device; the list never says which are the person's.
 */
export async function totalOf(seed: Uint8Array, list: ReportsList): Promise<number> {
  const held = new Map(list.leaves.map((l) => [l.profile, l.reports]))
  let total = 0
  for (const label of list.labels) total += held.get((await mainKey(seed, label)).address) ?? 0
  return total
}

/** The personal profile's leaf in the trust list, if it holds one: the person has numbers there. */
export const leafOf = (list: TrustList, personal: string) => list.leaves.find((l) => l.profile === personal)

/**
 * Whether the personal profile's reports proof is to be made (again): it shows none; or one on another
 * index's list; or the list now holds another total for the person than it shows; or its signing is
 * old (`aged`); or the index does not count it, which shows as the trust list holding no numbers for
 * the personal profile three passes after the proof was written.
 */
export function reportsDue(shown: Body | undefined, o: { list: ReportsList; total: number; trust: TrustList; personal: string; written: number; passMs: number; days: number; now: number }): boolean {
  if (!shown || shown.index !== o.list.index) return true
  if (shown.total !== o.total) return true
  if (typeof shown.time !== 'number' || aged(shown.time, o.list.time, o.days, o.now)) return true
  return o.now - o.written > 3 * o.passMs && !leafOf(o.trust, o.personal)
}

/**
 * Whether a market profile's trust proof is to be made (again): it shows none; or one on another
 * index's list, or copied from another label than `personal`; or the index says it does not count
 * (`counts`, null while the index has not read it); or the personal profile's numbers in the list are
 * not the ones it copied; or its signing is old (`aged`).
 */
export function trustDue(shown: Body | undefined, o: { list: TrustList; numbers: number[]; counts: boolean | null; days: number; now: number }): boolean {
  if (!shown || shown.index !== o.list.index || shown.label !== PERSONAL) return true
  if (o.counts === false) return true
  if (!Array.isArray(shown.numbers) || shown.numbers.join() !== o.numbers.join()) return true
  return typeof shown.time !== 'number' || aged(shown.time, o.list.time, o.days, o.now)
}

/** The reports item a profile entry carries (the standard's folders/README.md, Proofs): the list's signing, the total, and each slice. */
export const reportsItem = (list: ReportsList, slices: Slice[]): Body => ({
  circuit: 'reports',
  index: list.index,
  root: list.root,
  time: list.time,
  signature: list.signature,
  total: slices.reduce((n, s) => n + s.total, 0),
  slices: slices.map((s) => ({ labels: s.labels, total: s.total, proof: s.proof })),
})

/** A trust proof as a profile entry carries it: the list's signing, the label it copies from, the three numbers, and the proof. */
export const trustItem = (list: TrustList, copied: Copied): Body => ({
  circuit: 'trust',
  index: list.index,
  root: list.root,
  time: list.time,
  signature: list.signature,
  label: PERSONAL,
  numbers: copied.numbers,
  proof: copied.proof,
})

/** The person trust is kept for: their Profiles folder, opened; the labels of their market profiles; and their stamps that count. */
export type Person = { folder: Opened; markets: string[]; stamps: string[] }

/** The person, read from the Profiles folder with the seed; null for a test seed, or with no market profile or no stamp that counts. */
export async function personOf(s: Services, seed: Uint8Array): Promise<Person | null> {
  const folder = await openProfiles(seed, s.host)
  if (isTestSeed(s, folder.key.address)) return null
  const markets = folder.labels.filter(listed)
  if (!markets.length) return null
  const stamps = await counted(s.verifier, folder.stamps)
  return stamps.length ? { folder, markets, stamps } : null
}

/** The personal profile at the host: its address, its profile entry, and when that was written (0 for none). */
export type Personal = { address: string; body: Body | null; written: number }

export async function personalOf(s: Services, seed: Uint8Array): Promise<Personal> {
  const main = await mainKey(seed, PERSONAL)
  const shown = (await readView(s.host, main.address)).current.get('profile')?.entry
  return { address: main.address, body: shown?.body ?? null, written: shown?.time ?? 0 }
}

/**
 * The personal profile made, showing `reports`: its folder funded with one credit from the wallet
 * while it holds none (a page closed between the two left the credit there, so it is never funded
 * twice), its profile entry, then its label in the Profiles folder. Its entry already there, only its
 * label, if the Profiles folder lacks it.
 */
export async function makePersonal(s: Services, seed: Uint8Array, person: Person, reports: Body, prove: Prove): Promise<void> {
  const main = await mainKey(seed, PERSONAL)
  const wallet = person.folder.key
  const verifications: Body[] = []
  // The stamps whose verifications fit beside the reports proof, chosen by their verifier keys as `fitting` chooses verifications.
  const { stampFromJson } = await standard()
  const keyed = person.stamps.map((text) => ({ text, verifier: stampFromJson(JSON.parse(text)).verifier }))
  for (const { text } of fitting(keyed, MAX_PROOFS - 1)) verifications.push({ circuit: 'verification', ...(await prove(seed, text, PERSONAL)) })
  const body: Body = {
    label: PERSONAL,
    hosts: [s.host],
    openKey: (await openingHalf(main.secret)).openKey,
    pay: { ...(await payAddresses(seed, PERSONAL)) },
    proofs: [...verifications, reports],
  }
  await oneAtATime(main.address, async () => {
    const view = await readView(s.host, main.address)
    if (view.current.get('profile')?.entry.body) return
    if (view.current.size === 0 && (await balanceOf(s.host, main.address)) < 1) await fund(s.host, main.address, 1, wallet)
    await paid(s.host, main.address, wallet, () => writeAll(s.host, [entry(main, 'profile', body, nextTime(Date.now(), view, 'profile'))]))
  })
  await labelPersonal(s, person)
}

/** The personal profile's label in the Profiles folder, when it lacks it. */
export async function labelPersonal(s: Services, person: Person): Promise<void> {
  if (!person.folder.labels.includes(PERSONAL)) await addTo(person.folder, s.host, 'label', { label: PERSONAL, time: Date.now() })
}

/**
 * The profile entry of `label` written again showing its verifications and `proof`, in place of any
 * other proof it showed, as the reference app's `showProofs` writes it; nothing when it has none.
 * Free at the host. Gives back whether it wrote.
 */
export async function showProof(s: Services, seed: Uint8Array, label: string, proof: Body): Promise<boolean> {
  return rewrite(s.host, await mainKey(seed, label), (body) => ({ ...body, proofs: [...verificationsOf(body), proof] }))
}
