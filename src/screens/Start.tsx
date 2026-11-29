// Start: on the strong green (the soft green in the dark look), the mark, the name Forest
// (wordmark.tsx), and one white button, Start, on a phone and a laptop alike. One tap finds the
// person's passkey or makes one:
// - this device knows Forest passkeys: they are asked for (passkey.ts, `ask`, allowCredentials);
// - it knows none, and the browser can look quietly (Chrome 149 and later, `quietWorks`): a passkey
//   this device's managers hold, asked with `uiMode: 'immediate'` (`askQuietly`), answers through
//   the browser's own sign-in window; with none, the browser says so at once, showing nothing;
// - otherwise, or after that none: a passkey made (`make`), the browser's create window, in the same
//   tap, since the quiet ask uses none of it; unless the quiet ask took a second or more
//   (`CLOSED_AFTER_MS`), when the person saw the sign-in window and closed it: then as below.
// A window closed with nothing chosen, or a known passkey that doesn't answer: Start stays, white,
// as it was, with I already use Forest under it, outlined, and no other words; Start runs the same
// steps again. The browser's own windows offer their other ways (a phone's QR code among them); the
// app never redraws them. A passkey that answers takes the person in: to Home, or to where setup was
// left.
//
// What Start says next takes its button's place, under the mark, never floating:
// - No passkey found, after I already use Forest (any Forest passkey: synced ones, or a phone's QR
//   code) found nothing: Try again, or Type my 24 words (ImportWords.tsx), the one door to the
//   words, which open a Forest that is there already, never a second one; and, quietly under them,
//   Back, to Start's button;
// - This passkey has never been verified, for a passkey met here (not one made in this visit) whose
//   seed holds no stamp and no profile: Continue to verification, white, or Delete passkey, red,
//   which tells the browser it's gone (signalUnknownCredential), forgets this device, and goes back
//   to Start's button;
// - Save a passkey on this device?, once, after a passkey on another device (a phone through the QR
//   code) let a verified person in, so each unlock here doesn't ask that phone again: Save makes one
//   here and adds it (adding.ts); Not now goes on. Not while an AI app's login waits.
// - Passkeys don't work here, in place of all of it, in a browser where they can't (no WebAuthn, no
//   PRF, or an app's own browser: passkey.ts, `passkeysWork`): Open Forest in a different browser,
//   and Copy link, which copies this page's address and says Copied a moment.
//
// Every button on Start asks the passkey, so none shows the unlock icon; Save does, its one button
// that asks where the one beside it doesn't. Nobody is in yet, so Start drops any seed still held
// (held.ts) as it opens. The seed a passkey gives is held from then, so the verification and the first
// profiles ask again only once 15 minutes went by with nothing done. A passkey that answers is
// followed first: one added to a first names the person's seed in its seed entry, and that one is held
// (flows/seed.ts). A passkey just made names none: it is a first passkey, made for this device, which
// the device notes with its manager's name, for Passkeys (device.ts). Someone whose passkey is
// elsewhere and who makes one by mistake meets it at Get verified, whose similar-face answer offers I
// already use Forest (Verify.tsx).

import { type ReactNode, useEffect, useState } from 'react'

import { addPasskey } from '../adding.ts'
import { config } from '../config.ts'
import { FIRST, noteMade, passkeys, unknowPasskey } from '../device.ts'
import { follow } from '../flows/seed.ts'
import { type Entered, enter } from '../flows/start.ts'
import { forgetDevice } from '../forget.ts'
import { drop as dropSeed, hold } from '../held.ts'
import { Icon } from '../icons.tsx'
import { makerOf } from '../managers.ts'
import { Loader, Mark } from '../mark.tsx'
import { CLOSED_AFTER_MS, NoAnswer, type Passkey, ask, askQuietly, drop, make, passkeysWork, quietWorks, withSeed } from '../passkey.ts'
import { proveInWorker } from '../proof/prove.ts'
import { Line, UnlockIcon, useAction } from '../ui.tsx'
import { Wordmark } from '../wordmark.tsx'

type Props = {
  onEntered: (entered: Entered, passkey: string) => void
  onWords: () => void
  /** An AI app's login waits: no Save a passkey on this device?. */
  connecting?: boolean
  /** Back from Your 24 words: No passkey found, open. */
  noPasskey?: boolean
}

/** What Start's place says: Start again with I already use Forest under it, No passkey found, This passkey has never been verified, Save a passkey on this device?. */
type Open = 'again' | 'none' | 'never' | 'save'

/** The passkeys made in this visit, in the page's memory: never asked about as never verified, however often Start is opened again. */
const madeThisVisit = new Set<string>()

export function Start({ onEntered, onWords, connecting = false, noPasskey = false }: Props) {
  // Read at each draw: a passkey made here is known from the moment it answers (flows/start.ts).
  const known = passkeys()
  // What Start's place says, in place of its button, or beside it.
  const [asked, setAsked] = useState<Open | null>(noPasskey ? 'none' : null)
  // The passkey that let the person in, while Save a passkey on this device? or This passkey has never been verified waits, and where it stands.
  const [met, setMet] = useState<{ id: string; entered: Entered } | null>(null)
  // Whether passkeys can work in this browser, and whether it can look for one quietly: unknown until it says.
  const [works, setWorks] = useState<boolean | null>(null)
  const [quiet, setQuiet] = useState<boolean | null>(null)
  useEffect(() => {
    dropSeed()
    let live = true
    void passkeysWork().then((w) => live && setWorks(w))
    void quietWorks().then((q) => live && setQuiet(q))
    return () => void (live = false)
  }, [])

  /** A passkey answered: the seed it stands for held, and where the person stands. From another device, Save a passkey on this device? first; one met here whose seed was never verified, its question. */
  const entered = async (passkey: Passkey, from: { elsewhere?: boolean; made?: boolean }) => {
    if (from.made) madeThisVisit.add(passkey.id)
    hold(passkey.id, passkey.seed)
    const to = await withSeed(passkey.id, (seed) => enter(config, { id: passkey.id, seed }, proveInWorker))
    if (to.to === 'profiles' && from.elsewhere && !connecting) {
      setMet({ id: passkey.id, entered: to })
      return setAsked('save')
    }
    if (to.to === 'verify' && to.never && !madeThisVisit.has(passkey.id)) {
      setMet({ id: passkey.id, entered: to })
      return setAsked('never')
    }
    onEntered(to, passkey.id)
  }

  /** A passkey asked for answered: its seed followed, then in. */
  const answered = async (passkey: Passkey) => entered({ id: passkey.id, seed: await follow(config.host, passkey.seed) }, { elsewhere: passkey.elsewhere === true })

  /**
   * Start: the passkeys this device knows; else, where the browser can, one asked quietly; else, or
   * with none, one made, in the same tap. A window closed, or a known one that doesn't answer: Start
   * again, with I already use Forest.
   */
  const starting = useAction(async () => {
    try {
      if (known.length) return await answered(await ask({ allow: known }))
      if (quiet) {
        const found = await askQuietly()
        if ('seed' in found) return await answered(found)
        if (found.none >= CLOSED_AFTER_MS) return setAsked('again')
      }
      const made = await make()
      const maker = makerOf(made.aaguid)
      noteMade(FIRST, { ...(maker && { maker }) })
      await entered(made, { made: true })
    } catch (err) {
      if (err instanceof NoAnswer) return setAsked('again')
      throw err
    }
  })

  /** I already use Forest: any Forest passkey, synced or on a phone through the QR code; none, No passkey found. */
  const already = useAction(async () => {
    let got
    try {
      got = await ask()
    } catch (err) {
      if (err instanceof NoAnswer) return setAsked('none')
      throw err
    }
    await answered(got)
  })

  const save = useAction(async () => {
    await addPasskey({ here: true })
    onEntered(met!.entered, met!.id)
  })
  const notNow = () => onEntered(met!.entered, met!.id)

  /** Delete passkey: the browser told it's gone, this device's Forest forgotten, and this passkey with it, so Start never asks for it again. */
  const remove = useAction(async () => {
    const id = met!.id
    await drop(id)
    forgetDevice()
    unknowPasskey(id)
    setMet(null)
    setAsked(null)
  })

  const actions = [starting, already, save, remove]
  const busy = actions.some((a) => a.busy)
  const note = actions.map((a) => a.note).find((n) => n) ?? null
  /** Back to Start's button, what was said gone with it. */
  const back = () => {
    for (const a of actions) a.setNote(null)
    setAsked(null)
  }

  return (
    <main className="start">
      <div className="fill" />
      <div className="brand">
        <Mark size={120} />
        <h1>
          <Wordmark />
        </h1>
      </div>
      <div className="fill" />
      {works === false ? (
        <NoPasskeys />
      ) : (
        <>
          {(!asked || asked === 'again') && (
            <div className="stack">
              <Line note={note} />
              <button className="cream" disabled={busy || works === null || quiet === null} onClick={() => starting.run()}>
                {starting.busy ? <Loader /> : 'Start'}
              </button>
              {asked === 'again' && (
                <button className="ghost" disabled={busy} onClick={() => already.run()}>
                  {already.busy ? <Loader /> : 'I already use Forest'}
                </button>
              )}
            </div>
          )}
          {asked === 'none' && (
            <Asked title="No passkey found">
              <p>Try again with the device that has it, or type your 24 words.</p>
              <Line note={note} />
              <div className="stack">
                <button className="cream" disabled={busy} onClick={() => already.run()}>
                  {already.busy ? <Loader /> : <><Icon name="qr-code" bold /> Try again</>}
                </button>
                <button className="ghost" disabled={busy} onClick={onWords}>
                  Type my 24 words
                </button>
                <button className="quiet" disabled={busy} onClick={back}>
                  Back
                </button>
              </div>
            </Asked>
          )}
          {asked === 'never' && (
            <Asked title="This passkey has never been verified">
              <p>Verified with another passkey? Delete this one.</p>
              <Line note={note} />
              <div className="stack">
                <button className="cream" disabled={busy} onClick={() => onEntered(met!.entered, met!.id)}>
                  Continue to verification
                </button>
                <button className="danger solid" disabled={busy} onClick={() => remove.run()}>
                  {remove.busy ? <Loader /> : 'Delete passkey'}
                </button>
              </div>
            </Asked>
          )}
          {asked === 'save' && (
            <Asked title="Save a passkey on this device?">
              <Line note={note} />
              <div className="stack">
                <button className="cream" disabled={busy} onClick={() => save.run()}>
                  {save.busy ? <Loader /> : <><UnlockIcon always /> Save</>}
                </button>
                <button className="ghost" disabled={busy} onClick={notNow}>
                  Not now
                </button>
              </div>
            </Asked>
          )}
        </>
      )}
    </main>
  )
}

/** What Start says, in its own place, where its button was: a title, then its ways on. */
export function Asked({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="asked" aria-label={title}>
      <h2>{title}</h2>
      {children}
    </section>
  )
}

/** Passkeys don't work here: open Forest in another browser, its address one tap away. */
export function NoPasskeys() {
  const [copied, setCopied] = useState(false)
  const copy = useAction(async () => {
    await navigator.clipboard.writeText(location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  })
  return (
    <Asked title="Passkeys don't work here">
      <p>Open Forest in a different browser.</p>
      <Line note={copy.note} />
      <div className="stack">
        <button className="cream" onClick={() => copy.run()}>
          <Icon name={copied ? 'check' : 'copy'} bold /> {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
    </Asked>
  )
}

/** Start's ground, with the mark and Forest, around what a screen of Start's says: Passkeys don't work here, where a page that would ask a passkey opens in a browser that can't. */
export function OnStart({ children }: { children: ReactNode }) {
  return (
    <main className="start">
      <div className="fill" />
      <div className="brand">
        <Mark size={120} />
        <h1>
          <Wordmark />
        </h1>
      </div>
      <div className="fill" />
      {children}
    </main>
  )
}
