// Connections between two People profiles, against services' own verifier and host (world.ts): a
// connect message from People to People, with a name proof made on the device when the person holds
// an ID stamp with a name, else the name they type; one received, checked, and kept in the inbox
// until the person sends theirs; once each has sent one, each one's connection written, at once for
// the second, after the next unlock for the first; the proven name kept beside the person's own,
// never in its place, the typed one as theirs where they gave none; one that does not check counting
// for nothing; and removed at any time. Nothing public before both: the connect messages' dates are
// kept in the Profiles folder, never in People.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'

import { liveContent, signMessage } from '@foundationforest/folders'
import { inboxEntryOf } from '@foundationforest/folders/locked'
import { mainKey, newSeed, openingHalf } from '@foundationforest/keys'

import { inboxPayment } from '../services/host/client/client.ts'
import { doc, passed, passedId } from '../services/verifier/test/fakes.ts'
import * as device from '../src/device.ts'
import { CONNECTS_PATH, type Checks, connectPeople, keepPeopleConnections, peopleStanding, receivedConnects, removePeopleConnection } from '../src/flows/people-connect.ts'
import { NAME_FACTS, nameStamp } from '../src/flows/name-proof.ts'
import { NAMES_PATH, provenIn, saveName } from '../src/flows/names.ts'
import { makeProfile } from '../src/flows/profile.ts'
import { openProfiles } from '../src/flows/profiles.ts'
import { makePeople, personOf } from '../src/flows/trust.ts'
import { advance, ask, finish, open, pay, stampNumberAt } from '../src/flows/verify.ts'
import { CONNECT_BODY, PEOPLE, markets } from '../src/markets.ts'
import { leaveAll, readView } from '../src/services/host.ts'
import { Said } from '../src/words.ts'
import { OFFERS, REQUESTS } from './labels.ts'
import { type World, checkHere, checkNameHere, freshDevice, proveHere, proveNameHere, verifiedWith, world } from './world.ts'

let w: World
beforeAll(async () => void (w = await world()))
afterAll(() => w?.close())
beforeEach(() => {
  freshDevice()
  w.decideAll('approved')
})

const checks: Checks = { check: checkHere, checkName: checkNameHere }
const DAY = 86_400_000

type Person = { seed: Uint8Array; id: string; people: string; last: string }

/** A person with a market profile and People, as the background makes it, here with no index: verified by the face check, and by the ID check too with `id`. */
async function personWith(id: boolean): Promise<Person> {
  const last = `Lovelace${crypto.randomUUID().slice(0, 8)}`
  const p = { seed: newSeed(), id: `passkey-${crypto.randomUUID()}` }
  await open(w, p.id, () => stampNumberAt(w, p.seed))
  w.faceCheck.set(device.under()!.session!, passed(last))
  const step = await ask(w, p.id, await stampNumberAt(w, p.seed))
  if (step.at !== 'signed') throw new Error(`not signed: ${step.at}`)
  await finish(w, p.id, p.seed, step.stamps, proveHere)
  await makeProfile(w, p.seed, id ? OFFERS : REQUESTS, proveHere)
  if (id) {
    await pay(w, p.id, await stampNumberAt(w, p.seed))
    w.payments!.pay(device.under()!.payment!)
    await open(w, p.id, () => stampNumberAt(w, p.seed))
    w.idCheck.set(device.under()!.session!, passedId(last, doc(last)))
    if ((await advance(w, p.id, p.seed, proveHere)) !== null) throw new Error('the ID check did not finish')
  }
  await makePeople(w, p.seed, (await personOf(w, p.seed))!, { circuit: 'reports', index: 'StandInIndexAddress', time: 1 }, proveHere)
  return { ...p, people: (await mainKey(p.seed, PEOPLE)).address, last }
}

/** What a folder holds now: its paths. */
const pathsIn = async (address: string) => [...liveContent(await readView(w.host, address))].map(([path]) => path).sort()

/** The person's connections in People: each one's body. */
const connectionsOf = async (p: Person) => [...liveContent(await readView(w.host, p.people))].filter(([path]) => path.startsWith('connection/')).map(([, { entry: e }]) => e.body)

/** A connect message from `from`'s People to `to`'s, its body as given, dated `time`: as another app sends one. */
async function sendAs(from: Person, to: Person, body: Record<string, unknown>, time = Date.now()) {
  const main = await mainKey(from.seed, PEOPLE)
  const message = signMessage(main, to.people, { ...CONNECT_BODY, ...body }, time)
  const theirs = (await readView(w.host, to.people)).current.get('profile')!.entry.body
  await leaveAll(w.host, [await inboxEntryOf(message, theirs)], inboxPayment(main))
}

describe('connecting two People profiles', () => {
  test('one with an ID check, one without: each sends one; the second writes its connection at once, the first after its next unlock; the name arrives checked, beside the name given', async () => {
    const ada = await personWith(true)
    const bo = await personWith(false)
    const adaFolder = (await openProfiles(ada.seed, w.host)).stamps
    expect((await nameStamp(w, adaFolder))?.show, "Ada's ID stamp shows her whole name, nothing else").toEqual([{ name: 'full_name', value: `Ada ${ada.last}` }])
    expect(await nameStamp(w, (await openProfiles(bo.seed, w.host)).stamps), 'Bo holds no ID stamp').toBeNull()
    expect(NAME_FACTS).toEqual(['full_name', 'first_name', 'last_name'])
    const boPeopleBefore = await pathsIn(bo.people)

    expect(await connectPeople(w, ada.seed, bo.people, { ...checks, prove: proveNameHere }), 'Ada sends hers, with her name proof').toBe('sent')
    expect(await peopleStanding(w, ada.seed, bo.people, checks)).toBe('sent')
    expect(await peopleStanding(w, bo.seed, ada.people, checks), 'Bo reads it in his inbox').toBe('received')
    const got = (await receivedConnects(w, bo.seed, checks)).get(ada.people)!
    expect(got.proven, 'its name proof checks: her name, from her ID').toBe(`Ada ${ada.last}`)
    expect(await pathsIn(bo.people), "nothing written in Bo's People: a stranger causes no write").toEqual(boPeopleBefore)
    expect(await keepPeopleConnections(w, bo.seed, checks), 'nor in the background, before Bo sends his').toBe(0)
    expect(await connectionsOf(ada), 'nothing public before both').toEqual([])
    expect((await pathsIn(ada.people)).filter((p) => p !== 'profile'), 'nothing in Ada’s People: what she sent is kept in her Profiles folder').toEqual([])
    expect(await pathsIn((await mainKey(ada.seed, '')).address)).toContain(CONNECTS_PATH)

    expect(await connectPeople(w, bo.seed, ada.people, { ...checks, prove: proveNameHere, typed: 'Bo from the market' }), "Bo sends his, with a typed name, and finds Ada's").toBe('connected')
    expect(await connectionsOf(bo), "Bo's connection, written at once").toEqual([{ subject: ada.people }])
    expect(markets.checkEntry(PEOPLE, 'connection', { subject: ada.people })).toBeNull()
    expect(device.proven()[ada.people], "Ada's name, checked, kept beside Bo's names").toBe(`Ada ${ada.last}`)
    expect(device.names()[ada.people], 'Bo gave her no name of his own').toBeUndefined()
    const boKey = await mainKey(bo.seed, '')
    const boIdentity = (await openingHalf(boKey.secret)).identity
    expect(await provenIn(await readView(w.host, boKey.address), boIdentity), 'in his Profiles folder, so every device finds it').toEqual({ [ada.people]: `Ada ${ada.last}` })

    expect(await peopleStanding(w, ada.seed, bo.people, checks), "Ada's app has not read his yet").toBe('sent')
    expect(await keepPeopleConnections(w, ada.seed, checks), "after her next unlock: her connection, and Bo's typed name as hers for him").toBe(2)
    expect(await connectionsOf(ada)).toEqual([{ subject: bo.people }])
    expect(await peopleStanding(w, ada.seed, bo.people, checks)).toBe('connected')
    expect(device.names()[bo.people], 'his typed name, only his word, now hers to change').toBe('Bo from the')
    expect(await keepPeopleConnections(w, ada.seed, checks), 'once').toBe(0)

    // Bo names her his own way: the proven name stays beside it, never in its place.
    await saveName(w, bo.seed, ada.people, 'Ada')
    expect([device.names()[ada.people], device.proven()[ada.people]]).toEqual(['Ada', `Ada ${ada.last}`])
    expect(await provenIn(await readView(w.host, boKey.address), boIdentity), 'his own name for her changes nothing of it').toEqual({ [ada.people]: `Ada ${ada.last}` })
    expect((await readView(w.host, boKey.address)).current.has(NAMES_PATH)).toBe(true)
  })

  test("a typed name taken back stays taken back; a later message with a proof sets the proven name beside the person's own", async () => {
    const ada = await personWith(true)
    const bo = await personWith(false)
    await sendAs(ada, bo, { name: 'Ada L' })
    expect(await connectPeople(w, bo.seed, ada.people, { ...checks, prove: proveNameHere })).toBe('connected')
    expect(device.names()[ada.people], 'her typed name, his to change').toBe('Ada L')
    await saveName(w, bo.seed, ada.people, '')
    expect(await keepPeopleConnections(w, bo.seed, checks)).toBe(0)
    expect(device.names()[ada.people], 'taken back, it stays so').toBeUndefined()
    await connectPeople(w, ada.seed, bo.people, { ...checks, prove: proveNameHere })
    expect(await keepPeopleConnections(w, bo.seed, checks), 'her name proof, later').toBe(1)
    expect([device.names()[ada.people], device.proven()[ada.people]]).toEqual([undefined, `Ada ${ada.last}`])
  })

  test('a connect message that does not check counts for nothing: a stale proof, a proof for another reader or showing another name, one from a market profile', async () => {
    const ada = await personWith(true)
    const bo = await personWith(false)
    const stamp = (await nameStamp(w, (await openProfiles(ada.seed, w.host)).stamps))!
    const now = Date.now()
    const stale = await proveNameHere(ada.seed, stamp.stamp, PEOPLE, stamp.show, bo.people, now - 2 * DAY)
    await sendAs(ada, bo, { proof: stale }, now)
    expect(await peopleStanding(w, bo.seed, ada.people, checks), 'made two days before its message: refused').toBe('none')
    const made = await proveNameHere(ada.seed, stamp.stamp, PEOPLE, stamp.show, bo.people, now - DAY + 60_000)
    await sendAs(ada, bo, { proof: made }, now)
    expect((await receivedConnects(w, bo.seed, checks)).get(ada.people)?.proven, 'made within the day before it: it counts, however late it is read').toBe(`Ada ${ada.last}`)
    const cy = await personWith(false)
    await sendAs(ada, cy, { proof: { ...made, to: cy.people } }, now)
    expect(await peopleStanding(w, cy.seed, ada.people, checks), 'a proof made for another reader: refused').toBe('none')
    await sendAs(ada, bo, { proof: { ...made, shown: [{ name: 'full_name', value: 'Someone Else' }] } }, now + 1)
    expect((await receivedConnects(w, bo.seed, checks)).get(ada.people)?.time, 'one showing another name: refused, the one before it still counts').toBe(now)
    const market = (await mainKey(ada.seed, OFFERS)).address
    const fromMarket = signMessage(await mainKey(ada.seed, OFFERS), bo.people, { ...CONNECT_BODY }, now)
    const theirs = (await readView(w.host, bo.people)).current.get('profile')!.entry.body
    await leaveAll(w.host, [await inboxEntryOf(fromMarket, theirs)], inboxPayment(await mainKey(ada.seed, OFFERS)))
    expect((await receivedConnects(w, bo.seed, checks)).has(market), 'from a market profile: no connect message').toBe(false)
  })

  test("refused: a market profile, the person's own People, a name too long; removed at any time", async () => {
    const ada = await personWith(true)
    const bo = await personWith(false)
    const refusal = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => (e instanceof Said ? e.message : e))
    const go = (them: string, typed?: string) => connectPeople(w, bo.seed, them, { ...checks, prove: proveNameHere, ...(typed !== undefined && { typed }) })
    expect(await refusal(go((await mainKey(ada.seed, OFFERS)).address))).toBe("That isn't a People profile.")
    expect(await refusal(go(bo.people))).toBe("That's your own People profile.")
    expect(await refusal(go(ada.people, 'B'.repeat(61)))).toBe('A name is one line of 60 characters at most.')
    const fresh = await verifiedWith(w, REQUESTS)
    expect(await refusal(connectPeople(w, fresh.seed, ada.people, { ...checks, prove: proveNameHere })), 'no People yet').toBe("Your People profile isn't there yet. Try again in a few minutes.")

    expect(await go(ada.people)).toBe('sent')
    await removePeopleConnection(w, bo.seed, ada.people)
    expect(await peopleStanding(w, bo.seed, ada.people, checks), 'before both: what he sent forgotten').toBe('none')
    await go(ada.people)
    expect(await connectPeople(w, ada.seed, bo.people, { ...checks, prove: proveNameHere })).toBe('connected')
    expect(await keepPeopleConnections(w, bo.seed, checks)).toBeGreaterThan(0)
    expect(await connectionsOf(bo)).toEqual([{ subject: ada.people }])
    await removePeopleConnection(w, bo.seed, ada.people)
    expect(await connectionsOf(bo), 'after both: his entry deleted').toEqual([])
    expect(await peopleStanding(w, bo.seed, ada.people, checks), "Ada's message still in his inbox").toBe('received')
    expect(await keepPeopleConnections(w, bo.seed, checks), 'and never written again by itself').toBe(0)
  })
})
