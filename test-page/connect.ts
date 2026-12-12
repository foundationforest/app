// The connect page, at /test/connect: bare, until the real screen comes. A connector sends the
// browser here with its request (?request=). The page shows who asks, where the browser goes back
// to, and the connector, and goes on only for a connector it lists (connectors.ts). Once a passkey
// unlocks, it lists the person's started profiles to tick. Connect hands a key of each ticked
// profile to the connector and goes back to the AI app (inside/connections.ts); No goes back
// through the connector, which tells the AI app the person said no. The seed is held as on the test
// page (inside/hold.ts).

import { type Known, type Listed, NotConnected, type Passkey, ask, connect, createHold, find, readRequest, readStarted, unlock } from '../inside/index.ts'
import { CONNECTORS } from './connectors.ts'
import { HOSTS } from './hosts.ts'
import { known, remember } from './known.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

/** A button that runs `action`, the lines it says shown in `out`, an error shown as its message. */
function button(id: string, out: string, action: (say: (line: string) => void) => Promise<void>) {
  $(id).addEventListener('click', async () => {
    const lines: string[] = []
    const say = (line: string) => {
      lines.push(line)
      $(out).textContent = lines.join('\n')
    }
    $(out).textContent = '…'
    try {
      await action(say)
    } catch (err) {
      say(`ERROR ${(err as Error).name}: ${(err as Error).message}`)
    }
  })
}

const request = new URLSearchParams(location.search).get('request') ?? ''

/** What the request asks, or why the page does not go on. */
function asked() {
  try {
    const a = readRequest(request)
    return CONNECTORS.includes(a.connector) ? a : `This page connects only through ${CONNECTORS.join(', ')}, and this request names ${a.connector}.`
  } catch (err) {
    return request ? (err as Error).message : 'An AI app sends you here when you connect it to Forest.'
  }
}

const a = asked()
if (typeof a === 'string') {
  $('asks').textContent = a
  for (const id of ['find', 'ask', 'connect', 'no']) $(id).hidden = true
} else {
  $('asks').textContent = [
    `AI app: ${a.name}`,
    `its document: ${new URL(a.client).host}`,
    `goes back to: ${new URL(a.redirect).host}`,
    `connector: ${a.connector}`,
    `good until: ${new Date(a.until).toLocaleTimeString()}`,
  ].join('\n')
}

const hold = createHold()
let passkey: Known | null = null
/** The started profiles listed, in the order of their boxes. */
let started: Listed[] = []

/** The seed for an action: the one held, or, once the hold ended, the passkey asked again and unlocked. */
function withSeed<T>(action: (seed: Uint8Array) => Promise<T>): Promise<T> {
  if (!passkey) throw new Error('Find or ask for a passkey first.')
  const k = passkey
  return hold.withHeld(k.id, async () => unlock(await ask({ allow: [k] }), HOSTS), action)
}

/** The passkey that answered, remembered and unlocked, its seed held; then the started profiles, each a box to tick. */
async function inWith(say: (line: string) => void, answer: Passkey) {
  const k = { id: answer.id, kind: answer.kind }
  remember(k)
  const seed = await unlock(answer, HOSTS)
  passkey = k
  hold.hold(k.id, seed)
  say(`unlocked with passkey ${answer.id.slice(0, 8)}…`)
  const read = await withSeed((seed) => readStarted(seed, HOSTS))
  started = read.folders
  const box = $('profiles')
  box.replaceChildren(box.querySelector('legend')!)
  started.forEach((f, i) => {
    const label = document.createElement('label')
    const tick = document.createElement('input')
    tick.type = 'checkbox'
    tick.id = `profile-${i}`
    label.append(tick, ` ${f.label}`)
    box.append(label)
  })
  box.hidden = false
  ;($('connect') as HTMLButtonElement).disabled = !started.length
  say(started.length ? `${started.length} started profile${started.length === 1 ? '' : 's'}: tick those to share` : 'no profile is started yet')
  if (read.unread.length) say(`not read at: ${read.unread.map((u) => u.host).join(', ')}`)
}

button('find', 'passkey', async (say) => {
  const found = await find({ known: known() })
  if (found) await inWith(say, found)
  else say('none found here: ask for one on any device')
})

button('ask', 'passkey', async (say) => inWith(say, await ask()))

button('connect', 'out', async (say) => {
  if (typeof a === 'string') return
  const picked = started.filter((_, i) => $<HTMLInputElement>(`profile-${i}`).checked)
  if (!picked.length) throw new Error('Tick at least one profile.')
  say(`connecting ${a.name} to ${picked.map((f) => f.label).join(', ')}…`)
  try {
    const { redirect } = await withSeed((seed) => connect(seed, { request, folders: picked, hosts: HOSTS }))
    say(`connected: back to ${new URL(redirect).host}`)
    location.assign(redirect)
  } catch (err) {
    if (err instanceof NotConnected) say('Its keys count as handed out, and the connection is in your Profiles folder: end it, then connect again.')
    throw err
  }
})

$('no').addEventListener('click', () => {
  if (typeof a !== 'string') location.assign(`${a.connector}/denied?request=${encodeURIComponent(request)}`)
})
