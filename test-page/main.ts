// The test page, at /test: one bare page for a phone. The standards' code was tested in Node only,
// so this shows, on a real phone, the passkey's secret, the main key's signing and the locking
// working, and how long each step takes. It reads top to bottom in the order to do things: the
// passkey, with its two buttons and the line that says where the person stands (getting-in.ts); then
// the first run (first-run.ts), which takes one real face check at the verifier in hosts.ts and
// starts the Profiles folder at those hosts with its gift; then the other checks. Getting in and the
// other checks write to no host; they read GET / of the hosts in hosts.ts, and a backup passkey's
// folder there. The page keeps the ids of the passkeys used here and their kinds, which are not
// secret: asking names those, and making excludes them; and, for the first run, what it keeps
// between its steps (kept.ts), what a finished check gave back locked. The seed is held in the page
// (inside/hold.ts), and every key is made from it
// inside the action that needs it and kept by nothing after it. Their bytes, and the words, are never
// wiped: they stay in memory until the browser reuses it (README.md, Limits).

import { checkProfileSignature, folderIdOf, giveNotes, keysOf, listKnock, lockedEntry, openEntry, openNote, profileEntry, readEntry, viewFolder } from '@foundationforest/hosts'
import { folderKey, knockKey, mainKey, profileId } from '@foundationforest/keys'

import { InAppBrowser, KINDS, type Known, MadeNotOpened, OldBrowser, type Passkey, ask, createHold, exportWords, inAppBrowser, keyOf, listedKeys, make, oldBrowser, passkeyName, passkeysWork, profileKeys, rpId, unlock } from '../inside/index.ts'
import { firstRun } from './first-run.ts'
import { NoPasskeyYet, failed, standing } from './getting-in.ts'
import { HOSTS } from './hosts.ts'
import { kept } from './kept.ts'
import { $, type Steps, button } from './steps.ts'

/** Where this device keeps the passkeys used here: each one's id and kind. */
const KNOWN = 'forest-test/passkeys'

/** The passkeys used here. A bare id, kept before passkeys had kinds, is left out: its passkey is refused anyway. */
function known(): Known[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KNOWN) ?? '[]')
    const isKnown = (k: unknown): k is Known => typeof (k as Known)?.id === 'string' && KINDS.includes((k as Known).kind)
    return Array.isArray(list) ? list.filter(isKnown).map(({ id, kind }) => ({ id, kind })) : []
  } catch {
    return []
  }
}

function remember(k: Known) {
  const list = known()
  if (!list.some((had) => had.id === k.id)) localStorage.setItem(KNOWN, JSON.stringify([...list, { id: k.id, kind: k.kind }]))
}

const hold = createHold()

/** The passkey in use, which asks for its seed again once the hold ends: on a fresh page, the one a first run under way began with. */
let passkey: Known | null = kept('passkey')

/** The seed for an action, of the passkey in use unless told: the one held, or, once the hold ended, the passkey asked again and unlocked. */
function withSeed<T>(action: (seed: Uint8Array) => Promise<T>, k: Known | null = passkey): Promise<T> {
  if (!k) throw new NoPasskeyYet()
  return hold.withHeld(k.id, async () => unlock(await ask({ allow: [k] }), HOSTS), action)
}

async function about() {
  $('about').textContent = [
    `relying party: ${rpId()}`,
    `a new passkey is named: ${passkeyName()}`,
    `passkeys work here: ${await passkeysWork()}`,
    `passkeys this device knows: ${known().length}`,
    `browser: ${navigator.userAgent}`,
  ].join('\n')
}

/** The passkey that answered, remembered, unlocked and its seed held from now. A backup's is the seed its folder holds. */
async function inWith(steps: Steps, how: string, answer: Passkey) {
  steps.say(how)
  if (answer.elsewhere) steps.say('it answered from another device')
  steps.say(`passkey id: ${answer.id.slice(0, 8)}…, kind: ${answer.kind}`)
  steps.check('its secret is 32 bytes', answer.secret.length === 32)
  const k = { id: answer.id, kind: answer.kind }
  remember(k)
  const seed = await steps.time(answer.kind === 'main' ? 'unlock: nothing read' : "unlock: the backup's folder read", () => unlock(answer, HOSTS))
  passkey = k
  hold.hold(k.id, seed)
  run.shown()
}

/** The two lines under the two buttons: where the person stands, and, after a failed try, the inside's error name and code. */
function stand({ line, detail = '' }: { line: string; detail?: string }) {
  $('stand').textContent = line
  $('stand-detail').textContent = detail
}

/** One of the two ways in: its steps, each timed, then where the person stands, or why the try failed, as the two lines say it. */
const wayIn = (id: string, action: (steps: Steps) => Promise<void>) =>
  button(id, 'passkey', async (steps) => {
    try {
      await action(steps)
      stand({ line: standing(passkey) })
    } catch (err) {
      stand(failed(err))
    }
  })

wayIn('in-use', async (steps) => {
  const list = known()
  steps.say(list.length ? `asks for the ${list.length} passkey${list.length === 1 ? '' : 's'} this device knows` : "knows no passkey: the browser's own window")
  await inWith(steps, 'a passkey answered', await steps.time('ask', () => ask({ allow: list })))
})

wayIn('new-here', async (steps) => {
  try {
    await inWith(steps, `made a new passkey, named ${passkeyName()}`, await steps.time('make a passkey', () => make({ exclude: known().map((k) => k.id) })))
  } catch (err) {
    if (err instanceof MadeNotOpened) remember({ id: err.id, kind: err.kind })
    throw err
  }
})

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

/** The first run, told when the passkey in use changes, so it says whether it uses another. */
const run = firstRun({ current: () => passkey, withSeed: (k, action) => withSeed(action, k) })

/** Where the person stands as the page opens: the passkey a run under way uses, none, or, where passkeys cannot work here, why. */
async function standFirst() {
  stand({ line: standing(passkey) })
  if (passkey) return
  const cannot = inAppBrowser() ? new InAppBrowser() : (await oldBrowser()) ? new OldBrowser() : null
  if (cannot) stand(failed(cannot))
}

void standFirst()
void about()
