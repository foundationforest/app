// Connect an AI app: where the connector sends the browser with its request (?request=), the real
// screen of the bare /test/connect. The request is asked of its connector, only one Forest lists
// (CONNECTORS), and the person sees only its answer: the AI app's name. They get in with their
// passkey if they are not in yet, tick the profiles it may use, and Connect hands it a key of each
// and goes back to the AI app; No goes back through the connector, which tells the AI app no.

import { useEffect, useState } from 'react'

import { type Asked, type Listed, NotConnected, RequestExpired, RequestRefused, askConnector, ask, cleanName, connect, readStarted } from '../../inside/index.ts'
import { known } from '../../test-page/known.ts'
import { CONNECTORS, HOSTS } from '../config.ts'
import { named } from '../flows/profiles.ts'
import { Icon } from '../icons.tsx'
import { Mark } from '../mark.tsx'
import { Said } from '../said.ts'
import { enterWith, useSession, withSeed } from '../session.ts'
import { Act, Note, Waiting, useAction } from '../ui.tsx'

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
    const mine = folders.filter((f) => f.label !== '')
    setStarted(mine)
    setPicked(new Set())
  }
  const unlock = useAction(async () => {
    if (passkey) return withSeed(read)
    await read(await enterWith(await ask({ allow: known() })))
  })
  const go = useAction(async () => {
    const folders = (started ?? []).filter((f) => picked.has(f.label))
    if (!folders.length) throw new Said('Pick at least one profile.')
    try {
      const { redirect } = await withSeed((seed) => connect(seed, { request, trusted: CONNECTORS, folders, hosts: HOSTS }))
      location.assign(redirect)
    } catch (err) {
      if (err instanceof NotConnected) throw new Said('That did not finish. End this AI app on Your AI, then connect it again.')
      throw err
    }
  })
  const no = () => asked && location.assign(`${asked.connector}/denied?request=${encodeURIComponent(request)}`)
  const name = asked ? (cleanName(asked.name) ?? 'An AI app') : ''

  return (
    <main className="page connect">
      <div className="brandbar center">
        <Mark size={40} />
      </div>
      {wrong ? (
        <p className="lead center">{wrong}</p>
      ) : !asked ? (
        <Waiting />
      ) : (
        <>
          <h1 className="center">Connect {name}</h1>
          <p className="lead center">{name} asks to act in the profiles you pick. It gets a key to each, and nothing else. You can end it any time on Your AI.</p>
          {started === null ? (
            <>
              <div className="fill" />
              <div className="foot">
                <Note text={unlock.note} />
                <Act busy={unlock.busy} onClick={() => unlock.run()}>
                  {passkey ? 'Show my profiles' : 'I already use Forest'}
                </Act>
                <Act kind="quiet" onClick={no}>
                  No
                </Act>
              </div>
            </>
          ) : (
            <>
              {started.length === 0 ? (
                <p className="soft center">You have no profiles yet. Start one in Forest first, then connect again.</p>
              ) : (
                <ul className="rows card">
                  {started.map((f) => {
                    const n = named(f.label)
                    const on = picked.has(f.label)
                    return (
                      <li key={f.label}>
                        <label className="row tick">
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => {
                              const next = new Set(picked)
                              if (on) next.delete(f.label)
                              else next.add(f.label)
                              setPicked(next)
                            }}
                          />
                          <span className="check-icon">
                            <Icon name={n.icon} />
                          </span>
                          <span className="two">
                            <strong>{n.market}</strong>
                            <span className="soft small">{n.role}</span>
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              )}
              <div className="fill" />
              <div className="foot">
                <Note text={go.note} />
                <Act busy={go.busy} disabled={picked.size === 0} onClick={() => go.run()}>
                  Connect
                </Act>
                <Act kind="quiet" onClick={no}>
                  No
                </Act>
              </div>
            </>
          )}
        </>
      )}
    </main>
  )
}
