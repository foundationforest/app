// Connect an AI app: where the connector sends the browser with its request (?request=), the real
// screen of the bare /test/connect. The request is asked of its connector, only one Forest lists
// (CONNECTORS), and the person sees only its answer: the AI app's name. Then the passkey is asked as
// the screen opens (asking.ts), with Show my profiles to ask again where the browser refused it or
// the person closed it; a passkey new to this browser reads where the person stands as Start does.
// One compact column: the title, one line, the market profiles to tick (People, no market, is not
// offered), Connect and Not now right under them; centred on a laptop, from the top on a phone.
// With none, "No profiles yet." and Make your first profile, which starts one on this same screen
// (FirstProfile.tsx) and comes back with it ticked, the request asked again of its connector, so
// one past its ten minutes says so. Connect hands the AI app a key of each profile ticked, which
// ends setup if it was still open, and the device remembers the AI app at once, so Your AI lists it
// in every open tab. Then the done state, in the same compact column: a check, "Claude is
// connected", one line, the prompt to paste in a new chat (prompt.ts), read as a quote with Copy
// beside it, and Back to the AI app, which opens the AI app's own address with its code in a new tab
// and takes this tab home (flows/hand-back.ts), or to setup's next step. That code lasts a minute at
// our connector (`CODE_MS`, connector/tokens.ts), so the page goes back by itself after BACK_BY_MS if
// nobody presses: in this tab, since a browser opens no new tab without a press. Not now goes back
// through the connector, which tells the AI app no. A sign-in Forest cannot take says why, with Go to
// Home under it.

import { useCallback, useEffect, useState } from 'react'

import { type Asked, type Listed, NotConnected, RequestExpired, RequestRefused, askConnector, cleanName, connect, look, readStarted } from '../../inside/index.ts'
import { useAskOnOpen } from '../asking.ts'
import { paintOf } from '../colours.ts'
import { CONNECTORS, HOSTS } from '../config.ts'
import { standing } from '../flows/enter.ts'
import { marketLabels, named } from '../flows/profiles.ts'
import { handBack } from '../flows/hand-back.ts'
import { aiApp, readAi } from '../flows/you.ts'
import { Icon } from '../icons.tsx'
import { go as goTo } from '../router.ts'
import { Said } from '../said.ts'
import { change, enterWith, ifHeld, remembered, useSession, withSeed } from '../session.ts'
import { FIRST_PROMPT } from '../prompt.ts'
import { Act, Note, Waiting, useAction, useCopy } from '../ui.tsx'
import { FirstProfile } from './FirstProfile.tsx'

/** Why a request cannot be taken, in the person's words. */
const wrongWords = (err: unknown): string =>
  err instanceof RequestExpired
    ? 'This sign-in is too old. Start it again from your AI app.'
    : err instanceof RequestRefused
      ? 'This sign-in was used already. Start it again from your AI app.'
      : 'This sign-in is not one Forest can take. Start it again from your AI app.'

export function Connect({ request }: { request: string }) {
  const { passkey } = useSession()
  const [asked, setAsked] = useState<Asked | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const [started, setStarted] = useState<Listed[] | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [making, setMaking] = useState(false)

  const check = useCallback(async () => {
    try {
      setAsked(await askConnector(request, CONNECTORS))
      return true
    } catch (err) {
      setWrong(wrongWords(err))
      return false
    }
  }, [request])
  useEffect(() => void check(), [check])

  /** The market profiles started, `tick` ticked: People is no market, so an AI app is never handed it here. */
  const read = async (seed: Uint8Array, tick?: string) => {
    const { folders } = await readStarted(seed, HOSTS)
    const shown = new Set(marketLabels(folders.map((f) => f.label)))
    setStarted(folders.filter((f) => shown.has(f.label)))
    setPicked(new Set(tick && shown.has(tick) ? [tick] : []))
  }
  const unlock = useAskOnOpen(
    async () => {
      // Held: read with it, asking nothing.
      if (await ifHeld(async (seed) => (await read(seed), true))) return
      // Not held: any Forest passkey, never only the one this browser remembers. An AI app opens its
      // sign-in in a window of its own, whose storage may remember a passkey from an earlier try that
      // is gone; asked for that one alone, the phone says it keeps none and never offers the person's.
      const answer = await look()
      const fresh = answer.id !== remembered().passkey?.id
      const seed = await enterWith(answer)
      // A passkey new to this browser: where the person stands read and remembered as Start does, so
      // the app opened here later takes a set-up person home, never back into setup.
      if (fresh) await standing(seed).catch(() => undefined)
      await read(seed)
    },
    asked !== null && started === null,
  )
  /** Back from a first profile: the request asked again, then the profiles read, the new one ticked. */
  const backWith = useAction(async (label: string | null) => {
    setMaking(false)
    if (!(await check()) || !label) return
    setStarted(null)
    await withSeed((seed) => read(seed, label))
  })
  const [back, setBack] = useState<string | null>(null)
  const go = useAction(async () => {
    const folders = (started ?? []).filter((f) => picked.has(f.label))
    if (!folders.length) throw new Said('Pick at least one profile.')
    try {
      const { redirect, connection } = await withSeed((seed) => connect(seed, { request, trusted: CONNECTORS, folders, hosts: HOSTS }))
      if (remembered().setup === 'ai') change({ setup: 'done' })
      // Remembered at once, so Your AI lists it in every open tab; then read whole from the Profiles folder.
      change({ ai: [...(remembered().ai ?? []).filter((a) => a.id !== connection.id), aiApp(connection)] })
      void ifHeld(readAi).catch(() => undefined)
      setBack(redirect)
    } catch (err) {
      if (err instanceof NotConnected) {
        // Listed, so Your AI can end it.
        void ifHeld(readAi).catch(() => undefined)
        throw new Said('That did not finish. End this AI app on Your AI, then connect it again.')
      }
      if (err instanceof RequestExpired || err instanceof RequestRefused) throw new Said(wrongWords(err))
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
        <div className="foot">
          <Act kind="quiet" onClick={() => goTo('/', true)}>
            Go to Home
          </Act>
        </div>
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
  if (making) return <FirstProfile onBack={() => void backWith.run(null)} onStarted={(label) => void backWith.run(label)} />
  return (
    <PickProfiles
      name={name}
      started={started}
      picked={picked}
      onToggle={toggle}
      unlock={{ busy: unlock.busy || backWith.busy, note: unlock.note ?? backWith.note, run: unlock.run, words: 'Show my profiles' }}
      connect={{ busy: go.busy, note: go.note, run: () => go.run() }}
      onMake={() => setMaking(true)}
      onNo={no}
    />
  )
}

type Press = { busy: boolean; note: string | null; run: () => void }

/**
 * Connect {name}: one compact column, the title and one line, then the profiles it may use, each
 * ticked or not, with Connect and Not now right under them. Before they are read, the button that
 * asks the passkey again; with none started, "No profiles yet." and Make your first profile.
 */
export function PickProfiles({ name, started, picked, onToggle, unlock, connect, onMake, onNo }: { name: string; started: Listed[] | null; picked: Set<string>; onToggle: (label: string) => void; unlock: Press & { words: string }; connect: Press; onMake: () => void; onNo: () => void }) {
  return (
    <main className="screen open-pick">
      <div className="heading">
        <h1>Connect {name}</h1>
        <span className="sub">Pick the profiles it can use.</span>
      </div>
      {started !== null && started.length > 0 && (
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
      {started !== null && started.length === 0 && <p className="none-yet">No profiles yet.</p>}
      <div className="foot">
        {started === null ? (
          <>
            <Note text={unlock.note} />
            <Act busy={unlock.busy} onClick={unlock.run}>
              {unlock.words}
            </Act>
          </>
        ) : started.length === 0 ? (
          <Act onClick={onMake}>Make your first profile</Act>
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

/** Done: a check, "{name} is connected", the prompt to paste as a quote with Copy beside it, and Back, which goes by itself after BACK_BY_MS. */
export function Connected({ name, back }: { name: string; back: string }) {
  const { copied, copy } = useCopy(FIRST_PROMPT)
  useEffect(() => {
    const t = setTimeout(() => location.assign(back), BACK_BY_MS)
    return () => clearTimeout(t)
  }, [back])
  const known = name !== 'An AI app'
  return (
    <main className="screen open-pick connected">
      <div className="heading">
        <span className="done-mark big" aria-hidden>
          <Icon name="check" size={24} bold />
        </span>
        <h1>{name} is connected</h1>
      </div>
      <figure className="prompt">
        <figcaption className="sub">{known ? `Paste this in a new ${name} chat:` : 'Paste this in a new chat:'}</figcaption>
        <div className="quote">
          <blockquote>{FIRST_PROMPT}</blockquote>
          <Act kind="small outline" onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy'}
          </Act>
        </div>
      </figure>
      <div className="foot">
        <Act onClick={() => void handBack(back, { open: (url) => window.open(url, '_blank'), assign: (url) => location.assign(url), home: () => goTo('/', true) })}>
          Back to {known ? name : 'your AI app'}
        </Act>
      </div>
    </main>
  )
}
