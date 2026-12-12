// The connect page, at /test/connect: bare, until the real screen comes. A connector sends the
// browser here with its request (?request=). The page reads from the request only the connector it
// names, and goes on only for a connector it lists (connectors.ts): it asks that connector what the
// request holds, and shows the person only its answer, the AI app's name, the origin the browser goes
// back to, and until when (inside/connections.ts, askConnector). A request the connector does not
// answer for shows nothing to connect. Once a passkey unlocks, the page lists the person's started
// profiles to tick, and their connections, each with an End. Connect hands a key of each ticked
// profile to the connector and goes back to the AI app; No goes back through the connector, which
// tells the AI app the person said no. The seed is held as on the test page (inside/hold.ts).

import { type Asked, type Known, type Listed, NotConnected, type Passkey, ask, askConnector, cleanName, connect, createHold, endConnection, find, listConnections, readStarted, unlock } from '../inside/index.ts'
import { CONNECTORS } from './connectors.ts'
import { HOSTS } from './hosts.ts'
import { known, remember } from './known.ts'
import { $, type Steps, button } from './steps.ts'

const request = new URLSearchParams(location.search).get('request') ?? ''
/** What the connector answered for the request; null until it has, and where it did not. */
let asked: Asked | null = null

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

/** The request asked of its connector, and what it answered shown; Connect and No only once it has. */
async function opening() {
  if (!request) {
    $('asks').textContent = 'An AI app sends you here when you connect it to Forest. Unlock to see your connections.'
    return
  }
  try {
    asked = await askConnector(request, CONNECTORS)
  } catch (err) {
    $('asks').textContent = (err as Error).message
    return
  }
  $('asks').textContent = [
    `AI app: ${cleanName(asked.name) ?? ''}`,
    `goes back to: ${new URL(asked.redirect).origin}`,
    `connector: ${asked.connector}`,
    `good until: ${new Date(asked.until).toLocaleString()}`,
  ].join('\n')
  $('connect').hidden = false
  $('no').hidden = false
}

/** The person's connections, each a line and an End; ending one shows how it went, then lists them again. */
async function showConnections(steps: Steps) {
  const { connections, unread } = await steps.time('list connections', () => withSeed((seed) => listConnections(seed, HOSTS)))
  const list = $('connections')
  list.replaceChildren()
  connections.forEach((c, i) => {
    const item = document.createElement('li')
    const end = document.createElement('button')
    end.id = `end-${i}`
    end.textContent = 'End'
    const since = new Date(c.made).toLocaleString()
    item.append(`${cleanName(c.name) ?? ''} through ${c.connector}: ${c.profiles.map((p) => p.label).join(', ')}, since ${since}${c.ended ? ' (ending, not finished)' : ''} `, end)
    list.append(item)
    button(end.id, 'ending', async (steps) => {
      const ended = await steps.time('end', () => withSeed((seed) => endConnection(seed, c.id, HOSTS)))
      steps.say(`connector: ${ended.connector}`)
      for (const p of ended.profiles) steps.say(`${p.label}: ${p.key}${'error' in p ? ` (${p.error})` : ''}`)
      steps.say(ended.removed ? 'ended' : 'not finished: End again later')
      await showConnections(steps)
    })
  })
  $('connections-box').hidden = false
  steps.say(connections.length ? `${connections.length} connection${connections.length === 1 ? '' : 's'}` : 'no connection')
  if (unread.length) steps.say(`not read at: ${unread.map((u) => u.host).join(', ')}`)
}

/** The passkey that answered, remembered and unlocked, its seed held; then the started profiles, each a box to tick, and the connections. */
async function inWith(steps: Steps, answer: Passkey) {
  const k = { id: answer.id, kind: answer.kind }
  remember(k)
  const seed = await steps.time('unlock', () => unlock(answer, HOSTS))
  passkey = k
  hold.hold(k.id, seed)
  steps.say(`unlocked with passkey ${answer.id.slice(0, 8)}…`)
  const read = await steps.time('read started profiles', () => withSeed((seed) => readStarted(seed, HOSTS)))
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
  box.hidden = !asked
  $<HTMLButtonElement>('connect').disabled = !started.length
  steps.say(started.length ? `${started.length} started profile${started.length === 1 ? '' : 's'}` : 'no profile is started yet')
  if (read.unread.length) steps.say(`not read at: ${read.unread.map((u) => u.host).join(', ')}`)
  await showConnections(steps)
}

button('find', 'passkey', async (steps) => {
  const found = await steps.time('find', () => find({ known: known() }))
  if (found) await inWith(steps, found)
  else steps.say('none found here: ask for one on any device')
})

button('ask', 'passkey', async (steps) => inWith(steps, await steps.time('ask', () => ask())))

button('connect', 'out', async (steps) => {
  if (!asked) return
  const picked = started.filter((_, i) => $<HTMLInputElement>(`profile-${i}`).checked)
  if (!picked.length) throw new Error('Tick at least one profile.')
  steps.say(`connecting ${asked.name} to ${picked.map((f) => f.label).join(', ')}…`)
  try {
    const { redirect } = await steps.time('connect', () => withSeed((seed) => connect(seed, { request, trusted: CONNECTORS, folders: picked, hosts: HOSTS })))
    steps.say(`connected: back to ${new URL(redirect).origin}`)
    location.assign(redirect)
  } catch (err) {
    if (err instanceof NotConnected) {
      steps.say('Its keys count as handed out, and the connection is listed below: end it, then connect again.')
      await showConnections(steps).catch(() => {})
    }
    throw err
  }
})

$('no').addEventListener('click', () => {
  if (asked) location.assign(`${asked.connector}/denied?request=${encodeURIComponent(request)}`)
})

void opening()
