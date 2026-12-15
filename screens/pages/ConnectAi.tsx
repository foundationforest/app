// Connect your AI: Forest is used through an AI app. In the middle, "Ask your AI to", and one line at
// a time rolling through what it can then do (the old app's words kept); still where motion is
// reduced. Then Add to ChatGPT, Add to Claude and Add manually, each opening the connector's address
// to copy and three plain steps. When the AI app asks, Forest opens to pick the profiles it may use
// (Connect.tsx). In setup, Skip at the top goes home. From You, the AI apps already connected are
// listed under it, each with End, until Your AI has its own screen.

import { useEffect, useState } from 'react'

import { type Connection, cleanName, endConnection, listConnections } from '../../inside/index.ts'
import { CONNECTOR, HOSTS } from '../config.ts'
import { named } from '../flows/profiles.ts'
import { Icon } from '../icons.tsx'
import { go } from '../router.ts'
import { change, ifHeld, withSeed } from '../session.ts'
import { Act, Back, Note, useAction, useCopy, useTwoTap } from '../ui.tsx'

/** What the middle rolls through, one at a time. */
export const ASKS = ['find a tennis coach', 'sell my old bike', 'post me as a math tutor', 'find a plumber', 'find a city tour', 'hire a web developer']
const ROLL_MS = 2200

/** The AI apps with their own steps, by the path they open at. */
const APPS = {
  chatgpt: {
    title: 'Add to ChatGPT',
    steps: ["In ChatGPT's settings, open Apps and Connectors.", 'Add a custom connector named Forest, with this address.', 'Sign in when it asks, and pick your profiles.'],
  },
  claude: {
    title: 'Add to Claude',
    steps: ['In Claude, open Customize, then Connectors.', 'Add a custom connector named Forest, with this address.', 'Tap Connect and pick your profiles.'],
  },
  other: {
    title: 'Add manually',
    steps: ["In your AI app's settings, find Connectors, Plugins or MCP servers.", 'Add a custom one named Forest, with this address.', 'Sign in when it asks, and pick your profiles.'],
  },
} as const

type App = keyof typeof APPS

function Asks() {
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [at, setAt] = useState(0)
  useEffect(() => {
    if (still) return
    const t = setInterval(() => setAt((n) => (n + 1) % ASKS.length), ROLL_MS)
    return () => clearInterval(t)
  }, [still])
  return (
    <div className="asks">
      <span>Ask your AI to</span>
      <strong key={at}>{ASKS[at]}</strong>
    </div>
  )
}

export function ConnectAi({ setup }: { setup: boolean }) {
  const base = setup ? '/start/ai' : '/ai'
  return (
    <main className="screen connect-ai">
      {setup && (
        <div className="skip-row">
          <button
            type="button"
            className="text-link"
            onClick={() => {
              change({ setup: 'done' })
              go('/', true)
            }}
          >
            Skip
          </button>
        </div>
      )}
      <h1>Connect your AI</h1>
      <Asks />
      <div className="actions">
        <div className="two-up">
          <Act onClick={() => go(`${base}/chatgpt`)}>Add to ChatGPT</Act>
          <Act onClick={() => go(`${base}/claude`)}>Add to Claude</Act>
        </div>
        <Act kind="outline" onClick={() => go(`${base}/other`)}>
          Add manually
        </Act>
        <p className="small-print">Forest can't see your chats or memory.</p>
      </div>
      {!setup && <Connected />}
    </main>
  )
}

/** The connector's address to copy, and the steps to add it in one kind of AI app. */
export function ConnectSteps({ app, setup }: { app: string; setup: boolean }) {
  const { title, steps } = APPS[(app in APPS ? app : 'other') as App]
  const { copied, copy } = useCopy(CONNECTOR)
  const address = CONNECTOR.replace(/^https:\/\//, '')
  return (
    <main className="screen">
      <div className="title-row">
        <Back to={setup ? '/start/ai' : '/ai'} />
        <h1>{title}</h1>
      </div>
      <div className="address">
        <strong>{address}</strong>
        <button type="button" className="round" aria-label={copied ? 'Copied' : 'Copy the address'} onClick={() => void copy()}>
          <Icon name={copied ? 'check' : 'copy'} size={18} bold={copied} />
        </button>
      </div>
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={s}>
            <span aria-hidden>{i + 1}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
    </main>
  )
}

/** The AI apps connected, read with the seed, each with the profiles it may use and End. */
function Connected() {
  const [list, setList] = useState<Connection[] | null>(null)
  const read = async (seed: Uint8Array) => setList((await listConnections(seed, HOSTS)).connections)
  useEffect(() => void ifHeld(read).catch(() => undefined), [])
  const load = useAction(async () => withSeed(read))
  const sure = useTwoTap()
  const end = useAction(async (id: string) =>
    withSeed(async (seed) => {
      await endConnection(seed, id, HOSTS)
      await read(seed)
    }),
  )
  return (
    <section className="connected">
      <h2>Connected</h2>
      {list === null ? (
        <>
          <Note text={load.note} />
          <Act kind="outline" busy={load.busy} onClick={() => load.run()}>
            Show connected AI apps
          </Act>
        </>
      ) : list.length === 0 ? (
        <p className="sub">No AI app is connected yet.</p>
      ) : (
        <ul className="pick-list">
          {list.map((c) => (
            <li key={c.id}>
              <span className="named">
                <strong>{cleanName(c.name) ?? 'An AI app'}</strong>
                <span>{c.ended ? 'Ending' : c.profiles.map((p) => `${named(p.label).market} ${named(p.label).role.toLowerCase()}`).join(', ')}</span>
              </span>
              <Act kind="small" busy={end.busy} onClick={() => sure.tap(c.id) && void end.run(c.id)}>
                {sure.armed === c.id ? 'Tap to end' : 'End'}
              </Act>
            </li>
          ))}
        </ul>
      )}
      <Note text={end.note} />
    </section>
  )
}
