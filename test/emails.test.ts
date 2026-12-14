// Morning emails (inside/emails.ts) against the notify service and the host, both on loopback: the
// host pings the service's stand-in push endpoint when a folder has news, and the service's morning
// round sends through its own stand-in for Resend (test/notify.ts). A person turns emails on, presses
// the button in the link, and another profile writes to theirs; what the morning brings follows from
// what was read. The AI app's side, through the connector, is in messages.test.ts.

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf } from '@foundationforest/hosts'
import { mainKey, newSeed } from '@foundationforest/keys'

import {
  EmailsOn,
  type Listed,
  NotAsked,
  NotTaken,
  type Reach,
  type Speaker,
  closeFolder,
  emailsClosed,
  emailsState,
  givePushAddresses,
  news,
  readConversations,
  readEmails,
  seenBy,
  startConversation,
  startFolder,
  turnOffEmails,
  turnOnEmails,
  writeMessage,
  writeStarted,
  writerAt,
} from '../inside/index.ts'
import { readEmail } from '../inside/notify.ts'
import { type Hosts, startHosts } from './host.ts'
import { NOTIFY_ORIGIN, type NotifyRun, ZONE, startNotify } from './notify.ts'
import { checkEverySent, newMain, reachOf } from './world.ts'

let notify: NotifyRun
let hosts: Hosts
let host: string
let bea: Speaker

/** A new email each time: the service sends a link to an email at most once a day. */
let emails = 0
const newEmail = () => `person${++emails}@example.com`

/** A profile `label` of `seed`, its folder started at the host with credits to write. */
async function startProfile(seed: Uint8Array, label: string): Promise<Listed> {
  const main = await newMain(label, seed)
  await hosts.gift(folderIdOf(main.publicKey), 10)
  await startFolder(main, label, { hosts: [host] }, reachOf().reach)
  return { label, hosts: [host] }
}

/** A person: their Profiles folder and a profile for each of `labels` started, listed as started, and an email of their own. */
async function person(labels = ['market/ana']) {
  const seed = newSeed()
  const folders: Listed[] = []
  await startProfile(seed, '')
  for (const label of labels) folders.push(await startProfile(seed, label))
  await writeStarted(seed, folders, [host], reachOf().reach)
  const folderOf = async (label: string) => folderIdOf((await mainKey(seed, label)).publicKey)
  /** Morning emails turned on for every folder started, the email's link pressed: the push address each got, by label. */
  const turnOn = async (reach: Reach = reachOf().reach) => {
    const on = await turnOnEmails(seed, { service: notify.url, email, zone: ZONE, lang: 'en', folders }, [host], reach)
    assert.equal(on.state.state, 'waiting')
    assert.deepEqual(on.given, { given: labels, failed: [] })
    assert.equal(await notify.press(email), 200)
    return await addresses()
  }
  const addresses = async () => new Map((await readEmails(seed, [host])).emails?.addresses.map((a) => [a.label, a.address]) ?? [])
  const email = newEmail()
  return { seed, folders, email, folderOf, turnOn, addresses, me: async (label: string): Promise<Speaker> => ({ ...(await writerAt(await mainKey(seed, label), host)), hosts: [host] }) }
}

/** A conversation Bea starts with the profile whose folder is `to`, paid with pieces bought here. */
async function knock(to: string, text = 'Is the flat free?') {
  return startConversation(bea, { folder: to, hosts: [host] }, { text }, { [host]: await hosts.pieces(host, 4) }, reachOf().reach)
}

/** A reach that keeps each request whole, its origin and the rest as text: path, headers and body, so a test can say what each side was told. */
function watched() {
  const { reach } = reachOf()
  const sent: Array<{ origin: string; text: string }> = []
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const asked = new Request(input, init)
    const url = new URL(asked.url)
    const body = asked.body ? new TextDecoder().decode(await asked.arrayBuffer()) : ''
    sent.push({ origin: url.origin, text: `${url.pathname}${url.search} ${JSON.stringify([...asked.headers])} ${body}` })
    return reach.fetch!(input, init)
  }
  return { sent, reach: { ...reach, fetch } }
}

before(async () => {
  notify = await startNotify()
  hosts = await startHosts(1, [], [], undefined, notify.pushes)
  host = hosts.origins[0]!
  const seed = newSeed()
  await startProfile(seed, 'market/bea')
  bea = { ...(await writerAt(await mainKey(seed, 'market/bea'), host)), hosts: [host] }
})
after(async () => {
  await hosts.stop()
  await notify.stop()
})
afterEach(checkEverySent)

test('turned on: one link, and once it is pressed each started profile’s push address is registered at its host; a knock pings it, the morning round sends one email, and the next morning, with no news, none', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const w = watched()
  const on = await turnOnEmails(p.seed, { service: notify.url, email: p.email, zone: ZONE, lang: 'en', folders: p.folders }, [host], w.reach)
  assert.equal(on.state.state, 'waiting', 'waiting for the link')
  assert.deepEqual(on.given, { given: ['market/ana'], failed: [] })
  await notify.idle()
  assert.equal(notify.confirmations(p.email).length, 1)
  assert.equal((await emailsState(p.seed, [host], w.reach)).state, 'waiting')
  assert.equal(await notify.press(p.email), 200)
  assert.equal((await emailsState(p.seed, [host], w.reach)).state, 'on')

  const address = (await p.addresses()).get('market/ana')!
  assert.deepEqual(hosts.pushesOf(ana), [`${NOTIFY_ORIGIN}/p/${address}`], 'one endpoint, for this folder alone')
  await notify.morning()
  assert.equal(notify.news(p.email).length, 0, 'no news, no email')

  await knock(ana)
  await notify.pinged(address, 1)
  assert.deepEqual(notify.pingsTo(address).map((p) => p.status), [201])
  await notify.morning()
  assert.equal(notify.news(p.email).length, 1, 'one email')
  await notify.morning()
  assert.equal(notify.news(p.email).length, 1, 'news is cleared once sent')

  // What each side was told: the service no folder id, the host neither the email nor its secret.
  const { emails } = await readEmails(p.seed, [host])
  const folders = [ana, await p.folderOf('')]
  const toNotify = w.sent.filter((s) => s.origin === notify.url)
  const toHost = w.sent.filter((s) => s.origin === host)
  assert.ok(toNotify.length >= 3 && toHost.length >= 3)
  for (const s of toNotify) for (const f of folders) assert.ok(!s.text.includes(f), `${s.text.slice(0, 40)} names a folder id`)
  for (const s of toHost) for (const secret of [p.email, emails!.secret]) assert.ok(!s.text.includes(secret), `${s.text.slice(0, 40)} holds the email or its secret`)
})

test('the same, read in the app before the morning: its news cleared, and no email', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const address = (await p.turnOn()).get('market/ana')!
  await knock(ana)
  await notify.pinged(address, 1)
  const read = await readConversations(await p.me('market/ana'), {}, reachOf().reach)
  assert.equal(read.conversations.length, 1)
  await seenBy((await readEmails(p.seed, [host])).emails, 'market/ana', reachOf().reach)
  await notify.morning()
  assert.equal(notify.news(p.email).length, 0)
})

test('a profile writes a message and reads nothing after: the morning round sends it no email, and the other member still gets theirs', async () => {
  const { reach } = reachOf()
  const ana = await person(['market/ana'])
  const cal = await person(['market/cal'])
  const anaAddress = (await ana.turnOn()).get('market/ana')!
  const calAddress = (await cal.turnOn()).get('market/cal')!
  const anaMe = await ana.me('market/ana')
  const calMe = await cal.me('market/cal')
  await startConversation(calMe, { folder: anaMe.folder, hosts: [host] }, { text: 'Is the flat free?' }, { [host]: await hosts.pieces(host, 4) }, reach)
  await notify.pinged(anaAddress, 1)
  await notify.pinged(calAddress, 1)
  await notify.morning()
  const anaBefore = notify.news(ana.email).length
  const calBefore = notify.news(cal.email).length
  assert.equal(anaBefore, 1, 'the knock was news to Ana')

  const { cursor } = await news(anaMe, {}, reach)
  const [c] = (await readConversations(anaMe, {}, reach)).conversations
  const written = await writeMessage(anaMe, c!, { text: 'Yes, from Monday.' }, {}, reach)
  assert.deepEqual(
    written.flags.map((f) => [f.folder, f.ok]),
    [[calMe.folder, true]],
    'the other member flagged, not the writer',
  )
  assert.deepEqual((await news(anaMe, cursor, reach)).knocks, [], 'nothing new in her own folder, so nothing for her host to ping')
  await notify.pinged(calAddress, 2)
  await notify.morning()
  assert.equal(notify.news(ana.email).length, anaBefore, 'her own message: no email')
  assert.equal(notify.news(cal.email).length, calBefore + 1, 'the other member gets theirs')
  assert.equal(notify.pingsTo(anaAddress).length, 1, 'her folder pinged once, for the knock')
})

test('a second device with the same seed finds emails on, from the Profiles folder alone, and cannot turn them on twice', async () => {
  const p = await person()
  await p.turnOn()
  const there = await emailsState(p.seed, [host], reachOf().reach)
  assert.equal(there.state, 'on')
  assert.equal(there.emails!.email, p.email)
  assert.deepEqual(there.emails!.addresses.map((a) => [a.label, a.hosts]), [['market/ana', [host]]])
  await assert.rejects(turnOnEmails(p.seed, { service: notify.url, email: newEmail(), zone: ZONE, lang: 'en', folders: p.folders }, [host], reachOf().reach), EmailsOn)
})

test('turned off: the email gone at the service, the push address at the host, the entry from the Profiles folder; a later ping answers 410, and a knock pings nothing', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const address = (await p.turnOn()).get('market/ana')!
  assert.deepEqual(await turnOffEmails(p.seed, [host], reachOf().reach), { removed: true, kept: [] })
  assert.equal((await readEmails(p.seed, [host])).emails, null)
  assert.deepEqual(await emailsState(p.seed, [host], reachOf().reach), { state: 'off', emails: null })
  assert.deepEqual(hosts.pushesOf(ana), [])
  assert.equal(await notify.ping(address), 410)
  await knock(ana)
  await new Promise((done) => setTimeout(done, 1_000))
  assert.deepEqual(notify.pingsTo(address).map((p) => p.status), [410], 'only the test’s own ping')
  await notify.morning()
  assert.equal(notify.news(p.email).length, 0)
  assert.deepEqual(await turnOffEmails(p.seed, [host], reachOf().reach), { removed: false, kept: [] }, 'nothing left to turn off')
})

test('turned on again the day it was turned off: the service sends no second link, so NotAsked, the emails kept as off; turning off then drops them', async () => {
  const p = await person()
  await p.turnOn()
  await turnOffEmails(p.seed, [host], reachOf().reach)
  await assert.rejects(turnOnEmails(p.seed, { service: notify.url, email: p.email, zone: ZONE, lang: 'en', folders: p.folders }, [host], reachOf().reach), NotAsked)
  const kept = await emailsState(p.seed, [host], reachOf().reach)
  assert.equal(kept.state, 'off')
  assert.equal(kept.emails?.email, p.email, 'kept, so the next try or turning off finds it')
  assert.equal(notify.confirmations(p.email).length, 1)
  assert.deepEqual(await turnOffEmails(p.seed, [host], reachOf().reach), { removed: false, kept: [] })
  assert.equal((await readEmails(p.seed, [host])).emails, null)
})

test('a profile started later gets its push address then; once its folder is closed, the host drops it and the service deletes it', async () => {
  const p = await person()
  const before = await p.turnOn()
  const eva = await startProfile(p.seed, 'market/eva')
  await writeStarted(p.seed, [...p.folders, eva], [host], reachOf().reach)
  assert.deepEqual(await givePushAddresses(p.seed, [...p.folders, eva], [host], reachOf().reach), { given: ['market/eva'], failed: [] })
  assert.deepEqual(await givePushAddresses(p.seed, [...p.folders, eva], [host], reachOf().reach), { given: [], failed: [] }, 'one each, never two')
  const now = await p.addresses()
  assert.equal(now.get('market/ana'), before.get('market/ana'))
  const address = now.get('market/eva')!
  const folder = await p.folderOf('market/eva')
  await knock(folder)
  await notify.pinged(address, 1)
  const { emails } = await readEmails(p.seed, [host])
  assert.equal((await readEmail(notify.url, emails!.secret))?.addresses, 2)

  await closeFolder(await mainKey(p.seed, 'market/eva'), [host], reachOf().reach)
  assert.deepEqual(hosts.pushesOf(folder), [], 'the key that registered it is no longer listed')
  assert.equal(await emailsClosed(p.seed, 'market/eva', [host], reachOf().reach), true)
  assert.deepEqual([...(await p.addresses()).keys()], ['market/ana'])
  assert.equal((await readEmail(notify.url, emails!.secret))?.addresses, 1)
  assert.equal(await notify.ping(address), 410)
  assert.equal(await emailsClosed(p.seed, 'market/eva', [host], reachOf().reach), false, 'nothing kept for it now')
})

test('turned on, the host gone quiet once the link was asked for: nothing is thrown as if nothing had been written. What was done is given, the emails kept and waiting for the link, and each profile with no push address yet, with why; it gets one at the next giving', async () => {
  const p = await person()
  const { reach } = reachOf()
  let quiet = false
  const through: Reach = {
    fetch: async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      if (quiet && url.origin === host) throw new TypeError(`${url.origin} does not answer`)
      const res = await reach.fetch!(input, init)
      if (url.origin === notify.url && url.pathname === '/v1/emails' && init?.method === 'POST') quiet = true
      return res
    },
  }
  const on = await turnOnEmails(p.seed, { service: notify.url, email: p.email, zone: ZONE, lang: 'en', folders: p.folders }, [host], through)
  assert.equal(on.state.state, 'waiting', 'done: the emails kept, the link asked for')
  assert.deepEqual(on.given.given, [])
  assert.deepEqual(on.given.failed.map((f) => f.label), ['market/ana'], 'not done: its push address')
  assert.match(on.given.failed[0]!.error, /did not answer$/)
  assert.doesNotMatch(on.given.failed[0]!.error, /Nothing was written/)
  await notify.idle()
  assert.equal(notify.confirmations(p.email).length, 1, 'the link went')
  assert.equal((await readEmails(p.seed, [host])).emails?.email, p.email, 'and the Profiles folder keeps the emails')

  quiet = false
  assert.deepEqual(await givePushAddresses(p.seed, p.folders, [host], reach), { given: ['market/ana'], failed: [] })
})

test('a lost answer on keeping new push addresses leaves them at the service: the host holds the entry that lists them, and the profile’s address still reaches its email. Where the host said no, they are deleted there again, and given anew later', async () => {
  const p = await person(['market/ana', 'market/dan'])
  const [ana, dan] = p.folders as [Listed, Listed]
  // Morning emails on, with no profile given an address yet.
  await turnOnEmails(p.seed, { service: notify.url, email: p.email, zone: ZONE, lang: 'en', folders: [] }, [host], reachOf().reach)
  assert.equal(await notify.press(p.email), 200)

  // The host takes the entry that lists Ana's new address, and its answer is lost on the way.
  const { reach } = reachOf()
  const lossy: Reach = {
    fetch: async (input, init) => {
      const res = await reach.fetch!(input, init)
      if (new URL(input instanceof Request ? input.url : String(input)).pathname === '/v1/entries' && init?.method === 'POST') throw new TypeError('the answer was lost on the way')
      return res
    },
  }
  await assert.rejects(givePushAddresses(p.seed, [ana], [host], lossy), (err) => err instanceof NotTaken && !err.known)
  const address = (await p.addresses()).get('market/ana')!
  assert.ok(address, 'the Profiles folder lists the address')
  assert.deepEqual(hosts.pushesOf(await p.folderOf('market/ana')), [`${NOTIFY_ORIGIN}/p/${address}`])
  await knock(await p.folderOf('market/ana'))
  await notify.pinged(address, 1)
  assert.deepEqual(notify.pingsTo(address).map((ping) => ping.status), [201], 'the service still holds it: the ping lands')
  await notify.morning()
  assert.equal(notify.news(p.email).length, 1, 'and the morning email comes')
  assert.deepEqual(await givePushAddresses(p.seed, [ana], [host], reach), { given: [], failed: [] }, 'it has its address: none made again')

  // The host says no to the entry that would list Dan's: its address is deleted at the service again.
  const profiles = folderIdOf((await mainKey(p.seed, '')).publicKey)
  hosts.empty(profiles)
  const made: string[] = []
  const noting: Reach = {
    fetch: async (input, init) => {
      const res = await reach.fetch!(input, init)
      const url = new URL(input instanceof Request ? input.url : String(input))
      if (url.origin === notify.url && url.pathname === '/v1/addresses' && init?.method === 'POST') made.push(((await res.clone().json()) as { address: string }).address)
      return res
    },
  }
  await assert.rejects(givePushAddresses(p.seed, [dan], [host], noting), (err) => err instanceof NotTaken && err.known)
  assert.equal(made.length, 1)
  assert.equal(await notify.ping(made[0]!), 410, 'deleted at the service: no entry lists it')
  assert.equal((await p.addresses()).get('market/dan'), undefined)
  await hosts.gift(profiles, 10)
  assert.deepEqual(await givePushAddresses(p.seed, [dan], [host], reach), { given: ['market/dan'], failed: [] }, 'given anew')
})
