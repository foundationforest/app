// Getting in. Start: the mark, the name, one button, Start, and under it one quiet link, I already
// use Forest. Most people pressing Start are new, so Start makes a new Forest passkey from the same
// press (flows/enter.ts then shows setup). Where the browser can tell without a window that it keeps
// a Forest passkey (Chrome), Start offers those first in its window (lookQuietly): one picked takes
// the person in, setup going on where they stand; closed with none picked, nothing is made, and the
// line says the next press makes a new Forest. Where it cannot tell (Safari, Firefox), Start makes
// one at once. The make excludes every passkey this device used, so a password manager that keeps
// one refuses; the line then says so, and the next press makes a new Forest there all the same.
// Where the passkey made gives its secret only to a press of its own (Safari's), the make leaves
// it unopened: Start keeps its id, the button reads Open my passkey, and that press opens exactly
// it, by its id, so a second passkey is never made.
// I already use Forest opens the browser's own window with every Forest passkey it or its password
// manager keeps, and a phone where it offers one (look); closed, a screen with Use a saved passkey,
// which opens it again, and Use my 24 words, which opens Forest with the words and a backup passkey
// made for them (flows/words.ts). A line Start was given as the device was forgotten shows once
// above the button. In a browser where passkeys cannot work, the screen says so, with the page's
// address to copy.

import { useEffect, useState } from 'react'

import { type Known, MadeNotOpened, NoAnswer, type Passkey, SameManager, ask, browserRefusal, look, lookQuietly, make } from '../../inside/index.ts'
import { known, remember } from '../../test-page/known.ts'
import { enter } from '../flows/enter.ts'
import { backupFromWords } from '../flows/words.ts'
import { Mark } from '../mark.tsx'
import { Said, sentence } from '../said.ts'
import { enterWith, takeFarewell } from '../session.ts'
import { Act, Back, Note, useAction, useCopy } from '../ui.tsx'
import { Wordmark } from '../wordmark.tsx'

type At = 'start' | 'saved' | 'words'

/** The mark and the name, in the middle. */
export function Brand({ size = 84 }: { size?: number }) {
  return (
    <div className="brand">
      <Mark size={size} />
      <Wordmark />
    </div>
  )
}

/** I already use Forest, and Use a saved passkey: the browser's window, every Forest passkey it keeps; closed, `onNone`. */
function useSaved(inWith: (answer: Passkey) => Promise<void>, onNone: () => void) {
  return useAction(async () => {
    let answer: Passkey
    try {
      answer = await look()
    } catch (err) {
      if (err instanceof NoAnswer) return onNone()
      throw err
    }
    await inWith(answer)
  })
}

export function Start() {
  const [at, setAt] = useState<At>('start')
  const [refused, setRefused] = useState<string | null>(null)
  const [said] = useState(takeFarewell)
  // The person was told the next press makes a new Forest beside one this browser keeps: it excludes nothing.
  const [again, setAgain] = useState(false)
  // A passkey Start made that did not open (Safari's gives its secret only to a press of its own, which the make's press no longer is): kept by its id, so the next press opens it, and never makes another.
  const [made, setMade] = useState<Known | null>(null)
  useEffect(() => {
    void browserRefusal().then((r) => r && setRefused(sentence(r)))
  }, [])

  const inWith = async (answer: Passkey) => enter(await enterWith(answer))
  const start = useAction(async () => {
    let answer: Passkey | null = null
    if (!again) {
      try {
        answer = await lookQuietly()
      } catch (err) {
        if (!(err instanceof NoAnswer)) throw err
        setAgain(true)
        throw new Said('Nothing was picked. Tap Start again to make a new Forest.')
      }
    }
    if (!answer) {
      try {
        answer = await make({ exclude: again ? [] : known().map((k) => k.id) })
      } catch (err) {
        // Closed: nothing made, and the screen stays as it is.
        if (err instanceof NoAnswer) return
        if (err instanceof SameManager) {
          setAgain(true)
          throw new Said('This password manager already keeps a Forest passkey. Tap Start again to make a new Forest.')
        }
        if (err instanceof MadeNotOpened) {
          // The passkey stays, kept by its id: the next press opens exactly it.
          const k = { id: err.id, kind: err.kind }
          remember(k)
          setMade(k)
          throw new Said('Your new passkey is made. Tap Open my passkey to use it.')
        }
        throw err
      }
    }
    await inWith(answer)
  })
  // Open my passkey: the one just made, by its id, from a press of its own. Closed, it stays offered.
  const open = useAction(async () => {
    if (!made) return
    let answer: Passkey
    try {
      answer = await ask({ allow: [made] })
    } catch (err) {
      if (err instanceof NoAnswer) throw new Said('Nothing answered. Tap Open my passkey again.')
      throw err
    }
    await inWith(answer)
  })
  const saved = useSaved(inWith, () => setAt('saved'))

  if (refused) return <NoPasskeys />
  if (at === 'words') return <Words onBack={() => setAt('saved')} inWith={inWith} />
  if (at === 'saved') return <Saved onBack={() => setAt('start')} onWords={() => setAt('words')} inWith={inWith} />

  const note = start.note ?? open.note ?? saved.note
  return (
    <main className="screen roomy open-top start-screen">
      <Brand />
      <div className="actions">
        {said && !note && (
          <p className="soft said" role="status">
            {said}
          </p>
        )}
        <Note text={note} />
        {made ? (
          <Act busy={open.busy} disabled={saved.busy} onClick={() => open.run()}>
            Open my passkey
          </Act>
        ) : (
          <Act busy={start.busy} disabled={saved.busy} onClick={() => start.run()}>
            Start
          </Act>
        )}
        <Act kind="quiet" busy={saved.busy} disabled={start.busy || open.busy} onClick={() => saved.run()}>
          I already use Forest
        </Act>
      </div>
    </main>
  )
}

/**
 * I already use Forest, with none picked: Use a saved passkey opens the browser's window again, and
 * the 24 words, one small link more. The back arrow goes to Start.
 */
export function Saved({ onBack, onWords, inWith }: { onBack: () => void; onWords: () => void; inWith: (answer: Passkey) => Promise<void> }) {
  // Closed again: this screen stays.
  const saved = useSaved(inWith, () => undefined)
  return (
    <main className="screen roomy start-screen">
      <Back to={onBack} />
      <Brand />
      <div className="actions">
        <p className="soft said">Nothing was picked.</p>
        <Note text={saved.note} />
        <Act busy={saved.busy} onClick={() => saved.run()}>
          Use a saved passkey
        </Act>
        <Act kind="quiet" disabled={saved.busy} onClick={onWords}>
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
