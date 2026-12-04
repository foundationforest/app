// Keeping the person's profile entries in shape and their trust showing (flows/shape.ts,
// flows/trust.ts), in the background: after every unlock, and after a market profile is made. Only
// while the seed is held, with the seed held: each step asks for it as the page's own work does
// (`ifHeld`), so it never asks the passkey, restarts none of the 15 minutes, and stops where the seed
// is dropped. It never blocks a screen: its proofs run in the background's line, behind any of the
// person's own (proof/prove.ts), and it shows nothing, a failure included. Whatever is left when it
// stops, the page closed or the seed dropped, the next unlock works out again from the host and the
// index: the device keeps nothing of it but People's address, for Credits.
//
// In order:
//   0. for every person, a test seed's included: each of their profile entries still in the old
//      shape, `market` and `role` in place of `label`, or holding `pay`, written again in shape, in
//      an order of its own each time; then each handshake one of their market profiles holds a part
//      of, finished (flows/handshakes.ts): a tap in its inbox that makes one with a tap of its own
//      kept, and the handshake added to each review and report of its about that profile that
//      carries none, an AI app's among them; then each connect message in People's inbox from
//      someone the person sent theirs to, finished (flows/people-connect.ts): their connection
//      written, and the names it gives taken;
// and then, for a person with a stamp that counts and a market profile, never a test seed:
//   1. the index's two lists, whole; with none, nothing more;
//   2. People's reports proof, when it has none or it is due (flows/trust.ts), on the reports list, a
//      slice of four labels at a time; People made with it the first time;
//   3. once a reports proof is written, here or in the three passes before: the trust list read
//      again each pass until it holds People's numbers (the first time), or once, three passes on
//      (a reports proof made again, whose numbers may or may not move);
//   4. a trust proof on each market profile where one is due, in an order of its own each time.
// A write that adds the first proof of its kind goes at once: the profile shows Outdated until then,
// and making it gave its time away already. A profile entry put in shape, a proof made again, and
// each write a handshake takes, wait first, after the last write this page made in the background
// or to a profile entry, a time picked at random between the config's two (`renewWait`), so a
// person's profiles are never written in one burst, which would tie them together. The
// index's own settings, the seconds between its passes and how old a signing a proof may name, are
// its lists' (services/index.ts). The person's profiles are those the seed finds (flows/found.ts):
// the unlock's own find, when it hands it over, else one of its own.

import { mainKey } from '@foundationforest/keys'

import { config } from './config.ts'
import { keepPeople, passkey } from './device.ts'
import { type Found, findProfiles, marketProfiles } from './flows/found.ts'
import { keepHandshakes } from './flows/handshakes.ts'
import { keepPeopleConnections } from './flows/people-connect.ts'
import { lastWritten, reshape } from './flows/profile-entry.ts'
import { openProfiles } from './flows/profiles.ts'
import { outOfShape } from './flows/shape.ts'
import { leafOf, makePeople, peopleOf, personOf, reportsDue, reportsItem, shownOf, showProof, slicesOf, totalOf, trustDue, trustItem } from './flows/trust.ts'
import { ifHeld, isHeldFor } from './held.ts'
import { PEOPLE } from './markets.ts'
import { checkInWorker, checkNameInWorker, proveBehind, sliceBehind, trustBehind } from './proof/prove.ts'
import { readView } from './services/host.ts'
import { type TrustList, readReportsList, readTrustList, trustCounts } from './services/index.ts'

/** The seed is no longer held: the keeping stops. */
class Dropped extends Error {}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** When the background last wrote in a folder of the person's other than through a profile entry: a kept tap, a review given its handshake. */
let wroteBehind = 0

/** The wait before a profile entry put in shape, a proof made again, or a handshake's write: after the last profile entry or background write, a time picked at random. */
async function pause(): Promise<void> {
  const [least, most] = config.renewWait
  const wait = (least + Math.random() * (most - least)) * 1000
  await sleep(Math.max(0, Math.max(lastWritten(), wroteBehind) + wait - Date.now()))
  wroteBehind = Date.now()
}

/** `list` in an order of its own. */
function shuffled<T>(list: T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

let running = false
let again = false

/** The keeping, started, on the profiles `found` when an unlock's find hands them over; while it runs, run once more after it. */
export function keepTrust(found?: Found): void {
  if (running) {
    again = true
    return
  }
  running = true
  void keep(found)
    .catch(() => undefined)
    .finally(() => {
      running = false
      if (again) {
        again = false
        keepTrust()
      }
    })
}

async function keep(found?: Found): Promise<void> {
  const id = passkey()
  if (!id || !isHeldFor(id)) return
  /** `action` with the seed held, as the page's own work; the keeping stops when it is no longer held. */
  const held = async <T>(action: (seed: Uint8Array) => Promise<T>): Promise<T> => {
    const r = await ifHeld(id, async (seed) => ({ r: await action(seed) }))
    if (!r) throw new Dropped()
    return r.r
  }
  const s = config
  const all = found ?? (await held(async (seed) => findProfiles(s, seed, await openProfiles(seed, s.host))))

  // 0. Each profile entry still in the old shape, put in shape.
  for (const p of shuffled(all.profiles)) {
    const body = p.view.current.get('profile')?.entry.body
    if (!body || !outOfShape(body, p.label)) continue
    await pause()
    await held(async (seed) => reshape(s.host, await mainKey(seed, p.label)))
  }
  // Each handshake a market profile holds a part of, finished. Each write waits first, and none goes once the seed is dropped meanwhile.
  const paused = async () => {
    await pause()
    if (!isHeldFor(id)) throw new Dropped()
  }
  for (const p of shuffled(marketProfiles(all))) await held((seed) => keepHandshakes(s, seed, p.label, paused))
  // Each connect message from someone the person sent theirs to, finished.
  await held((seed) => keepPeopleConnections(s, seed, { check: checkInWorker, checkName: checkNameInWorker }, paused))

  const person = await held((seed) => personOf(s, seed, all))
  if (!person) return
  // 1. The two lists.
  const [reports, trust] = await Promise.all([readReportsList(s.index), readTrustList(s.index)])
  if (!reports || !trust) return

  // 2. People's reports proof.
  const people = await held((seed) => peopleOf(s, seed))
  keepPeople(people.address)
  // The index's settings, as its lists say them: the seconds between its passes, and how old a signing a proof may name.
  const passMs = trust.readSeconds * 1000
  const total = await held((seed) => totalOf(seed, reports))
  const shown = shownOf(people.body, 'reports')
  const counted = !!leafOf(trust, people.address)
  let wrote = false
  if (!people.body || reportsDue(shown, { list: reports, total, trust, people: people.address, written: people.written, passMs, days: reports.proofDays, now: Date.now() })) {
    const slices = []
    for (const labels of slicesOf(reports.labels)) slices.push(await held((seed) => sliceBehind(seed, labels, reports)))
    const item = reportsItem(reports, slices)
    if (shown) await pause()
    if (people.body) await held((seed) => showProof(s, seed, PEOPLE, item))
    else await held((seed) => makePeople(s, seed, person, item, proveBehind))
    wrote = true
  }

  // 3. The trust list, holding People's numbers: read again while a reports proof
  // written in the last three passes, here or before a reload, may not be counted yet.
  let list: TrustList = trust
  if (wrote && counted) await sleep(3 * passMs)
  if (wrote || Date.now() - people.written <= 3 * passMs) {
    for (;;) {
      list = (await readTrustList(s.index)) ?? list
      if (leafOf(list, people.address)) break
      await sleep(list.readSeconds * 1000)
      await held(async () => true)
    }
  }
  const leaf = leafOf(list, people.address)
  if (!leaf) return
  const numbers = [leaf.trust, leaf.voice, leaf.new]

  // 4. A trust proof on each market profile where one is due.
  for (const label of shuffled(person.markets)) {
    const address = await held(async (seed) => (await mainKey(seed, label)).address)
    const body = (await readView(s.host, address)).current.get('profile')?.entry.body
    if (!body) continue
    const showing = shownOf(body, 'trust')
    const counts = typeof showing?.time === 'number' ? await trustCounts(s.index, address, showing.time).catch(() => null) : null
    if (!trustDue(showing, { list, numbers, counts, days: list.proofDays, now: Date.now() })) continue
    const copied = await held((seed) => trustBehind(seed, list, label))
    if (showing) await pause()
    await held((seed) => showProof(s, seed, label, trustItem(list, copied)))
  }
}
