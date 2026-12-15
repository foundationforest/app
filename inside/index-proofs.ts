// A person's proofs on an index's lists, made on the device when they are due (README.md, Trust). The
// index signs two lists: the reports list, from which People shows a reports proof, and the trust
// list, from which each market profile shows a trust proof, its numbers copied from People's line.
// Each is kept plain in its folder, at `proof/reports/<index key>` or `proof/trust/<index key>`, and
// counts for the days its list's signing names, from that signing's time, not from when it was made.
// The index counts a folder's proofs only beside a verification proof under a key it lists, so the
// write that keeps an index proof keeps the folder's missing verification proofs too (proofs.ts).
//
// Due, checked at each opening while the person holds a verifier's signature:
// - a started folder whose verification proofs are owed: one it shows no proof naming its profile
//   id for, under a key the person holds a signature of, as a start that could not prove leaves it
//   (start.ts) or a new check's key does; but People when its first reports proof is due, which
//   keeps them;
// - People, when not started, or with no reports proof under the index key, or with under half its
//   days left and a newer reports list signed;
// - a market profile, when it has no trust proof, People's reports proof counts, and this page does
//   not know the index's latest trust list to lack the person, having taken it in without finding
//   them, or it being signed before People's first proof; or with under half its days left and a
//   newer trust list signed.
// A newer list with the same root, and for a reports list the same labels, renews a proof with no new
// proof: the entry is written again carrying the newer signing, read alone, the list's lines not
// hashed. Otherwise the list is taken in inside the prover's worker and the proof made again.
//
// One folder a call: owed verification proofs first, then People, then a market profile with no
// proof, then the one ending soonest; paid as every write with the app's key (writePaid). Spaced as
// every write the app makes with no one asking (spacing.ts): a renewal an hour after the last top-up
// or proof's write at its hosts; owed proofs and a folder's first proof on a list as soon as the
// quiet after a buy allows, one after another. After People's first proof the call asks again once
// the index can have signed a trust list holding the person, SIGNED_WITHIN on. The whole call takes the proofs' turn (inTurn), so a second tab reads
// what the first kept. The index is asked nothing about the person: its `GET /` and its lists are the
// same for everyone.

import { type Body, type Entry, isDelete } from '@foundationforest/hosts'
import { profileId } from '@foundationforest/keys'

import { PEOPLE } from '../format/shapes.ts'
import { keptSignatures } from './checks.ts'
import { type CreditsKept, type Keeper, atHost, changeKept, hostOf, readKept } from './credits.ts'
import { proveOn } from './fallback.ts'
import { Closed, NotStarted } from './folders.ts'
import { startPaid, writePaid } from './funding.ts'
import { type IndexAt, REPORTS, type SigningRead, TRUST, carried, indexAt, listAt, signingOf } from './index-lists.ts'
import { shapes } from './markets.ts'
import { VERIFICATION, lackedProofs, owedKeys, ownFolder } from './proofs.ts'
import type { IndexProof } from './prover.ts'
import { inTurn } from './proving.ts'
import type { Read } from './read.ts'
import { type Reach, nowOf } from './send.ts'
import { type SetupUrls, fetchSetup } from './setups.ts'
import { openAt, quietAt } from './spacing.ts'
import { readStarted, writeStarted } from './started.ts'
import { type Mark, provingThreads } from './threads.ts'

const DAY = 86_400_000

/** How long until the index is asked again while a proof waits on it: for a trust list that holds the person, or a newer list for a proof near its end. */
export const ASK_AGAIN = 10 * 60_000

/** How long after People's first proof the index can have read it and signed a trust list that holds the person: about a minute, by the index's word, and a minute more. */
export const SIGNED_WITHIN = 2 * 60_000

/** The version of each proof this app makes, the standard's REPORTS_VERSION and TRUST_VERSION: a proof of it is renewed by its signing alone. */
const VERSION = '1'

/** A profile's proof on the index's list, as the screens show it: none yet, waiting for the trust list to hold the person, counting until a time, or past it. */
export type TrustState = { state: 'none' } | { state: 'waiting' } | { state: 'fresh'; until: number } | { state: 'outdated' }

/** Where the proofs are made from: the Profiles folder's hosts, where the signatures are kept and People starts; the index, by its origin; the three setups' files; and the device's mark (threads.ts). */
export type DueSettings = {
  hosts: readonly string[]
  index: string
  setups: { verification: SetupUrls; reports: SetupUrls; trust: SetupUrls }
  mark: Mark
}

/** What a call did: the folder written, by its label, its proof made, renewed by its signing alone, or its owed verification proofs kept, null where none was; each profile's state, by label; and when to call again, null where nothing waits. */
export type ProvedDue = {
  wrote: { label: string; how: 'proved' | 'renewed' | 'owed' } | null
  states: { [label: string]: TrustState }
  next: number | null
}

/** A folder as the call found it: null `read` where it is not started; its proof under the index key, with the signing it carries, null where it has none. */
type Found = { label: string; hosts: string[]; listed: boolean; folder: string | null; read: Read | null; proof: { body: Body; signing: SigningRead } | null }

/** What is due in a folder: its owed verification proofs, or a proof on a list, started and proved, proved, or renewed; and whether it repeats, a renewal, which waits its hour. */
type Due = { found: Found; kind: 'owed' | 'reports' | 'trust'; repeats: boolean }

/** The trust list's signing this page knows to lack the person, by index key: taken in without finding them, or signed before People's first proof. Not taken in again. */
const missed = new Map<string, number>()

const until = (s: SigningRead) => s.time + s.days * DAY
/** When a proof's end is near: from the moment half its days are left. */
const nearAt = (s: SigningRead) => until(s) - (s.days * DAY) / 2

/**
 * What is due on the index at `settings.index`, the first of it made and written, one folder a
 * call: see the head of this file. Nothing is asked of the index while the person holds no
 * verifier's signature, nor once they closed their People folder; no list is fetched, no setup and
 * nothing taken in or made unless a folder's write is due and its hosts are open (spacing.ts).
 */
export function proveDue(seed: Uint8Array, keeper: Keeper, settings: DueSettings, reach: Reach = {}): Promise<ProvedDue> {
  return inTurn(async () => {
    const keys = new Set((await keptSignatures(seed, settings.hosts, reach)).map((k) => k.signature.key))
    if (!keys.size) return { wrote: null, states: {}, next: null }
    const index = await indexAt(settings.index, reach)
    const { folders } = await readStarted(seed, settings.hosts, reach)
    const listed = folders.find((f) => f.label === PEOPLE)
    // A People folder the person closed is not started again here: then nothing counts.
    const people = await look(seed, PEOPLE, listed?.hosts ?? [...settings.hosts], !!listed, index, reach).catch((err: unknown) => {
      if (err instanceof Closed) return null
      throw err
    })
    if (!people) return { wrote: null, states: {}, next: null }
    const markets: Found[] = []
    for (const f of folders) {
      if (f.label === PEOPLE || !shapes.labels.includes(f.label)) continue
      const found = await look(seed, f.label, f.hosts, true, index, reach).catch(() => null)
      if (found?.read) markets.push(found)
    }

    const now = nowOf(reach)
    const counts = !!people.proof && until(people.proof.signing) > now
    const newer = (f: Found, kind: 'reports' | 'trust') => !!index[kind] && index[kind].time > f.proof!.signing.time
    const near = (f: Found) => nearAt(f.proof!.signing) <= now
    /** A market profile with no proof, which waits until the index signs a trust list this page has not taken in. */
    const waits = (m: Found) => !m.proof && counts && (!index.trust || missed.get(index.key) === index.trust.time)

    const due: Due[] = []
    if (index.reports && (!people.proof || (near(people) && newer(people, 'reports')))) due.push({ found: people, kind: 'reports', repeats: !!people.proof })
    const ending = markets.filter((m) => m.proof && near(m) && newer(m, 'trust')).sort((a, b) => until(a.proof!.signing) - until(b.proof!.signing))
    for (const m of markets.filter((m) => !m.proof && counts && !waits(m))) due.push({ found: m, kind: 'trust', repeats: false })
    for (const m of ending) due.push({ found: m, kind: 'trust', repeats: true })
    // Owed verification proofs first, each folder's on its own; but People's first reports write keeps them.
    const owed: Due[] = []
    for (const f of [people, ...markets]) {
      if (!f.read || (f === people && due.some((d) => d.found === people && !d.repeats))) continue
      if (owedKeys(f.read, await profileId(seed, f.label), keys).length) owed.push({ found: f, kind: 'owed', repeats: false })
    }
    due.unshift(...owed)

    // What repeats waits its hour at every host of its folder; the rest only the quiet after a buy.
    const openFor = (kept: CreditsKept, d: Due) => Math.max(...d.found.hosts.map((h) => (d.repeats ? openAt : quietAt)(kept, hostOf(h))))
    const kept = await readKept(seed, keeper)
    const ready = due.find((d) => openFor(kept, d) <= now)
    const wrote = ready ? await write(seed, keeper, settings, index, ready, reach) : null
    const after = nowOf(reach)
    // People's first proof: the trust list signed before it cannot hold the person, so it is not
    // taken in; the next call comes once the index can have signed one that does.
    const peopleFirst = wrote?.found === people && wrote.how === 'proved' && !people.proof
    if (peopleFirst && index.trust) missed.set(index.key, index.trust.time)

    // Each profile's state, and when to ask again: when a due folder's hosts open, when a proof
    // nears its end, and in ASK_AGAIN while one waits on the index.
    const states: { [label: string]: TrustState } = {}
    const times: number[] = []
    const keptAfter = wrote ? await readKept(seed, keeper) : kept
    for (const d of due) if (d !== ready) times.push(openFor(keptAfter, d))
    const proofOf = (f: Found) => (f === wrote?.found && wrote.signing ? wrote.signing : f.proof?.signing)
    const countsNow = !!proofOf(people) && until(proofOf(people)!) > after
    for (const f of [people, ...markets]) {
      const proof = proofOf(f)
      if (proof) {
        states[f.label] = until(proof) > after ? { state: 'fresh', until: until(proof) } : { state: 'outdated' }
        times.push(nearAt(proof) > after ? nearAt(proof) : after + ASK_AGAIN)
      } else if (f !== people && countsNow) {
        states[f.label] = { state: 'waiting' }
        if (peopleFirst) times.push(after + SIGNED_WITHIN)
        else if (waits(f)) times.push(after + ASK_AGAIN)
      } else states[f.label] = { state: 'none' }
    }
    return {
      wrote: wrote && { label: wrote.found.label, how: wrote.how },
      states,
      next: times.length ? Math.max(after, Math.min(...times)) : null,
    }
  })
}

/** The folder of `label` at `hosts`, read for its proofs; not started, a null read. Any other failure throws. */
async function look(seed: Uint8Array, label: string, hosts: string[], listed: boolean, index: IndexAt, reach: Reach): Promise<Found> {
  const path = `${label === PEOPLE ? REPORTS : TRUST}/${index.key}`
  try {
    const { folder, read } = await ownFolder(seed, label, hosts, reach, [VERIFICATION, REPORTS, TRUST])
    const entry: Entry | undefined = read.current.get(path)
    const body = entry && !isDelete(entry) ? (entry.fields.body as Body) : undefined
    const signing = body ? carried((body as { signing?: unknown }).signing, index.key) : null
    return { label, hosts, listed, folder, read, proof: body && signing ? { body, signing } : null }
  } catch (err) {
    if (err instanceof NotStarted) return { label, hosts, listed, folder: null, read: null, proof: null }
    throw err
  }
}

/**
 * The folder `due` names written: its owed verification proofs made, alone; or its proof renewed by
 * the newer signing alone where the root is the same; where not, made on the list taken in, People
 * started first where it is not, and the folder's missing verification proofs made beside it; People
 * listed where the list lacks it; all in one write, its time kept as the hosts' last proof. Null
 * where the trust list taken in does not hold the person, or another tab kept the owed proofs
 * meanwhile: nothing is started or written.
 */
async function write(seed: Uint8Array, keeper: Keeper, settings: DueSettings, index: IndexAt, due: Due, reach: Reach): Promise<{ found: Found; how: 'proved' | 'renewed' | 'owed'; signing: SigningRead | null } | null> {
  const { found, kind } = due
  const proving = { setup: settings.setups.verification, mark: settings.mark, profiles: settings.hosts }
  const changes: { path: string; body: Body }[] = []
  let signing: SigningRead | null = null
  let renew = false
  if (kind === 'owed') changes.push(...(await lackedProofs(seed, found.label, found.folder!, found.read!, proving, reach)).made)
  else {
    const bytes = await listAt(settings.index, kind, reach)
    signing = signingOf(bytes, index.key)
    if (signing.kind !== kind) throw new Error(`The index's ${kind} list is signed as a ${signing.kind} list.`)
    const old = found.proof
    renew = !!old && (old.body as { version?: unknown }).version === VERSION && old.signing.root === signing.root && old.signing.labels.join('\n') === signing.labels.join('\n') && signing.time > old.signing.time
    if (renew) changes.push({ path: `${kind === 'reports' ? REPORTS : TRUST}/${index.key}`, body: { ...old!.body, signing: signing.signing } })
    else {
      const setup = await fetchSetup(settings.setups[kind], reach)
      const { value } = await proveOn(setup, provingThreads(settings.mark.isSet()).threads, settings.mark, async (prover): Promise<IndexProof | null> => {
        const taken = await prover.takeIn(bytes, index.key, seed)
        if (kind === 'trust' && !taken.listed) return null
        return kind === 'reports' ? prover.reports(seed, found.label) : prover.trust(seed, found.label)
      })
      if (!value) {
        missed.set(index.key, signing.time)
        return null
      }
      if (!found.read) {
        // Started bare: this call holds the proofs' turn, which a start with its proofs takes (start.ts),
        // and its own write below keeps the verification proofs with this one.
        await startPaid(seed, keeper, PEOPLE, found.hosts, [], reach)
        Object.assign(found, await look(seed, found.label, found.hosts, found.listed, index, reach))
      }
      changes.push(...(await lackedProofs(seed, found.label, found.folder!, found.read!, proving, reach)).made, { path: value.path, body: value.body as unknown as Body })
    }
  }
  // Owed proofs another tab kept meanwhile: nothing to write.
  if (!changes.length) return null
  if (!found.listed) await writeStarted(seed, [{ label: found.label, hosts: found.hosts }], settings.hosts, reach)
  await writePaid(seed, keeper, found.label, changes, [], found.hosts, reach)
  const at = nowOf(reach)
  await changeKept(seed, keeper, (k) => {
    for (const h of found.hosts) atHost(k, hostOf(h)).proved = at
  })
  return { found, how: kind === 'owed' ? 'owed' : renew ? 'renewed' : 'proved', signing }
}
