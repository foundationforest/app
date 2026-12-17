// The test page, at /test: one bare page for a phone. The standards' code was tested in Node only,
// so this shows, on a real phone, the passkey's secret, the main key's signing and the locking
// working, and how long each step takes. It reads top to bottom in the order to do things: the
// passkey, with its two buttons and the line that says where the person stands (getting-in.ts);
// then the first run (first-run.ts), which takes one real face check at the verifier in hosts.ts
// and starts the Profiles folder at those hosts with its gift; then the ID check (id-check.ts), paid
// at Stripe, whose gift goes into that folder; then credits (credits.ts), which buys pieces and
// starts a market profile at those hosts; then the verified profile (verified.ts), which makes a
// profile's verification proofs and keeps them in its folder, and reads any folder's back; then
// listings (listings.ts), which post, change, list and remove a market profile's listings at those
// hosts; then People (people.ts), which starts the person's People profile there, asks another
// People folder to connect, shows the asks, and writes and removes the connection; then reviews and
// reports (feedback.ts), written in a profile's own folder about the other member of one of its
// conversations; then the other checks. Getting in and the other checks write to no host; they read
// GET / of the hosts in hosts.ts, and a backup passkey's folder there. The page keeps the ids of the
// passkeys used here and their kinds, which are not secret: asking names those, and making excludes
// them; for the first run and the ID check, what each keeps between its steps (kept.ts, id-kept.ts),
// what a finished check gave back locked; what the credits part keeps, locked; and the mark while a
// run on several threads is under way (mark.ts). The seed is held in the page (inside/hold.ts), and
// every key is made from it inside the action that needs it and kept by nothing after it. Their
// bytes, and the words, are never wiped: they stay in memory until the browser reuses it (inside/README.md,
// Limits).

import { checkProfileSignature, folderIdOf, giveNotes, keysOf, listKnock, lockedEntry, openEntry, openNote, profileEntry, readEntry, viewFolder } from '@foundationforest/hosts'
import { folderKey, knockKey, mainKey, profileId } from '@foundationforest/keys'

import { type Known, browserRefusal, exportWords, keyOf, listedKeys, passkeyName, profileKeys, rpId } from '../inside/index.ts'
import { creditsPart } from './credits.ts'
import { feedbackPart } from './feedback.ts'
import { firstRun } from './first-run.ts'
import { gettingIn } from './getting-in.ts'
import { HOSTS } from './hosts.ts'
import { idCheck } from './id-check.ts'
import { idKept } from './id-kept.ts'
import { kept } from './kept.ts'
import { known } from './known.ts'
import { listingsPart } from './listings.ts'
import { peoplePart } from './people.ts'
import { $, button } from './steps.ts'
import { verifiedProfile } from './verified.ts'

// Stripe's page and a check's page send the person back with what they add to the address: it is
// dropped, as the steps keep what they need on the device.
if (location.search) history.replaceState(null, '', location.pathname)

/**
 * Getting in: the passkey in use, which asks for its seed again once the hold ends; on a fresh page,
 * the one an ID check under way began with, else a first run's, as the person comes back from Stripe
 * or a check's page to the step that needs it.
 */
const way = gettingIn({
  makes: true,
  inUse: idKept('passkey') ?? kept('passkey'),
  unlocked: () => {
    run.shown()
    id.shown()
  },
})
const withSeed = way.withSeed

async function about() {
  $('about').textContent = [
    `relying party: ${rpId()}`,
    `a new passkey is named: ${passkeyName()}`,
    `passkeys work here: ${(await browserRefusal()) === null}`,
    `passkeys this device knows: ${known().length}`,
    `browser: ${navigator.userAgent}`,
  ].join('\n')
}

button('word', 'first-word', (steps) =>
  withSeed(async (seed) => {
    steps.say(`first word: ${exportWords(seed).split(' ')[0]}`)
  }),
)

const labelOf = () => $<HTMLInputElement>('label').value

button('keys', 'keys-out', (steps) =>
  withSeed(async (seed) => {
    const label = labelOf()
    const start = Date.now()
    const id = label === '' ? undefined : await steps.time('profile id', () => profileId(seed, label))
    const main = await steps.time('main key', () => mainKey(seed, label))
    const folder = await steps.time('folder id', () => folderIdOf(main.publicKey))
    const app = await steps.time("the app's key", () => keyOf(main.secret, 'app', start, 1))
    const spare = label === '' ? undefined : await steps.time('the spare key', () => keyOf(main.secret, 'handed', start, 1))
    if (label !== '') await steps.time('knock key 1', () => knockKey(main.secret, 1))
    await steps.time('folder key 1', () => folderKey(main.secret, 1))
    steps.say(`label: ${label === '' ? '(empty: the Profiles folder)' : label}`)
    steps.say(`profile id: ${id ?? 'none, for the empty label'}`)
    steps.say(`folder id: ${folder}`)
    steps.say(`the app's key id: ${app.id}`)
    steps.say(`the spare's key id: ${spare?.id ?? 'none, for the empty label'}`)
  }),
)

button('entries', 'entries-out', (steps) =>
  withSeed(async (seed) => {
    const label = labelOf()
    const start = Date.now()
    const keys = await steps.time('the keys', () => profileKeys(seed, label, start))
    const { main, folder, app } = keys
    const knock = label === '' ? undefined : await listKnock(main.secret, 1)
    const body = await steps.time('the notes, locked to each key', () =>
      giveNotes(main.secret, { hosts: [...HOSTS], ...(label !== '' && { label }), start, ...(knock && { knock }), folderKey: 1, keys: listedKeys(keys) }),
    )
    const profile = await steps.time('sign the profile entry (main key)', () => profileEntry(main, body, Date.now()))
    const listedCount = keysOf(body).length
    steps.say(`profile entry: ${profile.bytes.length} bytes, ${listedCount} key${listedCount === 1 ? '' : 's'} listed`)
    const back = await steps.time('read it back', () => readEntry(profile.bytes))
    steps.check('its signature checks', await steps.time('check its signature', () => checkProfileSignature(back)))
    const listed = keysOf(back.fields.body).find((k) => k.id === app.id)!
    const note = await steps.time("open the app's note", () => openNote(app.key, listed.note!))
    const key = note.folderKeys.get(1)
    const expected = await folderKey(main.secret, 1)
    steps.check('the note holds folder key 1', key !== undefined && key.length === expected.length && key.every((b, i) => b === expected[i]))
    const writer = { folder, id: app.id, key: app.key }
    const text = 'locked on this device'
    const locked = await steps.time('lock and sign an entry (app key)', () => lockedEntry(writer, 'test/locked', { text }, Date.now(), { count: 1, key: key! }))
    steps.say(`locked entry: ${locked.bytes.length} bytes`)
    const view = await steps.time('check the folder: both signatures', () => viewFolder(folder, [readEntry(profile.bytes), readEntry(locked.bytes)], Date.now()))
    steps.check('both entries count', view.current.has('profile') && view.current.has('test/locked'))
    const opened = await steps.time('open the locked entry', () => openEntry(view.current.get('test/locked')!, note.folderKeys))
    steps.check('it opens to what was locked', opened.body.text === text)
  }),
)

button('host', 'host-out', async (steps) => {
  for (const host of HOSTS) {
    const res = await steps.time(`GET ${host}/`, () => fetch(`${host}/`, { cache: 'no-store', referrerPolicy: 'no-referrer' }))
    steps.say(`${res.status}: ${(await res.text()).trim()}`)
  }
})

/** The first run and the ID check, told when the passkey in use changes, so each says whether it uses another; credits; listings; People; and reviews and reports. */
const seeds = { current: way.current, withSeed: <T>(k: Known | null, action: (seed: Uint8Array) => Promise<T>) => withSeed(action, k) }
const run = firstRun(seeds)
const id = idCheck(seeds)
creditsPart(seeds)

verifiedProfile({ withSeed: (action) => withSeed(action) })

listingsPart(seeds)

peoplePart(seeds)

feedbackPart(seeds)

void about()
