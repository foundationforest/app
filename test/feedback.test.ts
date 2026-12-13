// Reviews and reports in the inside (inside/feedback.ts, subject.ts), against hosts on loopback
// (test/host.ts): a review carrying a handshake that holds,
// written and read back, its subject named by profile id where a trusted verification proof backs it
// and by folder where none does; written again, it replaces; removed, it goes, and removing it again
// writes nothing. Nothing written with no handshake. A review across two markets refused, a report
// across them written; a review from People refused in the format's words, a report from there
// written. Refused before anything is sent: a listing in a third folder, words too long, a score the
// format does not take, and the person's own profile, by folder and by profile id. A write tried again
// after a lost answer pays once. A handshake whose giver then deleted the folder no longer holds, so
// nothing is written; nor where the conversation's host does not answer. Proofs are made with the verifiers package's own steps, under a key the test trusts. After
// each test, every profile entry the inside sent goes through the standard's own checks.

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
    await giveHandshake(b.w.me, atB, { text: 'Deal.' }, {}, reach)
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

test('with no handshake from the other member that holds, nothing is written: it would not count', async () => {
  const { reach, sent } = reachOf()
  const student = await profile(STUDENT)
  const tutor = await profile(TUTOR)
  const conversation = await deal(student, tutor, reach, false)
  // The student's own handshake, given to the tutor, is never one the student carries.
  await giveHandshake(student.w.me, conversation, {}, {}, reach)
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

test('refused before anything is sent: a listing in a third folder, words past 500 characters, a score the format does not take, and the person’s own profile, by folder and by profile id', async () => {
  const { reach, sent } = reachOf()
  const student = await profile(STUDENT)
  const tutor = await profile(TUTOR)
  const third = await profile(TUTOR)
  const conversation = await deal(student, tutor, reach)
  const before = writes(sent).length
  await assert.rejects(writeReview(student.w, conversation, { score: '8', listing: { folder: folderOf(third), id: 'maths-1' } }, reach), refused("its listing is in neither this profile's folder nor the subject's"))
  await assert.rejects(writeReview(student.w, conversation, { score: '8', text: 'a'.repeat(501) }, reach), refused('text is at most 500 characters'))
  await assert.rejects(writeReport(student.w, conversation, { text: '😀'.repeat(501) }, reach), refused('text is at most 500 characters'))
  await assert.rejects(writeReview(student.w, conversation, { score: '10.5' }, reach), refused(/^score takes /))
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

test('a handshake whose giver then deleted the folder no longer holds, so nothing is written about them', async () => {
  const { reach, sent } = reachOf()
  const student = await profile(STUDENT)
  const tutor = await profile(TUTOR)
  const conversation = await deal(student, tutor, reach)
  assert.ok((await lastHandshake(student, conversation, reach))?.holds)

  // The tutor's folder leaves h1, its only host: a delete at profile, which h1 keeps.
  const [left] = await write([h1], [profileEntry(tutor.main, null, Date.now())])
  assert.ok(left!.results[0]?.ok)
  assert.deepEqual(await lastHandshake(student, conversation, reach), { holds: false, why: "the giver's folder is deleted" })
  const before = writes(sent).length
  await assert.rejects(writeReport(student.w, conversation, { text: 'Took the money and left.' }, reach), refused('no handshake from them holds, and a report without one would not count'))
  assert.equal(writes(sent).length, before, 'nothing written')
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
