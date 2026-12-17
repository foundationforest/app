// Connect an AI app: where the connector sends the browser with its request (?request=), the real
// screen of the bare /test/connect. The request is asked of its connector, only one Forest lists
// (CONNECTORS), and the person sees only its answer: the AI app's name. They get in with their
// passkey if they are not in yet, where they stand read as Start reads it, tick the market profiles
// it may use (People, no market, is not offered), and Connect hands it a key of each, which ends
// setup if it was still open. Then the done state: one prompt to copy into the AI app (prompt.ts),
// with Copy, and Back to the AI app, which goes back with its code. That code lasts a minute at our
// connector (`CODE_MS`, connector/tokens.ts), so the page goes back by itself after BACK_BY_MS if
// nobody presses. Not now goes back through the connector, which tells the AI app no.

import { useEffect, useState } from 'react'

import { type Asked, type Listed, NotConnected, RequestExpired, RequestRefused, askConnector, ask, cleanName, connect, readStarted } from '../../inside/index.ts'
import { known } from '../../test-page/known.ts'
import { paintOf } from '../colours.ts'
import { CONNECTORS, HOSTS } from '../config.ts'
import { standing } from '../flows/enter.ts'
import { marketLabels, named } from '../flows/profiles.ts'
import { Icon } from '../icons.tsx'
import { Said } from '../said.ts'
import { change, enterWith, remembered, useSession, withSeed } from '../session.ts'
import { FIRST_PROMPT } from '../prompt.ts'
import { Act, Note, Waiting, useAction, useCopy } from '../ui.tsx'

export function Connect({ request }: { request: string }) {
  const { passkey } = useSession()
  const [asked, setAsked] = useState<Asked | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const [started, setStarted] = useState<Listed[] | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())

  useEffect(() => {
    askConnector(request, CONNECTORS).then(setAsked, (err) =>
      setWrong(
        err instanceof RequestExpired
          ? 'This sign-in is too old. Start it again from your AI app.'
          : err instanceof RequestRefused
            ? 'This sign-in was used already. Start it again from your AI app.'
            : 'This sign-in is not one Forest can take. Start it again from your AI app.',
      ),
    )
  }, [request])

  const read = async (seed: Uint8Array) => {
    const { folders } = await readStarted(seed, HOSTS)
    // The market profiles: People is no market, so an AI app is never handed it here.
    const shown = new Set(marketLabels(folders.map((f) => f.label)))
    setStarted(folders.filter((f) => shown.has(f.label)))
    setPicked(new Set())
  }
  const unlock = useAction(async () => {
    if (passkey) return withSeed(read)
    const seed = await enterWith(await ask({ allow: known() }))
    // A passkey new to this browser: where the person stands read and remembered as Start does, so
    // the app opened here later takes a set-up person home, never back into setup.
    await standing(seed).catch(() => undefined)
    await read(seed)
  })
  const [back, setBack] = useState<string | null>(null)
  const go = useAction(async () => {
    const folders = (started ?? []).filter((f) => picked.has(f.label))
    if (!folders.length) throw new Said('Pick at least one profile.')
    try {
      const { redirect } = await withSeed((seed) => connect(seed, { request, trusted: CONNECTORS, folders, hosts: HOSTS }))
      if (remembered().setup === 'ai') change({ setup: 'done' })
      setBack(redirect)
    } catch (err) {
      if (err instanceof NotConnected) throw new Said('That did not finish. End this AI app on Your AI, then connect it again.')
      throw err
    }
  })
  const no = () => asked && location.assign(`${asked.connector}/denied?request=${encodeURIComponent(request)}`)
  const name = asked ? (cleanName(asked.name) ?? 'An AI app') : ''
  const toggle = (label: string) => {
    const next = new Set(picked)
    if (next.has(label)) next.delete(label)
    else next.add(label)
    setPicked(next)
  }

  if (wrong) {
    return (
      <main className="screen open-pick">
        <p className="sub">{wrong}</p>
      </main>
    )
  }
  if (!asked) {
    return (
      <main className="screen open-pick">
        <Waiting />
      </main>
    )
  }
  if (back) return <Connected name={name} back={back} />
  return (
    <PickProfiles
      name={name}
      started={started}
      picked={picked}
      onToggle={toggle}
      unlock={{ busy: unlock.busy, note: unlock.note, run: () => unlock.run(), words: 'Show my profiles' }}
      connect={{ busy: go.busy, note: go.note, run: () => go.run() }}
      onNo={no}
    />
  )
}

type Press = { busy: boolean; note: string | null; run: () => void }

/** Connect {name}: the profiles it may use, each ticked or not; Connect; Not now. Before they are read, the button that asks the passkey. */
export function PickProfiles({ name, started, picked, onToggle, unlock, connect, onNo }: { name: string; started: Listed[] | null; picked: Set<string>; onToggle: (label: string) => void; unlock: Press & { words: string }; connect: Press; onNo: () => void }) {
  return (
    <main className="screen open-pick">
      <div className="heading">
        <h1>Connect {name}</h1>
        <span className="sub">Pick the profiles it can use.</span>
      </div>
      {started === null ? null : started.length === 0 ? (
        <p className="sub">You have no profiles yet. Start one in Forest first, then connect again.</p>
      ) : (
        <ul className="pick-list">
          {started.map((f) => {
            const n = named(f.label)
            return (
              <li key={f.label}>
                <label>
                  <span className={`role-tile ${paintOf(f.label)}`}>
                    <Icon name={n.icon} size={23} weight="fill" />
                  </span>
                  <span className="named">
                    <strong>{n.market}</strong>
                    <span>{n.role.toLowerCase()}</span>
                  </span>
                  <input type="checkbox" className="pick" checked={picked.has(f.label)} onChange={() => onToggle(f.label)} />
                </label>
              </li>
            )
          })}
        </ul>
      )}
      <div className="foot">
        {started === null ? (
          <>
            <Note text={unlock.note} />
            <Act busy={unlock.busy} onClick={unlock.run}>
              {unlock.words}
            </Act>
          </>
        ) : (
          <>
            <Note text={connect.note} />
            <Act busy={connect.busy} disabled={picked.size === 0} onClick={connect.run}>
              Connect
            </Act>
          </>
        )}
        <Act kind="quiet" onClick={onNo}>
          Not now
        </Act>
      </div>
    </main>
  )
}

/** How long the done state waits for Back before going back by itself: under the minute the connector's code lasts. */
export const BACK_BY_MS = 45_000

/** Done: the prompt to copy into the AI app, with Copy, and Back to it, which goes by itself after BACK_BY_MS. */
export function Connected({ name, back }: { name: string; back: string }) {
  const { copied, copy } = useCopy(FIRST_PROMPT)
  useEffect(() => {
    const t = setTimeout(() => location.assign(back), BACK_BY_MS)
    return () => clearTimeout(t)
  }, [back])
  return (
    <main className="screen open-pick connected">
      <div className="heading">
        <h1>{name} is connected</h1>
        <span className="sub">Copy this into it to start.</span>
      </div>
      <figure className="prompt card">
        <blockquote>{FIRST_PROMPT}</blockquote>
        <Act kind="small outline" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy'}
        </Act>
      </figure>
      <div className="foot">
        <Act onClick={() => location.assign(back)}>Back to {name === 'An AI app' ? 'your AI app' : name}</Act>
      </div>
    </main>
  )
}
