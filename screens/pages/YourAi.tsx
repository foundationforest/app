// Your AI, from You, and Connect your AI, setup's last step: one page, in the column every You page
// has, the ways to add an AI app in the same place in both. From You, the back arrow and "Your AI",
// then a row for each AI app connected, its name, how many profiles it has and End, pressed twice.
// In setup, "Connect your AI" with Skip at its right, which goes home, then one line, "Ask your AI
// to" and what it can then do, rolling one at a time (still where motion is reduced): the examples
// are setup's alone. Then the ways to add one (ConnectAi.tsx). The list is what the device
// remembers, read again as Your AI opens once the seed is held; never read and not held, one quiet
// link reads it. Setup reads nothing.

import { useEffect, useState } from 'react'

import { endConnection } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { readAi } from '../flows/you.ts'
import { go } from '../router.ts'
import { type AiApp, change, ifHeld, useSession, withSeed } from '../session.ts'
import { Act, Note, Top, useAction, useTwoTap } from '../ui.tsx'
import { Ways } from './ConnectAi.tsx'

/** What the line rolls through, one at a time: the old app's words. */
export const ASKS = ['find a tennis coach', 'sell my old bike', 'post me as a math tutor', 'find a plumber', 'find a city tour', 'hire a web developer']
const ROLL_MS = 2200

const count = (n: number) => (n === 1 ? '1 profile' : `${n} profiles`)

/** "Ask your AI to" and what it can then do, at reading size. */
function Asks() {
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [at, setAt] = useState(0)
  useEffect(() => {
    if (still) return
    const t = setInterval(() => setAt((n) => (n + 1) % ASKS.length), ROLL_MS)
    return () => clearInterval(t)
  }, [still])
  return (
    <p className="ask-roll">
      Ask your AI to <strong key={at}>{ASKS[at]}</strong>
    </p>
  )
}

/** Setup's way out: home, setup done. */
function Skip() {
  return (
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
  )
}

type Step = { busy: boolean; note: string | null }

/** The page as drawn, from the AI apps as last read. */
export function YourAiBody({ setup, ai, load, end }: { setup: boolean; ai: AiApp[] | null; load: Step & { run: () => void }; end: Step & { run: (id: string) => void } }) {
  const sure = useTwoTap()
  return (
    <main className="page your-ai">
      {setup ? <Top title="Connect your AI" end={<Skip />} /> : <Top title="Your AI" back="/you" />}
      {setup ? (
        <Asks />
      ) : ai?.length ? (
        <ul className="rows card">
          {ai.map((a) => (
            <li key={a.id} className="row">
              <span className="two">
                <strong>{a.name}</strong>
                <span className="soft small">{a.ending ? 'Ending' : count(a.profiles)}</span>
              </span>
              <Act kind="small outline" busy={end.busy} onClick={() => sure.tap(a.id) && end.run(a.id)}>
                {sure.armed === a.id ? 'Tap to end' : 'End'}
              </Act>
            </li>
          ))}
        </ul>
      ) : (
        ai === null && (
          <>
            <Note text={load.note} />
            <Act kind="quiet" busy={load.busy} onClick={load.run}>
              Show my AI apps
            </Act>
          </>
        )
      )}
      <Note text={end.note} />
      <Ways setup={setup} />
    </main>
  )
}

export function YourAi({ setup }: { setup: boolean }) {
  const { ai } = useSession()
  // Setup reads nothing: a person there has connected none yet, and Connect ends setup once they do.
  useEffect(() => void (setup || ifHeld(readAi).catch(() => undefined)), [setup])
  const load = useAction(async () => void (await withSeed(readAi)))
  const end = useAction(async (id: string) =>
    withSeed(async (seed) => {
      try {
        await endConnection(seed, id, HOSTS)
      } finally {
        await readAi(seed).catch(() => undefined)
      }
    }),
  )
  return <YourAiBody setup={setup} ai={ai} load={load} end={end} />
}
