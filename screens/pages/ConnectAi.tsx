// Connect your AI: Forest is used through an AI app. One centred group: the title, "Ask your AI to"
// with one line at a time rolling through what it can then do (the old app's words kept; still
// where motion is reduced), Add to ChatGPT and Add to Claude side by side, and Another AI, each
// opening the connector's address to copy and three plain steps. When the AI app asks, Forest opens
// to pick the profiles it may use (Connect.tsx). In setup, Skip at the top goes home; from Your AI,
// Back goes there. The AI apps connected are on Your AI (YourAi.tsx), not here.

import { useEffect, useState } from 'react'

import { CONNECTOR } from '../config.ts'
import { Icon } from '../icons.tsx'
import { go } from '../router.ts'
import { change } from '../session.ts'
import { Act, Back, useCopy } from '../ui.tsx'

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
    title: 'Another AI',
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
      <div className="skip-row">
        {setup ? (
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
        ) : (
          <Back to="/you/ai" />
        )}
      </div>
      <div className="connect-group">
        <h1>Connect your AI</h1>
        <Asks />
        <div className="two-up">
          <Act onClick={() => go(`${base}/chatgpt`)}>Add to ChatGPT</Act>
          <Act onClick={() => go(`${base}/claude`)}>Add to Claude</Act>
        </div>
        <Act kind="quiet" onClick={() => go(`${base}/other`)}>
          Another AI
        </Act>
        <p className="small-print">Forest can't see your chats or memory.</p>
      </div>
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
