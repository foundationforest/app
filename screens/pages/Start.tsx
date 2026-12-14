// Start: on the green, the mark, the name Forest, and one button, Start, which opens the browser's
// passkey window: the passkeys this device used, or, knowing none, any Forest passkey. If it closes
// with nothing picked, Start stays and two ways show under it: I'm new, which makes a passkey, and I
// already use Forest, which asks again for any Forest passkey, a phone's through its QR code too. A
// passkey that answers takes the person in (flows/enter.ts). In a browser where passkeys cannot work,
// the screen says so in place of the buttons, with the page's address to copy.

import { useEffect, useState } from 'react'

import { NoAnswer, ask, browserRefusal, make } from '../../inside/index.ts'
import { known } from '../../test-page/known.ts'
import { enter } from '../flows/enter.ts'
import { Icon } from '../icons.tsx'
import { Mark } from '../mark.tsx'
import { sentence } from '../said.ts'
import { enterWith } from '../session.ts'
import { Act, Note, useAction, useCopy } from '../ui.tsx'
import { Wordmark } from '../wordmark.tsx'

export function Start() {
  const [ways, setWays] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  useEffect(() => {
    void browserRefusal().then((r) => r && setRefused(sentence(r)))
  }, [])

  const inWith = async (answer: Parameters<typeof enterWith>[0]) => enter(await enterWith(answer))
  const tried = async (asking: () => Promise<void>) => {
    try {
      await asking()
    } catch (err) {
      if (err instanceof NoAnswer) return setWays(true)
      throw err
    }
  }

  const start = useAction(() => tried(async () => inWith(await ask({ allow: known() }))))
  const already = useAction(() => tried(async () => inWith(await ask())))
  const isNew = useAction(async () => inWith(await make({ exclude: known().map((k) => k.id) })))
  const busy = start.busy || already.busy || isNew.busy
  const note = start.note ?? already.note ?? isNew.note

  return (
    <main className="start">
      <div className="fill" />
      <div className="brand">
        <Mark size={104} />
        <h1>
          <Wordmark />
        </h1>
      </div>
      <div className="fill" />
      {refused ? (
        <NoPasskeys why={refused} />
      ) : (
        <div className="stack">
          <Note text={note} />
          <Act busy={start.busy} disabled={busy} onClick={() => start.run()}>
            Start
          </Act>
          {ways && (
            <>
              <Act kind="outline" busy={isNew.busy} disabled={busy} onClick={() => isNew.run()}>
                I'm new
              </Act>
              <Act kind="outline" busy={already.busy} disabled={busy} onClick={() => already.run()}>
                I already use Forest
              </Act>
            </>
          )}
        </div>
      )}
    </main>
  )
}

/** Passkeys don't work here: why, and this page's address to open in another browser. */
function NoPasskeys({ why }: { why: string }) {
  const { copied, copy } = useCopy(location.href)
  return (
    <section className="stack" aria-label="Passkeys don't work here">
      <h2>Passkeys don't work here</h2>
      <p className="soft">{why}</p>
      <Act onClick={() => void copy()}>
        <Icon name={copied ? 'check' : 'copy'} bold /> {copied ? 'Copied' : 'Copy link'}
      </Act>
    </section>
  )
}
