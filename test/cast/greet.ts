// The greeter (test/cast/README.md, The greeter): while Forest is a test network, each new market
// profile of a real person gets one message from a test person, carrying the test person's
// handshake, so they can try a whole deal alone: a request or an offer from the other side of the
// market, about their listing, else about the test person's own. On their first reply, one short
// answer, and one review of them once their handshake holds. Nothing else. It runs in rounds: each
// reads the index's new links, greets each profile it finds there at once, then reads the news of
// each test person who greeted someone.
//
// - Who: a market profile that counts at the index under a key that is not the test key, once per
//   profile id, ever. Never a test person (their folders are worked out from the cast's secret first),
//   never People or the Profiles folder, never a profile whose folder is not at the greeter's host,
//   never a market the test network drops.
// - Only in conversations the greeter started: a knock it did not start is never read.
// - Each step is written down before it is sent, and sent so that sending it again adds nothing
//   (finishStart, the answer looked for first, the review looked for first), so a restart goes on.
// - With `send` off it reads, says what it would do, once each, and writes nothing at all.
// - The log says who and what, never the secret, and never a word a real person wrote.

import { randomBytes } from 'node:crypto'
import { folderIdOf } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import {
  type Keeper,
  NeedsPieces,
  NotStarted,
  type Pieces,
  type Reach,
  type Speaker,
  type Trusted,
  feedbackId,
  finishStart,
  news,
  readConversation,
  readFeedback,
  startHostFor,
  withStock,
  writeMessage,
  writeReview,
  writerAt,
} from '../../inside/index.ts'
import { handshakeFrom } from '../../inside/handshakes.ts'
import { type Found, chooseSender, notGreeted, scoreFor } from './greet-choose.ts'
import { type Sponsor, enoughPieces } from './greet-credits.ts'
import { type Greeted, type Memory, loadMemory, saveMemory } from './greet-memory.ts'
import { ANSWER, reviewText } from './greet-words.ts'
import type { Person, Place } from './recipe.ts'

/** Failures in a row after which a step is given up. */
const TRIES = 10
/** Pieces in the stock before each send: a start with its handshake and its knocks, an answer, or a review. */
const NEED = 8

export type Setup = {
  host: string
  index: string
  /** The test people's face key, as the index lists it: a profile that counts under no other key is a test person's. */
  testKey: string
  sponsor: Sponsor
  people: readonly Person[]
  /** A test city's place, by its key. */
  placeOf(city: string): Place
  seedOf(id: string): Promise<Uint8Array>
  keeperOf(id: string): Keeper
  /** The memory's file. */
  file: string
  /** Whether it sends: GREET=off reads and logs only. */
  send: boolean
  now?: () => number
  log(line: string): void
}

export type Greeter = {
  /** One round: new links read, each profile seen greeted, the news of each sender read and reacted to. */
  round(): Promise<void>
  memory: Memory
}

/** A profile id as the log shows it: its start, enough to find it at the index. */
const short = (profileId: string) => profileId.slice(0, 12)

/** The index's answer at `path`, or null for 404. */
async function atIndex<T>(index: string, path: string): Promise<T | null> {
  const res = await fetch(`${index}${path}`, { signal: AbortSignal.timeout(60_000) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`The index said ${res.status} to ${path}.`)
  return (await res.json()) as T
}

type Link = { folder: string; profileId: string; label: string; ended: number | null }
type FolderAnswer = {
  counts: boolean
  /** Its profile entry: its label, its hosts, and its time, when it was started. */
  profile: { label: string | null; hosts: string[]; time: number } | null
  proofs: { key: string; why: string | null }[]
}
type ListingAnswer = Found & { listed: boolean }

/** A market profile's label: `<market>/<role>`, never People's or the Profiles folder's. */
const isMarket = (label: string) => /^[a-z0-9-]+\/[a-z0-9-]+$/.test(label)

export async function startGreeter(setup: Setup): Promise<Greeter> {
  const { host, index, log } = setup
  const now = setup.now ?? Date.now
  const memory = loadMemory(setup.file)
  const save = () => setup.send && saveMemory(setup.file, memory)
  const byId = new Map(setup.people.map((p) => [p.id, p]))

  // Every folder of the test people, worked out from their seeds: a link of one is never looked at,
  // and a first message about the sender's own listing names it in the folder of that profile.
  const castFolders = new Set<string>()
  const folders = new Map<string, string>()
  for (const person of setup.people) {
    const seed = await setup.seedOf(person.id)
    for (const label of ['', 'people', ...person.labels]) {
      const folder = folderIdOf((await mainKey(seed, label)).publicKey)
      castFolders.add(folder)
      folders.set(`${person.id} ${label}`, folder)
    }
  }
  const folderOf = (person: Person, label: string) => folders.get(`${person.id} ${label}`)!

  // With send off, what it would have done, said once each.
  const said = new Set<string>()
  const would = (line: string) => {
    if (said.has(line)) return
    said.add(line)
    log(`would ${line}`)
  }

  // A test person's profile as it writes: read once, as a test person's keys never change.
  type Speaking = { me: Speaker; main: Awaited<ReturnType<typeof mainKey>>; seed: Uint8Array }
  const speakers = new Map<string, Speaking>()
  const unstarted = new Set<string>()
  const speakerOf = async (id: string, label: string): Promise<Speaking> => {
    const known = speakers.get(`${id} ${label}`)
    if (known) return known
    const seed = await setup.seedOf(id)
    const main = await mainKey(seed, label)
    const speaking = { me: { ...(await writerAt(main, host)), hosts: [host] }, main, seed }
    speakers.set(`${id} ${label}`, speaking)
    return speaking
  }

  /** At least `need` pieces in `id`'s stock, topped up where it is short. */
  const topped = async (id: string, need = NEED) => enoughPieces({ id, seed: await setup.seedOf(id), keeper: setup.keeperOf(id) }, host, need, setup.sponsor, log)

  /** `step` given `id`'s stock, with at least NEED pieces in it, and more where it says it needs more. */
  async function paying<T>(id: string, step: (pieces: Pieces, reach: Reach) => Promise<T>): Promise<T> {
    const seed = await setup.seedOf(id)
    let need = NEED
    for (let tries = 0; ; tries++) {
      await topped(id, need)
      try {
        return await withStock(seed, setup.keeperOf(id), step)
      } catch (err) {
        if (!(err instanceof NeedsPieces) || tries) throw err
        need += Object.values(err.missing).reduce((a, b) => a + b, 0)
      }
    }
  }

  /** A failure of `record`'s step `name`: counted, and the step given up after TRIES in a row. */
  function failed(record: Greeted, name: 'start' | 'answer' | 'review', profileId: string, err: unknown): void {
    record.fails = (record.fails ?? 0) + 1
    record.why = (err as Error).message
    if (record.fails >= TRIES) {
      record[name] = 'failed'
      record.fails = 0
    }
    log(`fail ${name} ${short(profileId)} (${record.fails || TRIES} in a row${record[name] === 'failed' ? ', given up' : ''}): ${record.why}`)
    save()
  }

  const succeeded = (record: Greeted, name: 'start' | 'answer' | 'review') => {
    record[name] = 'done'
    delete record.fails
    delete record.why
    save()
  }

  // The index's new links: each market profile not the cast's, seen for the first time now.
  async function readLinks(): Promise<void> {
    for (;;) {
      const page = await atIndex<{ links: Link[]; cursor: number }>(index, `/v1/links?after=${memory.links}`)
      if (!page?.links.length) return
      for (const link of page.links) {
        const known = memory.seen[link.profileId] ?? memory.greeted[link.profileId] ?? memory.skipped[link.profileId]
        // A market the test network drops is passed over here, the cast's old profiles there among them.
        if (known || link.ended !== null || !isMarket(link.label) || notGreeted(link.label) || castFolders.has(link.folder)) continue
        memory.seen[link.profileId] = { folder: link.folder, label: link.label, at: now() }
      }
      memory.links = page.cursor
      save()
    }
  }

  const skip = (profileId: string, why: string) => {
    delete memory.seen[profileId]
    memory.skipped[profileId] = why
    log(`skip ${short(profileId)}: ${why}`)
    save()
  }

  // A profile due: looked at once more, and greeted, or skipped for good.
  async function consider(profileId: string): Promise<void> {
    const seen = memory.seen[profileId]!
    const folder = await atIndex<FolderAnswer>(index, `/v1/folders/${seen.folder}`)
    if (!folder?.profile || !folder.counts) return skip(profileId, 'it does not count now')
    if (!folder.proofs.some((p) => p.why === null && p.key !== setup.testKey)) return skip(profileId, 'it counts only under the test key')
    if (!folder.profile.hosts.includes(host)) return skip(profileId, `its folder is not at ${host}`)
    const listings = await atIndex<{ listings: ListingAnswer[] }>(index, `/v1/listings?folder=${seen.folder}`)
    const listing = listings?.listings.find((l) => l.listed && l.label === seen.label) ?? null
    const sent = new Map<string, number>()
    for (const g of Object.values(memory.greeted)) sent.set(g.sender, (sent.get(g.sender) ?? 0) + 1)
    // A test person whose profile the host does not hold (a step of the cast that failed for them) is passed over.
    let choice: ReturnType<typeof chooseSender>
    let speaking: Speaking | null = null
    for (;;) {
      choice = chooseSender(setup.people.filter((p) => !unstarted.has(p.id)), setup.placeOf, sent, profileId, seen.label, listing, folderOf)
      if (!choice || !setup.send) break
      try {
        speaking = await speakerOf(choice.sender.id, choice.label)
        break
      } catch (err) {
        if (!(err instanceof NotStarted)) throw err
        unstarted.add(choice.sender.id)
        log(`pass over ${choice.sender.id}: ${host} holds no ${choice.label} of theirs`)
      }
    }
    if (!choice) return skip(profileId, `no test person deals in ${seen.label}`)
    const greeting = `greet ${short(profileId)} ${seen.label} from ${choice.sender.id} (${choice.label}) about ${listing ? 'their listing' : "the sender's listing"}`
    if (!setup.send || !speaking) return would(greeting)

    const at = await startHostFor(speaking.me, { folder: seen.folder, hosts: folder.profile.hosts })
    memory.greeted[profileId] = {
      folder: seen.folder,
      label: seen.label,
      seen: seen.at,
      sender: choice.sender.id,
      senderLabel: choice.label,
      started: folder.profile.time,
      host: at,
      key: b64u.encode(randomBytes(32)),
      knock: null,
      // Signed once, now by the hosts' clock, and kept: the first message carries it however often it is sent.
      body: { ...choice.body, handshake: handshakeFrom(speaking.main, seen.folder, Date.now()) },
      start: 'sending',
    }
    delete memory.seen[profileId]
    save()
    log(greeting)
    await start(profileId)
  }

  // The first message, and its knocks: sent again from what the host holds until done.
  async function start(profileId: string): Promise<void> {
    const record = memory.greeted[profileId]!
    try {
      const { me } = await speakerOf(record.sender, record.senderLabel)
      const done = await paying(record.sender, (pieces, reach) => finishStart(me, { key: b64u.decode(record.key), host: record.host, other: record.folder }, record.body, pieces, reach))
      record.knock = done.conversation.knock
      succeeded(record, 'start')
      // How long from the profile's start, by the host's clock, to the message held there.
      const after = record.started === undefined ? '' : `, ${Math.round((Date.now() - record.started) / 1000)} s after its start`
      log(`greeted ${short(profileId)}${after}`)
    } catch (err) {
      failed(record, 'start', profileId, err)
    }
  }

  // A conversation the greeter started, read, and each reaction due made once: on their first
  // reply, the answer; once a handshake of theirs holds, the review, looked for again each time news
  // names the conversation, until one does.
  async function react(profileId: string, me: Speaker, seed: Uint8Array): Promise<void> {
    const record = memory.greeted[profileId]!
    const opened = await readConversation(me, { host: record.host, key: b64u.decode(record.key) })
    const replied = opened.messages.some((m) => m.folder === record.folder)
    const shook = opened.handshakes.length > 0

    if (replied && record.answer === undefined) {
      if (!setup.send) would(`answer ${short(profileId)} from ${record.sender}`)
      else {
        record.answer = 'sending'
        save()
      }
    }
    if (record.answer === 'sending') {
      try {
        // An answer sent already, whose outcome was lost: not sent again.
        const sent = opened.messages.some((m) => m.folder === me.folder && m.shown.text === ANSWER)
        if (!sent) await paying(record.sender, (pieces, reach) => writeMessage(me, opened, { text: ANSWER }, pieces, reach))
        succeeded(record, 'answer')
        log(`answered ${short(profileId)} from ${record.sender}`)
      } catch (err) {
        failed(record, 'answer', profileId, err)
      }
    }

    if (shook && record.review === undefined) {
      if (!setup.send) would(`review ${short(profileId)} by ${record.sender}`)
      else {
        record.review = 'sending'
        save()
      }
    }
    if (record.review === 'sending') {
      try {
        const held = await readFeedback(seed, record.senderLabel, [host])
        if (!held.reviews.some((r) => r.id === feedbackId(record.folder))) {
          const trusted = ((await atIndex<{ verifiers: Trusted[] }>(index, '/'))?.verifiers ?? []).map(({ key, name }) => ({ key, name }))
          const listing = await reviewListing(record, me.folder)
          // A review pays for itself from the stock (writePaid): only the stock is filled first.
          await topped(record.sender)
          const written = await writeReview({ seed, label: record.senderLabel, me, credits: setup.keeperOf(record.sender), trusted }, opened, { score: scoreFor(profileId), text: reviewText(record.senderLabel, profileId), ...(listing && { listing }) })
          if (!written.sent.took.includes(host)) throw new Error(`${host} did not take the review: ${JSON.stringify(written.sent.refused)}`)
        }
        succeeded(record, 'review')
        log(`reviewed ${short(profileId)} by ${record.sender}`)
      } catch (err) {
        failed(record, 'review', profileId, err)
      }
    }
  }

  // What the review names: the person's listing in that market, or else the test person's own, the
  // one the first message named where the person had none.
  async function reviewListing(record: Greeted, mine: string): Promise<{ folder: string; id: string } | null> {
    const theirs = await atIndex<{ listings: ListingAnswer[] }>(index, `/v1/listings?folder=${record.folder}`)
    const listed = theirs?.listings.find((l) => l.listed && l.label === record.label)
    if (listed) return { folder: listed.folder, id: listed.id }
    const own = byId.get(record.sender)?.listings.find((l) => l.label === record.senderLabel)
    return own ? { folder: mine, id: own.id } : null
  }

  const open = (r: Greeted) => r.start === 'done' && (r.answer === undefined || r.answer === 'sending' || r.review === undefined || r.review === 'sending')

  // Each sender's news: the conversations it started that have something new, or a step to go on with.
  async function follow(sender: string, senderLabel: string, ids: string[]): Promise<void> {
    const { me, seed } = await speakerOf(sender, senderLabel)
    const name = `${sender} ${senderLabel}`
    const fresh = await news(me, memory.news[name] ?? {})
    const due = ids.filter((id) => {
      const r = memory.greeted[id]!
      return (r.knock !== null && fresh.knocks.includes(r.knock)) || r.answer === 'sending' || r.review === 'sending'
    })
    let read = true
    for (const id of due) {
      try {
        await react(id, me, seed)
      } catch (err) {
        // Not read: the news is kept, to read it again next round.
        read = false
        log(`fail read ${short(id)}: ${(err as Error).message}`)
      }
    }
    if (read && !fresh.failed.length) {
      memory.news[name] = fresh.cursor
      save()
    }
  }

  async function round(): Promise<void> {
    await readLinks()
    for (const profileId of Object.keys(memory.seen)) {
      try {
        await consider(profileId)
      } catch (err) {
        const seen = memory.seen[profileId]
        if (!seen) continue
        seen.fails = (seen.fails ?? 0) + 1
        log(`fail look ${short(profileId)} (${seen.fails} in a row): ${(err as Error).message}`)
        if (seen.fails >= TRIES) skip(profileId, `looking at it failed ${TRIES} times in a row: ${(err as Error).message}`)
        else save()
      }
    }
    for (const [profileId, record] of Object.entries(memory.greeted)) if (record.start === 'sending') await start(profileId)
    const bySender = new Map<string, string[]>()
    for (const [profileId, record] of Object.entries(memory.greeted)) {
      if (!open(record)) continue
      const name = `${record.sender}\n${record.senderLabel}`
      bySender.set(name, [...(bySender.get(name) ?? []), profileId])
    }
    for (const [name, ids] of bySender) {
      const [sender, label] = name.split('\n') as [string, string]
      try {
        await follow(sender, label, ids)
      } catch (err) {
        log(`fail news ${sender}: ${(err as Error).message}`)
      }
    }
  }

  return { round, memory }
}

