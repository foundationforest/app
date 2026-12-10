// The test page: one bare page for a phone. The standards' code was tested in Node only, so this
// shows, on a real phone, the passkey's secret, the main key's signing and the locking working, and
// how long each step takes. It writes to no host; it reads only GET / of the hosts the setting names.
// It keeps nothing: the seed is held in the page (inside/hold.ts) and asked for again after that.

import { RIGHTS, checkProfileSignature, folderIdOf, giveNotes, keysOf, listKey, listKnock, lockedEntry, openEntry, openNote, profileEntry, readEntry, viewFolder } from '@foundationforest/hosts'
import { folderKey, knockKey, mainKey, profileId } from '@foundationforest/keys'

import { HOSTS, type Keyed, ask, getIn, hold, keyOf, make, passkeysWork, quietWorks, rpId, withHeld, wordsOf } from '../inside/index.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const ms = (t: number) => `${t < 10 ? t.toFixed(1) : Math.round(t)} ms`

/** Each line of a step's output, and the time it took. */
class Steps {
  readonly lines: string[] = []
  async time<T>(name: string, run: () => T | Promise<T>): Promise<T> {
    const began = performance.now()
    const value = await run()
    this.lines.push(`${name} took ${ms(performance.now() - began)}`)
    return value
  }
  say(line: string) {
    this.lines.push(line)
  }
  check(name: string, ok: boolean) {
    this.lines.push(`${name}: ${ok ? 'ok' : 'FAILED'}`)
  }
}

/** A button that runs `action`, its lines shown in `out`, an error shown as its name and message. */
function button(id: string, out: string, action: (steps: Steps) => Promise<void>) {
  $(id).addEventListener('click', async () => {
    const steps = new Steps()
    const shown = $(out)
    shown.textContent = '…'
    try {
      await action(steps)
    } catch (err) {
      steps.say(`ERROR ${(err as Error).name}: ${(err as Error).message}`)
    }
    shown.textContent = steps.lines.join('\n')
  })
}

/** The passkey in use: its id, which asks for its seed again once the hold ends. */
let passkey: string | null = null

/** The seed for an action: the one held, or, once the hold ended, the passkey asked again. */
function withSeed<T>(action: (seed: Uint8Array) => Promise<T>): Promise<T> {
  if (!passkey) throw new Error('Get in with a passkey first.')
  const id = passkey
  return withHeld(id, async () => (await ask({ allow: [id] })).seed, action)
}

async function about() {
  $('about').textContent = [`relying party: ${rpId()}`, `passkeys work here: ${await passkeysWork()}`, `looks quietly: ${await quietWorks()}`, `browser: ${navigator.userAgent}`].join('\n')
}

/** The passkey that answered, held from now. */
function inWith(steps: Steps, answer: { id: string; seed: Uint8Array; elsewhere?: true; made?: true }) {
  passkey = answer.id
  hold(answer.id, answer.seed)
  steps.say(answer.made ? 'made a new passkey' : 'found a passkey')
  if (answer.elsewhere) steps.say('it answered from another device')
  steps.say(`passkey id: ${answer.id.slice(0, 8)}…`)
  steps.check('its secret is 32 bytes', answer.seed.length === 32)
}

button('get-in', 'passkey', async (steps) => inWith(steps, await steps.time('get in', getIn)))
button('make', 'passkey', async (steps) => inWith(steps, { ...(await steps.time('make a passkey', () => make())), made: true }))

button('word', 'first-word', (steps) =>
  withSeed(async (seed) => {
    steps.say(`first word: ${wordsOf(seed)[0]}`)
  }),
)

/** The keys made last, for the entries. */
let made: { label: string; start: number; folder: string; main: Awaited<ReturnType<typeof mainKey>>; app: Keyed; spare: Keyed } | null = null

button('keys', 'keys-out', (steps) =>
  withSeed(async (seed) => {
    const label = $<HTMLInputElement>('label').value
    const start = Date.now()
    const id = await steps.time('profile id', () => profileId(seed, label))
    const main = await steps.time('main key', () => mainKey(seed, label))
    const folder = await steps.time('folder id', () => folderIdOf(main.publicKey))
    const app = await steps.time("the app's key", () => keyOf(main.secret, 'app', start, 1))
    const spare = await steps.time('the spare key', () => keyOf(main.secret, 'handed', start, 1))
    await steps.time('knock key 1', () => knockKey(main.secret, 1))
    await steps.time('folder key 1', () => folderKey(main.secret, 1))
    steps.say(`label: ${label}`)
    steps.say(`profile id: ${id}`)
    steps.say(`folder id: ${folder}`)
    steps.say(`the app's key id: ${app.id}`)
    steps.say(`the spare's key id: ${spare.id}`)
    made = { label, start, folder, main, app, spare }
  }),
)

button('entries', 'entries-out', async (steps) => {
  if (!made) throw new Error('Make the keys first.')
  const { label, start, folder, main, app, spare } = made
  const all = [...RIGHTS]
  const knock = await listKnock(main.secret, 1)
  const body = await steps.time('the notes, locked to both keys', () => giveNotes(main.secret, { hosts: [...HOSTS], label, start, knock, folderKey: 1, keys: [listKey(app.key, app.id, all), listKey(spare.key, spare.id, all)] }))
  const profile = await steps.time('sign the profile entry (main key)', () => profileEntry(main, body, Date.now()))
  steps.say(`profile entry: ${profile.bytes.length} bytes`)
  const back = await steps.time('read it back', () => readEntry(profile.bytes))
  steps.check('its signature checks', await steps.time('check its signature', () => checkProfileSignature(back)))
  const listed = keysOf(back.fields.body).find((k) => k.id === app.id)!
  const note = await steps.time("open the app's note", () => openNote(app.key, listed.note!))
  const key = note.folderKeys.get(1)!
  const expected = await folderKey(main.secret, 1)
  steps.check('the note holds folder key 1', key !== undefined && key.length === expected.length && key.every((b, i) => b === expected[i]))
  const writer = { folder, id: app.id, key: app.key }
  const text = 'locked on this device'
  const locked = await steps.time('lock and sign an entry (app key)', () => lockedEntry(writer, 'test/locked', { text }, Date.now(), { count: 1, key }))
  steps.say(`locked entry: ${locked.bytes.length} bytes`)
  const view = await steps.time('check the folder: both signatures', () => viewFolder(folder, [readEntry(profile.bytes), readEntry(locked.bytes)], Date.now()))
  steps.check('both entries count', view.current.has('profile') && view.current.has('test/locked'))
  const opened = await steps.time('open the locked entry', () => openEntry(view.current.get('test/locked')!, note.folderKeys))
  steps.check('it opens to what was locked', opened.body.text === text)
})

button('host', 'host-out', async (steps) => {
  for (const host of HOSTS) {
    const res = await steps.time(`GET ${host}/`, () => fetch(`${host}/`, { cache: 'no-store', referrerPolicy: 'no-referrer' }))
    steps.say(`${res.status}: ${(await res.text()).trim()}`)
  }
})

void about()
