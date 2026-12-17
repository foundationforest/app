// Getting in. Start: the mark, the name and one button, Start, which opens the browser's own window
// with every Forest passkey this browser or its password manager keeps, and a phone where the browser
// offers one (look). One picked takes the person in, setup going on where they stand
// (flows/enter.ts). None there, or the window closed, which a browser does not tell apart: the
// screen changes to one line, that this makes a new Forest, so a person who closed the window by
// mistake sees it before making a second one, and one button that makes a new Forest passkey, a press
// of its own since a browser makes one only from a fresh press; the back arrow goes to Start, one
// small link, Use a saved passkey, opens the window again, and another opens Forest with the 24 words
// and a backup passkey made for them (flows/words.ts). The first press excludes every passkey this
// device used, so a password manager that keeps one says so; the line then says to tap again, and
// that press makes a new Forest in it all the same. A line Start was given as the device was
// forgotten shows once above the button. In a browser where passkeys cannot work, the screen says
// so, with the page's address to copy.

import { useEffect, useState } from 'react'

import { NoAnswer, type Passkey, SameManager, browserRefusal, look, make } from '../../inside/index.ts'
import { known } from '../../test-page/known.ts'
import { enter } from '../flows/enter.ts'
import { backupFromWords } from '../flows/words.ts'
import { Mark } from '../mark.tsx'
import { Said, sentence } from '../said.ts'
import { enterWith, takeFarewell } from '../session.ts'
import { Act, Back, Note, useAction, useCopy } from '../ui.tsx'
import { Wordmark } from '../wordmark.tsx'

type At = 'start' | 'new' | 'words'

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
  const [said] = useState(takeFarewell)
  useEffect(() => {
    void browserRefusal().then((r) => r && setRefused(sentence(r)))
  }, [])

  const inWith = async (answer: Passkey) => enter(await enterWith(answer))
  const start = useAction(async () => {
    let answer: Passkey
    try {
      answer = await look()
    } catch (err) {
      if (err instanceof NoAnswer) return setAt('new')
      throw err
    }
    await inWith(answer)
  })

  if (refused) return <NoPasskeys />
  if (at === 'words') return <Words onBack={() => setAt('new')} inWith={inWith} />
  if (at === 'new') return <MakeNew onBack={() => setAt('start')} onWords={() => setAt('words')} inWith={inWith} />

  return (
    <main className="screen roomy open-top start-screen">
      <Brand />
      <div className="actions">
        {said && !start.note && (
          <p className="soft said" role="status">
            {said}
          </p>
        )}
        <Note text={start.note} />
        <Act busy={start.busy} onClick={() => start.run()}>
          Start
        </Act>
      </div>
    </main>
  )
}

/**
 * No Forest passkey picked: one line, that this makes a new Forest, and the button that makes its
 * passkey. The first press excludes every passkey this device used, so a password manager that keeps
 * one refuses (SameManager); the line then says so, and the next press makes a new Forest there all
 * the same, as the person asked twice. Use a saved passkey opens the browser's window again; the 24
 * words, one small link more.
 */
export function MakeNew({ onBack, onWords, inWith }: { onBack: () => void; onWords: () => void; inWith: (answer: Passkey) => Promise<void> }) {
  const [again, setAgain] = useState(false)
  const go = useAction(async () => {
    let answer: Passkey
    try {
      answer = await make({ exclude: again ? [] : known().map((k) => k.id) })
    } catch (err) {
      // Closed: the screen stays as it is.
      if (err instanceof NoAnswer) return
      if (err instanceof SameManager) {
        setAgain(true)
        throw new Said('This password manager already keeps a Forest passkey. Use a saved passkey, or tap again to make a new Forest passkey.')
      }
      throw err
    }
    await inWith(answer)
  })
  const saved = useAction(async () => {
    let answer: Passkey
    try {
      answer = await look()
    } catch (err) {
      // Closed again: this screen stays.
      if (err instanceof NoAnswer) return
      throw err
    }
    await inWith(answer)
  })
  const busy = go.busy || saved.busy
  return (
    <main className="screen roomy start-screen">
      <Back to={onBack} />
      <Brand />
      <div className="actions">
        <p className="soft said">This makes a new Forest.</p>
        <Note text={go.note ?? saved.note} />
        <Act busy={go.busy} disabled={saved.busy} onClick={() => go.run()}>
          Make a new Forest passkey
        </Act>
        <Act kind="quiet" busy={saved.busy} disabled={go.busy} onClick={() => saved.run()}>
          Use a saved passkey
        </Act>
        <Act kind="quiet" disabled={busy} onClick={onWords}>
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
