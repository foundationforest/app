// Your AI, from You: a row for each AI app connected, its name, how many profiles it has, and End,
// pressed twice; with none, one line. Then Connect an AI, which opens Connect your AI. The list is
// what the device remembers, read again once the seed is held; never read, one button reads it.

import { useEffect } from 'react'

import { endConnection } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { readAi } from '../flows/you.ts'
import { go } from '../router.ts'
import { type AiApp, ifHeld, useSession, withSeed } from '../session.ts'
import { Act, Note, Top, useAction, useTwoTap } from '../ui.tsx'

const count = (n: number) => (n === 1 ? '1 profile' : `${n} profiles`)

/** The page as drawn, from the AI apps as last read. */
export function YourAiBody({ ai, load, end }: { ai: AiApp[] | null; load: { busy: boolean; note: string | null; run: () => void }; end: { busy: boolean; note: string | null; run: (id: string) => void } }) {
  const sure = useTwoTap()
  return (
    <main className="page">
      <Top title="Your AI" back="/you" />
      {ai === null ? (
        <>
          <Note text={load.note} />
          <Act kind="outline" busy={load.busy} onClick={load.run}>
            Show my AI apps
          </Act>
        </>
      ) : ai.length === 0 ? (
        <p className="soft">No AI connected yet.</p>
      ) : (
        <ul className="rows card">
          {ai.map((a) => (
            <li key={a.id} className="row">
              <span className="two">
                <strong>{a.name}</strong>
                <span className="soft small">{a.ending ? 'Ending' : count(a.profiles)}</span>
              </span>
              <Act kind="small" busy={end.busy} onClick={() => sure.tap(a.id) && end.run(a.id)}>
                {sure.armed === a.id ? 'Tap to end' : 'End'}
              </Act>
            </li>
          ))}
        </ul>
      )}
      <Note text={end.note} />
      <Act onClick={() => go('/ai')}>Connect an AI</Act>
    </main>
  )
}

export function YourAi() {
  const { ai } = useSession()
  useEffect(() => void ifHeld(readAi).catch(() => undefined), [])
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
  return <YourAiBody ai={ai} load={load} end={end} />
}
