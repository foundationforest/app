// Getting in. Start: the mark, the name, Start and I already use Forest. Start asks for a passkey
// this device used, or, knowing none, makes a Forest passkey in the one tap. I already use Forest
// asks for any Forest passkey, a phone's through its QR code too. A passkey window closed with
// nothing picked leads to Already: Use my passkey asks again, Use my 24 words opens Forest with the
// words and a backup passkey made for them (flows/words.ts). A passkey that answers takes the person
// in (flows/enter.ts). In a browser where passkeys cannot work, the screen says so, with the page's
// address to copy.

import { useEffect, useState } from 'react'

import { NoAnswer, type Passkey, ask, browserRefusal, make } from '../../inside/index.ts'
import { known } from '../../test-page/known.ts'
import { enter } from '../flows/enter.ts'
import { backupFromWords } from '../flows/words.ts'
import { Mark } from '../mark.tsx'
import { sentence } from '../said.ts'
import { enterWith } from '../session.ts'
import { Act, Back, Note, useAction, useCopy } from '../ui.tsx'
import { Wordmark } from '../wordmark.tsx'

type At = 'start' | 'already' | 'words'

/** The mark and the name, in the middle. */
export function Brand({ size = 84 }: { size?: number }) {
  return (
    <div className="brand">
      <Mark size={size} />
      <Wordmark />
    </div>
  )
}

export function Start() {
  const [at, setAt] = useState<At>('start')
  const [refused, setRefused] = useState<string | null>(null)
  useEffect(() => {
    void browserRefusal().then((r) => r && setRefused(sentence(r)))
  }, [])

  const inWith = async (answer: Passkey) => enter(await enterWith(answer))
  /** A passkey window that closed with nothing picked leads to Already. */
  const orAlready = async (asking: () => Promise<Passkey>) => {
    let answer: Passkey
    try {
      answer = await asking()
    } catch (err) {
      if (err instanceof NoAnswer) return setAt('already')
      throw err
    }
    await inWith(answer)
  }

  const start = useAction(() => orAlready(() => (known().length ? ask({ allow: known() }) : make())))
  const already = useAction(() => orAlready(() => ask()))

  if (refused) return <NoPasskeys />
  if (at === 'words') return <Words onBack={() => setAt('already')} inWith={inWith} />
  if (at === 'already') return <Already onBack={() => setAt('start')} inWith={inWith} onWords={() => setAt('words')} />

  const busy = start.busy || already.busy
  return (
    <main className="screen roomy open-top start-screen">
      <Brand />
      <div className="actions">
        <Note text={start.note ?? already.note} />
        <Act busy={start.busy} disabled={busy} onClick={() => start.run()}>
          Start
        </Act>
        <Act kind="quiet" busy={already.busy} disabled={busy} onClick={() => already.run()}>
          I already use Forest
        </Act>
      </div>
    </main>
  )
}

/** After a passkey window closed: ask again, or come in with the 24 words. */
export function Already({ onBack, onWords, inWith }: { onBack: () => void; onWords: () => void; inWith: (answer: Passkey) => Promise<void> }) {
  const use = useAction(async () => {
    try {
      await inWith(await ask())
    } catch (err) {
      // Closed again: the screen stays as it is.
      if (!(err instanceof NoAnswer)) throw err
    }
  })
  return (
    <main className="screen roomy start-screen">
      <Back to={onBack} />
      <Brand />
      <div className="actions">
        <Note text={use.note} />
        <Act busy={use.busy} onClick={() => use.run()}>
          Use my passkey
        </Act>
        <Act kind="quiet" disabled={use.busy} onClick={onWords}>
          Use my 24 words
        </Act>
      </div>
    </main>
  )
}

/** The 24 words, typed or pasted, then a backup passkey made for them. */
export function Words({ onBack, inWith }: { onBack: () => void; inWith: (answer: Passkey) => Promise<void> }) {
  const [text, setText] = useState('')
  const go = useAction(async () => {
    try {
      await inWith(await backupFromWords(text))
    } catch (err) {
      if (!(err instanceof NoAnswer)) throw err
    }
  })
  return (
    <main className="screen">
      <Back to={onBack} />
      <h1 id="words-title">Your 24 words</h1>
      <textarea
        className="words-in"
        aria-labelledby="words-title"
        placeholder="Type or paste them, in order"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="foot">
        <Note text={go.note} />
        <Act busy={go.busy} disabled={!text.trim()} onClick={() => go.run()}>
          Continue
        </Act>
      </div>
    </main>
  )
}

/** Passkeys don't work here: open Forest in a different browser, with this page's address to copy. */
export function NoPasskeys() {
  const { copied, copy } = useCopy(location.href)
  return (
    <main className="screen roomy open-top">
      <div className="brand no-passkeys">
        <Mark size={64} />
        <Wordmark />
        <div className="told">
          <h2>Passkeys don't work here</h2>
          <p className="sub">Open Forest in a different browser.</p>
        </div>
      </div>
      <div className="actions">
        <Act kind="outline" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy link'}
        </Act>
      </div>
    </main>
  )
}
