// Reviews and reports in the inside (inside/feedback.ts, subject.ts), against hosts on loopback
// (test/host.ts): a review carrying a handshake that holds, written and read back, its subject named
// by profile id where a trusted verification proof backs it and by folder where none does; written
// again, it replaces; removed, it goes, and removing it again writes nothing. A person's first
// message from the app carries their handshake by itself (writeWithHandshake), a later one none, and a
// review of them carries it. Nothing written with no handshake. A review across two markets refused, a report across them written; a review from People
// refused in the format's words, a report from there written; a review about a role the shapes do not
// hold refused, a report about it written. Refused with nothing read: a score or words that cannot
// fit. Refused with nothing written: a listing in a third folder, the person's own profile, by folder
// and by profile id, one conversation's key with another's members. Where the other member's proofs
// cannot be read at any host asked, written about their folder; at one host of two, the proofs read
// there used. What the caller gave is copied
// before anything is read. A write tried again after a lost answer pays once. A giver who started the
// conversation, gave a handshake, then deleted the folder: a report about them written about the
// folder, carrying it, passing the format's check; a review too, its market from the profile entry the
// device kept, and refused where it kept none. Nothing written where the conversation's host does not answer. Removing what is not there
// sends nothing, and the Profiles folder holds none. Proofs are made with the verifiers package's own
// steps, under a key the test trusts. After each test, every profile entry the inside sent goes
// through the standard's own checks.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf, profileEntry, write } from '@foundationforest/hosts'
import { type MainKey, newSeed, profileId, profileIdNumber, verifierNumber } from '@foundationforest/keys'
import { VERIFICATION_VERSION, signPerson, verifierKey } from '@foundationforest/verifiers'

import {
  type Conversation,
  FeedbackRefused,
  NotTaken,
  type Reach,
  type Trusted,
  VERIFICATION,
  type Writing,
  balanceOf,
  feedbackId,
  giveHandshake,
  readConversation,
  readConversations,
  readFeedback,
  removeFeedback,
  startConversation,
  startFolder,
  writeEntries,
  writeReport,
  writeReview,
  writeWithHandshake,
} from '../inside/index.ts'
import { type Hosts, startHosts } from './host.ts'
import { checkEverySent, memoryKeeper, newMain, reachOf } from './world.ts'

// The package's own steps, which its index does not export, by path: to make a proof for any folder.
import { prove } from '../standard/verifiers/dist/proof.js'
import { madeForOf, secretNumber, signatureFor, verificationInput } from '../standard/verifiers/dist/verification.js'

const SETUP = new URL('../standard/verifiers/proof/verification/setup/', import.meta.url)
const FILES = { wasm: readFileSync(new URL('verification.wasm', SETUP)), zkey: readFileSync(new URL('verification.zkey', SETUP)) }
/** A verifier key the test makes, and the one the people here trust, by its name. */
const NAME = 'the test verifier'
const VERIFIER = verifierKey(crypto.getRandomValues(new Uint8Array(32)))
const TRUSTED: Trusted[] = [{ key: VERIFIER.key, name: NAME }]

const STUDENT = 'tutoring/student'
const TUTOR = 'tutoring/tutor'

let hosts: Hosts
let h1: string
let h2: string
before(async () => {
  hosts = await startHosts(2)
  ;[h1, h2] = hosts.origins as [string, string]
})
after(async () => {
  // The standard's proof check builds snarkjs's curve, and in Node its threads, and keeps them: ended here, so the process can end.
  await (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128?.terminate()
  await hosts.stop()
})
afterEach(checkEverySent)

type Profile = { seed: Uint8Array; main: MainKey; label: string; w: Writing }

/** `label`'s folder of `seed`, a new person's unless given, started at `at` with credits there, its app's key as a speaker, and a device of its own, which keeps credits. */
async function profile(label: string, seed = newSeed(), at = [h1]): Promise<Profile> {
  const main = await newMain(label, seed)
  await hosts.gift(folderIdOf(main.publicKey), 10, at)
  const started = await startFolder(main, label, { hosts: at })
  return { seed, main, label, w: { seed, label, me: { ...started.app, hosts: at }, credits: memoryKeeper(), trusted: TRUSTED } }
}

const folderOf = (p: Profile) => p.w.me.folder

/** A conversation `a` starts with `b`, at a host `b`'s folder names, with pieces at each host of either, `b` giving `a` its handshake unless told not to: the conversation as `a` holds it. */
async function deal(a: Profile, b: Profile, reach: Reach, handshake = true): Promise<Conversation> {
  const at = [...new Set([...a.w.me.hosts, ...b.w.me.hosts])]
  const pieces = Object.fromEntries(await Promise.all(at.map(async (h) => [h, await hosts.pieces(h, 3)] as const)))
  const { conversation } = await startConversation(a.w.me, { folder: folderOf(b), hosts: b.w.me.hosts }, { text: 'Thursday at 5?' }, pieces, reach)
  if (handshake) {
    const atB = (await readConversations(b.w.me, {}, reach)).conversations.find((c) => c.address === conversation.address)!
    await giveHandshake(b.w.me, b.main, atB, { text: 'Deal.' }, Object.fromEntries(await Promise.all(at.map(async (h) => [h, await hosts.pieces(h, 3)] as const))), reach)
  }
  return conversation
}

/**
 * A verification proof under the test's key, made with `prover`'s secret for `label`, for the folder
 * of `writer` and written there: a person's own proof where `prover` is the folder's, or, with
 * another person's secret, one naming that person's profile id. Gives the profile id it names.
 */
async function showProof(prover: Uint8Array, label: string, writer: MainKey): Promise<string> {
  const signature = signPerson(VERIFIER, { name: NAME, number: await verifierNumber(prover, NAME), facts: 0n })
  const id = await profileId(prover, label)
  const { input, publicNumbers } = verificationInput(await secretNumber(prover), await signatureFor(prover, signature), label, profileIdNumber(id), madeForOf(folderIdOf(writer.publicKey)))
  const body = { name: NAME, profileId: id, version: VERIFICATION_VERSION, proof: await prove(input, publicNumbers, FILES) }
  await writeEntries(writer, [{ path: `${VERIFICATION}/${VERIFIER.key}`, body }], [h1])
  return id
}

/** The entry writes in `sent`. */
const writes = (sent: ReturnType<typeof reachOf>['sent']) => sent.filter((r) => r.method === 'POST' && r.path === '/v1/entries')

/** A refusal saying `why`, in its words. */
const refused = (why: string | RegExp) => (err: unknown) => err instanceof FeedbackRefused && (typeof why === 'string' ? err.why === why : why.test(err.why))

/** The last message's handshake, as `p` reads the conversation now, with the members' entries it kept, so a member's folder gone does not erase what it wrote. */
const lastHandshake = async (p: Profile, conversation: Conversation, reach: Reach) =>
  (await readConversation(p.w.me, conversation, { kept: [...conversation.profiles.values()].filter((e) => e !== null) }, reach)).messages.at(-1)!.handshake

test('a review carrying a handshake that holds is written and read back, naming its subject by profile id where a trusted proof backs it and by folder where none does; written again, it replaces; removed, it goes', async () => {
  const { reach } = reachOf()
  const student = await profile(STUDENT)
  const verified = await profile(TUTOR)
  const plain = await profile(TUTOR)
  const id = await showProof(verified.seed, TUTOR, verified.main)
  const withVerified = await deal(student, verified, reach)
  const withPlain = await deal(student, plain, reach)

  const one = await writeReview(student.w, withVerified, { score: '9', text: 'On time, and clear.' }, reach)
  assert.deepEqual(one.subject, { profileId: id })
  assert.ok(one.handshake.holds)
  const two = await writeReview(student.w, withPlain, { score: '7.5', listing: { folder: folderOf(plain), id: 'maths-1' } }, reach)
  assert.deepEqual(two.subject, { folder: folderOf(plain) })

  const read = await readFeedback(student.seed, STUDENT, [h1], reach)
  const byFolder = (folder: string) => read.reviews.find((r) => r.folder === folder)
  assert.deepEqual(byFolder(folderOf(verified)), {
    id: feedbackId(folderOf(verified)),
    folder: folderOf(verified),
    body: { subject: { profileId: id }, score: '9', text: 'On time, and clear.', handshake: one.handshake.handshake },
    time: one.entries[0]!.fields.time,
    why: null,
  })
  assert.deepEqual(byFolder(folderOf(plain))?.body, { subject: { folder: folderOf(plain) }, listing: { folder: folderOf(plain), id: 'maths-1' }, score: '7.5', handshake: two.handshake.handshake })
  assert.deepEqual([read.reviews.length, read.reports, read.failed], [2, [], []])

  await writeReview(student.w, withVerified, { score: '10' }, reach)
  const again = await readFeedback(student.seed, STUDENT, [h1], reach)
  assert.equal(again.reviews.length, 2, 'one for each other folder')
  assert.deepEqual(again.reviews.find((r) => r.folder === folderOf(verified))?.body, { subject: { profileId: id }, score: '10', handshake: one.handshake.handshake })

  const removed = await removeFeedback(student.seed, student.w.credits, STUDENT, 'review', folderOf(plain), [h1], reach)
  assert.equal(removed.entries.length, 1)
  assert.deepEqual((await readFeedback(student.seed, STUDENT, [h1], reach)).reviews.map((r) => r.folder), [folderOf(verified)])
  assert.deepEqual((await removeFeedback(student.seed, student.w.credits, STUDENT, 'review', folderOf(plain), [h1], reach)).entries, [], 'removing it again writes nothing')
})

test('a person who answers from the app gives their handshake with their first message, so a review of them carries it and counts; their later message gives none', async () => {
  const { reach } = reachOf()
  const student = await profile(STUDENT)
  const tutor = await profile(TUTOR)
  const conversation = await deal(student, tutor, reach, false)
  const pieces = async () => ({ [h1]: await hosts.pieces(h1, 3) })
  // The student wrote first with no handshake, as an AI app writes: nothing to carry yet.
  await assert.rejects(writeReview(student.w, conversation, { score: '9' }, reach), refused('no handshake from them holds, and a review without one would not count'))

  const atTutor = (await readConversations(tutor.w.me, {}, reach)).conversations.find((c) => c.address === conversation.address)!
  const first = await writeWithHandshake(tutor.w.me, tutor.main, atTutor, { text: 'Deal.' }, await pieces(), reach)
  const later = await writeWithHandshake(tutor.w.me, tutor.main, atTutor, { text: 'See you Thursday.' }, await pieces(), reach)
  assert.deepEqual([first.handshake, later.handshake], [true, false], 'the first carries it; the later one, before the conversation is read again, does not')

  const read = await readConversation(student.w.me, conversation, {}, reach)
  const [deal1, deal2] = read.messages.slice(-2)
  assert.deepEqual([deal1!.shown.text, deal1!.handshake?.holds, deal2!.shown.text, deal2!.handshake], ['Deal.', true, 'See you Thursday.', undefined])
  const review = await writeReview(student.w, conversation, { score: '9', text: 'Clear and on time.' }, reach)
  assert.equal(review.handshake.handshake, (deal1!.handshake as { handshake: string }).handshake, 'the review carries the handshake the first message gave')
  const [written] = (await readFeedback(student.seed, STUDENT, [h1], reach)).reviews
  assert.equal((written!.body as { handshake?: string }).handshake, review.handshake.handshake)
  assert.equal(written!.why, null, 'it fits')

  // Read again by the tutor, with their own message there carrying one, a message gives none.
  const again = await readConversation(tutor.w.me, conversation, {}, reach)
  assert.equal((await writeWithHandshake(tutor.w.me, tutor.main, again, { text: 'Thanks.' }, await pieces(), reach)).handshake, false)
})

test('with no handshake from the other member that holds, nothing is written: it would not count', async () => {
  const { reach, sent } = reachOf()
  const student = await profile(STUDENT)
  const tutor = await profile(TUTOR)
  const conversation = await deal(student, tutor, reach, false)
  // The student's own handshake, given to the tutor, is never one the student carries.
  await giveHandshake(student.w.me, student.main, conversation, {}, Object.fromEntries(await Promise.all(student.w.me.hosts.map(async (h) => [h, await hosts.pieces(h, 3)] as const))), reach)
  const before = writes(sent).length
  await assert.rejects(writeReview(student.w, conversation, { score: '3' }, reach), refused('no handshake from them holds, and a review without one would not count'))
  await assert.rejects(writeReport(student.w, conversation, { text: 'Never came.' }, reach), refused('no handshake from them holds, and a report without one would not count'))
  assert.equal(writes(sent).length, before, 'nothing written')
  assert.deepEqual(await readFeedback(student.seed, STUDENT, [h1], reach), { reviews: [], reports: [], failed: [] })
})

test('a review needs both profiles in one market and a report neither: across two markets the review is refused and the report written; from People, a review is refused in the format’s words and a report written', async () => {
  const { reach } = reachOf()
  const student = await profile(STUDENT)
  const coach = await profile('sports-coaching/coach')
  const conversation = await deal(student, coach, reach)
  await assert.rejects(writeReview(student.w, conversation, { score: '8' }, reach), refused('a review needs both profiles in one market'))
  const report = await writeReport(student.w, conversation, { text: 'Not a coach.' }, reach)
  assert.deepEqual(report.subject, { folder: folderOf(coach) })

  const person = await profile('people')
  const fromPeople = await deal(person, coach, reach)
  await assert.rejects(writeReview(person.w, fromPeople, { score: '8' }, reach), refused(/^a review fits only in a market profile/))
  await writeReport(person.w, fromPeople, {}, reach)
  const read = await readFeedback(person.seed, 'people', [h1], reach)
  assert.deepEqual(
    read.reports.map((r) => [r.folder, r.why, Object.keys(r.body as object).sort()]),
    [[folderOf(coach), null, ['handshake', 'subject']]],
  )
})

test('refused with nothing written: a score or words that cannot fit, before anything is read; a listing in a third folder; and the person’s own profile, by folder and by profile id', async () => {
  const { reach, sent } = reachOf()
  const student = await profile(STUDENT)
  const tutor = await profile(TUTOR)
  const third = await profile(TUTOR)
  const conversation = await deal(student, tutor, reach)
  // Cheap checks first: no request at all, not even a read.
  const asked = sent.length
  await assert.rejects(writeReview(student.w, conversation, { score: '8', text: 'a'.repeat(501) }, reach), refused('text is at most 500 characters'))
  await assert.rejects(writeReport(student.w, conversation, { text: '😀'.repeat(501) }, reach), refused('text is at most 500 characters'))
  await assert.rejects(writeReview(student.w, conversation, { score: '10.5' }, reach), refused(/^score takes /))
  await assert.rejects(writeReview(student.w, conversation, { score: '8', listing: { folder: folderOf(third) } as never }, reach), refused(/^listing takes /))
  assert.equal(sent.length, asked, 'nothing read')
  const before = writes(sent).length
  await assert.rejects(writeReview(student.w, conversation, { score: '8', listing: { folder: folderOf(third), id: 'maths-1' } }, reach), refused("its listing is in neither this profile's folder nor the subject's"))
  assert.equal(writes(sent).length, before)
  // Five hundred characters, each two code units, and a listing of the writer's own: written.
  await writeReview(student.w, conversation, { score: '8', text: '😀'.repeat(500), listing: { folder: folderOf(student), id: 'maths-help' } }, reach)

  // The person's own tutor profile, in a conversation with their student profile.
  const mine = await profile(TUTOR, student.seed)
  const withMine = await deal(student, mine, reach)
  await assert.rejects(writeReview(student.w, withMine, { score: '10' }, reach), refused('a review is never about your own profile'))
  await assert.rejects(writeReport(student.w, withMine, {}, reach), refused('a report is never about your own profile'))

  // Another person's folder showing a proof made with this person's secret: their profile id is this person's own.
  const other = await profile(TUTOR)
  const id = await showProof(student.seed, TUTOR, other.main)
  const withOther = await deal(student, other, reach)
  const at = writes(sent).length
  await assert.rejects(writeReview(student.w, withOther, { score: '10' }, reach), refused('a review is never about your own profile'))
  await assert.rejects(writeReport(student.w, withOther, {}, reach), refused('a report is never about your own profile'))
  assert.equal(writes(sent).length, at)
  assert.equal(id, await profileId(student.seed, TUTOR))
})

test('a write tried again after its answer was lost pays once', async () => {
  const { reach } = reachOf()
  const student = await profile(STUDENT)
  const tutor = await profile(TUTOR)
  const conversation = await deal(student, tutor, reach)
  const start = await balanceOf(student.main, h1)
  let seen = 0
  const losing: Reach = {
    fetch: async (input, init) => {
      const res = await fetch(input, init)
      if (new URL(String(input instanceof Request ? input.url : input)).pathname === '/v1/entries' && init?.method === 'POST' && ++seen === 1) throw new TypeError('the answer was lost on the way')
      return res
    },
  }
  await assert.rejects(writeReview(student.w, conversation, { score: '9' }, losing), NotTaken)
  const paid = await balanceOf(student.main, h1)
  assert.ok(paid < start, 'the host took it, and its price')
  const again = await writeReview(student.w, conversation, { score: '9' }, reach)
  assert.deepEqual(again.entries, [], 'every host holds it already: not sent again')
  assert.equal(await balanceOf(student.main, h1), paid, 'paid once')
  assert.equal((await readFeedback(student.seed, STUDENT, [h1], reach)).reviews.length, 1)
})

test('a giver who started the conversation, gave a handshake, then deleted the folder: a report about them is written about the folder, carrying it, and passes the format’s check; a review too, its market from the entry the device kept, and refused with none kept', async () => {
  const { reach } = reachOf()
  const student = await profile(STUDENT)
  const tutor = await profile(TUTOR)
  // The tutor starts the conversation and gives the handshake in it: the conversation as the student holds it.
  await deal(tutor, student, reach, false)
  const [atTutor] = (await readConversations(tutor.w.me, {}, reach)).conversations
  await giveHandshake(tutor.w.me, tutor.main, atTutor!, { text: 'Deal.' }, { [h1]: await hosts.pieces(h1, 3) }, reach)
  const [conversation] = (await readConversations(student.w.me, {}, reach)).conversations
  const given = await lastHandshake(student, conversation!, reach)
  assert.ok(given?.holds)

  // The tutor's folder leaves h1, its only host: a delete at profile, which h1 keeps. Its start no longer counts.
  const [left] = await write([h1], [profileEntry(tutor.main, null, Date.now())])
  assert.ok(left!.results[0]?.ok)
  assert.deepEqual((await readConversations(student.w.me, {}, reach)).conversations, [], 'nothing of it shown')

  // A device that kept nothing: the report, as nothing in it needs their folder.
  const keptNothing = { ...conversation!, profiles: new Map() }
  const written = await writeReport(student.w, keptNothing, { text: 'Took the money and left.' }, reach)
  assert.deepEqual([written.subject, written.handshake], [{ folder: folderOf(tutor) }, given])
  await assert.rejects(writeReview(student.w, keptNothing, { score: '2' }, reach), refused('their profile states no label, so its market is not known'))
  // An entry kept under their folder that is not their folder's, the student's own, in the same market: no label from it.
  const mine = conversation!.profiles.get(folderOf(student))
  assert.ok(mine)
  await assert.rejects(writeReview(student.w, { ...conversation!, profiles: new Map([[folderOf(tutor), mine]]) }, { score: '2' }, reach), refused('their profile states no label, so its market is not known'))
  // A device that kept their entry, which states the label their main key was made from: the review too.
  assert.deepEqual((await writeReview(student.w, conversation!, { score: '2' }, reach)).subject, { folder: folderOf(tutor) })
  const { reviews, reports } = await readFeedback(student.seed, STUDENT, [h1], reach)
  const subject = { folder: folderOf(tutor) }
  assert.deepEqual(
    [...reports, ...reviews].map((r) => [r.folder, r.why, r.body]),
    [
      [folderOf(tutor), null, { subject, text: 'Took the money and left.', handshake: given!.handshake }],
      [folderOf(tutor), null, { subject, score: '2', handshake: given!.handshake }],
    ],
    'read back, each passes the format’s check',
  )
})

test('where the conversation’s host does not answer, no handshake is read now, and nothing is written', async () => {
  const { reach, sent, down } = reachOf()
  // The student's folder is at both hosts and the tutor's at h2 alone, so the conversation is at h2, and the student's own entry still reads at h1.
  const student = await profile(STUDENT, newSeed(), [h1, h2])
  const tutor = await profile(TUTOR, newSeed(), [h2])
  const conversation = await deal(student, tutor, reach)
  assert.equal(conversation.host, h2)
  assert.ok((await lastHandshake(student, conversation, reach))?.holds)

  down.add(h2)
  const before = writes(sent).length
  // The read's own error, as reading the conversation gives it: no refusal is made up for it.
  await assert.rejects(writeReport(student.w, conversation, {}, reach), (err: unknown) => err instanceof TypeError && err.message === `${h2} does not answer`)
  assert.equal(writes(sent).length, before, 'nothing written')
})

test('the subject is the other member of the conversation read now: one conversation’s key with another’s members is refused, nothing written', async () => {
  const { reach, sent } = reachOf()
  const student = await profile(STUDENT)
  const tutor = await profile(TUTOR)
  const other = await profile(TUTOR)
  const withTutor = await deal(student, tutor, reach)
  const withOther = await deal(student, other, reach)
  const before = writes(sent).length
  const mixed: Conversation = { ...withTutor, members: withOther.members }
  await assert.rejects(writeReview(student.w, mixed, { score: '2' }, reach), refused('its key reads a conversation with other members than the ones given'))
  await assert.rejects(writeReport(student.w, mixed, {}, reach), refused('its key reads a conversation with other members than the ones given'))
  assert.equal(writes(sent).length, before)
})

test('where their proofs cannot be read at any host asked, the subject is their folder; where one host of two answers, the profile id a proof there names', async () => {
  const { reach } = reachOf()
  const student = await profile(STUDENT, newSeed(), [h1, h2])
  const tutor = await profile(TUTOR, newSeed(), [h1, h2])
  const conversation = await deal(student, tutor, reach)
  const id = await showProof(tutor.seed, TUTOR, tutor.main)
  // The conversation and the tutor's entry read; the tutor's proofs, asked for by path, not at the hosts in `down`.
  const proofsDown = (down: readonly string[]): Reach => ({
    fetch: (input, init) => {
      const url = input instanceof Request ? input.url : String(input)
      const body = typeof init?.body === 'string' ? init.body : ''
      const proofs = body.includes(folderOf(tutor)) && body.includes(`"${VERIFICATION}"`)
      return proofs && down.some((h) => url.startsWith(`${h}/`)) ? Promise.reject(new TypeError('the proofs do not answer')) : reach.fetch!(input, init)
    },
  })
  assert.deepEqual((await writeReview(student.w, conversation, { score: '9' }, proofsDown([h1, h2]))).subject, { folder: folderOf(tutor) })
  assert.deepEqual((await writeReport(student.w, conversation, {}, proofsDown([h1, h2]))).subject, { folder: folderOf(tutor) })
  assert.deepEqual((await writeReview(student.w, conversation, { score: '9' }, proofsDown([h2]))).subject, { profileId: id }, 'the proofs read at h1')
})

test('a review needs both labels to be roles the shapes hold in that market: a role the shapes do not hold is refused, and a report about it written', async () => {
  const { reach } = reachOf()
  const student = await profile(STUDENT)
  const retired = await profile('tutoring/retired')
  const conversation = await deal(student, retired, reach)
  await assert.rejects(
    writeReview(student.w, conversation, { score: '7' }, reach),
    refused("the other profile's label does not fit (retired is not a role in tutoring: its roles are tutor, student)"),
  )
  assert.deepEqual((await writeReport(student.w, conversation, { text: 'Not a tutor.' }, reach)).subject, { folder: folderOf(retired) })
})

test('what the caller gave is copied before anything is read: a listing changed after the call is not what is written', async () => {
  const { reach } = reachOf()
  const student = await profile(STUDENT)
  const tutor = await profile(TUTOR)
  const third = await profile(TUTOR)
  const conversation = await deal(student, tutor, reach)
  const listing = { folder: folderOf(student), id: 'maths-help' }
  const fields = { score: '8', text: 'Clear.', listing }
  const writing = writeReview(student.w, conversation, fields, reach)
  listing.folder = folderOf(third)
  fields.text = 'Changed.'
  await writing
  const [review] = (await readFeedback(student.seed, STUDENT, [h1], reach)).reviews
  assert.deepEqual([(review!.body as { listing: unknown }).listing, (review!.body as { text: unknown }).text], [{ folder: folderOf(student), id: 'maths-help' }, 'Clear.'])
})

test('removing what is not there sends nothing; the Profiles folder holds none to remove', async () => {
  const { reach, sent } = reachOf()
  const student = await profile(STUDENT)
  const tutor = await profile(TUTOR)
  const before = writes(sent).length
  const removed = await removeFeedback(student.seed, student.w.credits, STUDENT, 'review', folderOf(tutor), [h1], reach)
  assert.deepEqual([removed.entries, writes(sent).length], [[], before])
  await assert.rejects(removeFeedback(student.seed, student.w.credits, '', 'report', folderOf(tutor), [h1], reach), refused('the Profiles folder holds no report'))
  assert.equal(writes(sent).length, before)
})
