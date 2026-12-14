// Connect your AI, the most important screen: Forest is used through an AI app. In the middle, "Ask
// your AI to", and one line at a time rolling through what it can then do (the old app's ConnectAi,
// its words kept). Then the connector's address, to copy, and plain steps for Claude, for ChatGPT and
// for any other AI app that takes a custom connector. When the AI app asks, Forest opens here to pick
// the profiles it may use (Connect.tsx). In setup, Done at the foot goes home; the AI apps already
// connected are listed on Your AI's own page (/ai), each with End.

import { useEffect, useState } from 'react'

import { type Connection, cleanName, endConnection, listConnections } from '../../inside/index.ts'
import { CONNECTOR, HOSTS } from '../config.ts'
import { Icon } from '../icons.tsx'
import { go } from '../router.ts'
import { change, ifHeld, withSeed } from '../session.ts'
import { named } from '../flows/profiles.ts'
import { Act, Note, Tabs, Top, useAction, useCopy, useTwoTap } from '../ui.tsx'

/** Claude's own page for adding a connector, as its help page names it. */
const CLAUDE_CONNECTORS = 'https://claude.ai/customize/connectors'

/** What the middle rolls through, one at a time. */
export const ASKS = ['find a tennis coach', 'sell my old bike', 'post me as a math tutor', 'find a plumber', 'find a city tour', 'hire a web developer']
const ROLL_MS = 2200

function Asks() {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [at, setAt] = useState(0)
  useEffect(() => {
    if (still) return
    const t = setInterval(() => setAt((n) => (n + 1) % ASKS.length), ROLL_MS)
    return () => clearInterval(t)
  }, [still])
  return (
    <div className="asks">
      <p className="soft small">Ask your AI to</p>
      <p className="ask-line" aria-live="off">
        <span key={at} className={still ? undefined : 'rolled'}>
          {ASKS[at]}
        </span>
      </p>
    </div>
  )
}

/** The address and the steps to add it, for each kind of AI app. */
export function AddSteps() {
  const { copied, copy } = useCopy(CONNECTOR)
  const [app, setApp] = useState<'claude' | 'chatgpt' | 'other'>('claude')
  const steps: Record<typeof app, string[]> = {
    claude: [
      'In Claude, open Customize, then Connectors.',
      'Tap Add custom connector.',
      'Name it Forest, paste the address above as its URL, and tap Add.',
      'Tap Connect. Forest opens here: pick your profiles and tap Connect.',
    ],
    chatgpt: [
      "In ChatGPT's settings, find Apps and Connectors.",
      'Add a custom connector named Forest, with the address above. Your plan or workspace may need to allow custom connectors first.',
      'Sign in when it asks. Forest opens here: pick your profiles and tap Connect.',
    ],
    other: [
      "In your AI app's settings, find Connectors, Plugins or MCP servers.",
      'Add a custom one named Forest, with the address above.',
      'If it asks how to sign in, choose to sign in. Forest opens here: pick your profiles and tap Connect.',
    ],
  }
  const note: Record<typeof app, string> = {
    claude: 'On a Team or Enterprise plan, an owner adds Forest under Organization settings, then Connectors. You then tap Connect under Customize, then Connectors.',
    chatgpt: '',
    other: '',
  }
  return (
    <section className="panel add">
      <div className="copy-field">
        <span className="address">{CONNECTOR}</span>
        <button type="button" className="round" aria-label={copied ? 'Copied' : 'Copy the address'} onClick={() => void copy()}>
          <Icon name={copied ? 'check' : 'copy'} />
        </button>
      </div>
      <div className="seg" role="tablist">
        {(
          [
            ['claude', 'Claude'],
            ['chatgpt', 'ChatGPT'],
            ['other', 'Other'],
          ] as const
        ).map(([k, w]) => (
          <button key={k} type="button" role="tab" aria-selected={app === k} className={app === k ? 'on' : ''} onClick={() => setApp(k)}>
            {w}
          </button>
        ))}
      </div>
      <ol className="steps">
        {steps[app].map((s, i) => (
          <li key={s}>
            <span className="bul" aria-hidden>
              {i + 1}
            </span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      {app === 'claude' && (
        <Act
          onClick={() => {
            void copy()
            open(CLAUDE_CONNECTORS, '_blank', 'noopener,noreferrer')
          }}
        >
          Copy the address and open Claude
        </Act>
      )}
      {note[app] && <p className="soft small">{note[app]}</p>}
    </section>
  )
}

export function ConnectAi({ setup }: { setup: boolean }) {
  return (
    <main className={setup ? 'page' : 'page with-tabs'}>
      <Top title="Connect your AI" />
      <Asks />
      <AddSteps />
      <p className="soft small center">Forest can't see your chats or memory.</p>
      {!setup && <Connected />}
      <div className="fill" />
      {setup ? (
        <div className="foot">
          <Act
            onClick={() => {
              change({ setup: 'done' })
              go('/', true)
            }}
          >
            Done
          </Act>
        </div>
      ) : (
        <Tabs />
      )}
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
        <p className="soft">No AI app is connected yet.</p>
      ) : (
        <ul className="rows">
          {list.map((c) => (
            <li key={c.id} className="row">
              <span className="two">
                <strong>{cleanName(c.name) ?? 'An AI app'}</strong>
                <span className="soft small">{c.ended ? 'Ending' : c.profiles.map((p) => `${named(p.label).market} ${named(p.label).role.toLowerCase()}`).join(', ')}</span>
              </span>
              <Act kind={sure.armed === c.id ? 'danger' : 'outline'} busy={end.busy} onClick={() => sure.tap(c.id) && void end.run(c.id)}>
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
