// Get verified, as one place with its steps: the hub (/verify), the face check's consent
// (/verify/face) and the one screen before the ID check (/verify/id); a check's page or the payment
// in a frame of the app's page; a refusal's sheet over the hub, or Under 18. Back from a check's
// page, framed or its own, the hub stays and the check's card says "Checking your result…" while the
// app asks the verifier for its answer (flows/result.ts), then Verified by itself. It reads where the
// checks stand with the seed where the seed is held; where it is not (a reload, or the hold ended),
// it draws what the device remembers, and only a press asks the passkey, but for one case: back from
// a check's own page, a page load that holds no seed, it asks the passkey once by itself to read the
// result; where the browser or the person says no, Continue your check does the same. In setup, on a laptop, the
// brand stands beside it in the other mode, and nowhere else; once set up, it is Your checks, a page
// under You, in the shell.

import { useEffect, useRef, useState } from 'react'

import { type FrameEnd, NoAnswer, type Offer, ask } from '../../../inside/index.ts'
import { type ChecksState, type IdChoice, type Step, away, cameBack, cancelId, carryOn, lastKnown, markBack, openFace, openId, settle, theOffer } from '../../flows/checks.ts'
import { awaitedOnReturn } from '../../flows/result.ts'
import { enter } from '../../flows/enter.ts'
import { dropPayment, payAway, payHere } from '../../flows/pay.ts'
import { go, usePath } from '../../router.ts'
import { sentence } from '../../said.ts'
import { type Check, change, enterWith, ifHeld, remembered, useSession, withSeed } from '../../session.ts'
import { Shell } from '../../shell.tsx'
import { Waiting, useAction } from '../../ui.tsx'
import { Split, Unreached } from './Around.tsx'
import { Consent } from './Consent.tsx'
import { CheckFrame, PayFrame } from './Frame.tsx'
import { Hub } from './Hub.tsx'
import { IdStart } from './IdStart.tsx'
import { Refused, type Sheeted, Under18, toldOf } from './Refusals.tsx'

/** What shows over the step the path names: a check's page or the payment framed. */
type View = { at: 'step' } | { at: 'check'; which: Check; page: string } | { at: 'pay'; url: string; choice: IdChoice }

export function Verify() {
  const path = usePath()
  const { setup, checks, stands } = useSession()
  const inSetup = setup === 'verify'
  const [offer, setOffer] = useState<Offer | null>(null)
  const [unreached, setUnreached] = useState(false)
  // Where the checks stand as read with the seed, the one kept for the presses too; till it is read,
  // as the device remembers them.
  const [read, setRead] = useState<ChecksState | null>(null)
  const readNowRef = useRef<ChecksState | null>(null)
  const state = read ?? lastKnown(checks, stands)
  const [failed, setFailed] = useState<string | null>(null)
  const [view, setView] = useState<View>({ at: 'step' })
  const [told, setTold] = useState<Sheeted | null>(null)
  const [under18, setUnder18] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  // The check whose result is being waited for: its card says "Checking your result…", with nothing to press.
  // Back from a check's own page, from the first draw, so "Not finished yet" never flashes first.
  const [waitingOn, setWaitingOn] = useState<Check | null>(() => (cameBack() ? awaitedOnReturn(remembered().stands) : null))

  /** A state read: shown, and where `fresh` names the check just run, its refusal told. */
  const show = (s: ChecksState, fresh?: Check) => {
    readNowRef.current = s
    setRead(s)
    setFailed(null)
    setView({ at: 'step' })
    const t = fresh ? toldOf(s, fresh) : null
    if (t?.at === 'under-18') setUnder18(true)
    else setTold(t)
  }

  /** Where the checks stand, carried on and shown: back from a check's own page, its answer waited for, and said so. */
  const load = async (seed: Uint8Array): Promise<{ s: ChecksState; waited: boolean }> => {
    const back = cameBack()
    markBack(false)
    const s = await carryOn(seed)
    const waiting = (['face', 'id'] as const).find((c) => s[c].at === 'under_way' && back)
    if (!waiting) {
      setWaitingOn(null)
      show(s)
      return { s, waited: false }
    }
    show(s)
    const settled = await waitFor(seed, waiting)
    return { s: settled, waited: true }
  }

  /** `which` waited for, its card saying so, then shown with its refusal told. */
  const waitFor = async (seed: Uint8Array, which: Check): Promise<ChecksState> => {
    setWaitingOn(which)
    try {
      const settled = await settle(seed, which)
      show(settled, which)
      return settled
    } finally {
      setWaitingOn(null)
    }
  }

  /** Back from a check's own page with no seed held: the passkey asked once by itself, to read the result. A browser that refuses a window not pressed for, or a person who closes it, leaves Continue your check. */
  const readOnReturn = async (which: Check) => {
    setWaitingOn(which)
    try {
      await withSeed(load)
    } catch (err) {
      if (!(err instanceof NoAnswer)) setFailed(sentence(err))
    } finally {
      setWaitingOn(null)
    }
  }

  /** The state a press acts on: as read with the seed, or read now where the screen showed what the device remembers. */
  const readNow = async (seed: Uint8Array): Promise<{ s: ChecksState; now: boolean; waited: boolean }> =>
    readNowRef.current ? { s: readNowRef.current, now: false, waited: false } : { ...(await load(seed)), now: true }

  const first = useRef(true)
  useEffect(() => {
    if (!first.current) return
    first.current = false
    theOffer().then(setOffer, () => setUnreached(true))
    // Not held, what the device remembers stays, and nothing asks the passkey, but back from a check's own page.
    ifHeld(load).then(
      (done) => {
        const which = done === undefined && cameBack() ? awaitedOnReturn(remembered().stands) : null
        if (which) void readOnReturn(which)
        else if (done === undefined) setWaitingOn(null)
      },
      (err: unknown) => (setWaitingOn(null), setFailed(sentence(err))),
    )
  }, [])

  /** One step at a time: `which` names it for the button that shows it busy. */
  const step = useAction(async (which: string, run: (seed: Uint8Array) => Promise<void>) => {
    setBusy(which)
    try {
      await withSeed(run)
    } finally {
      setBusy(null)
    }
  })

  /** Where a step sends the person: its page framed, or the page itself; or, where it sends them nowhere, the state it gave. */
  const follow = (which: Check, s: Step) => {
    if ('state' in s) {
      go('/verify', true)
      return show(s.state, which)
    }
    if (!s.frame) return away(s.page)
    setView({ at: 'check', which, page: s.page })
  }

  const startFace = () => step.run('face', async (seed) => follow('face', await openFace(seed)))
  const goOn = (which: Check) =>
    step.run(which, async (seed) => {
      const { s: all, now, waited } = await readNow(seed)
      const s = all[which]
      // Read only now: what it found shows, the answer waited for already, and only a check still open goes on.
      if (waited || (now && s.at !== 'under_way' && s.at !== 'paid')) return
      // Signed and not kept yet: carried on here, with no page.
      if (s.at === 'under_way' && !s.page) return void (await waitFor(seed, which))
      follow(which, which === 'face' ? await openFace(seed) : await openId(seed))
    })
  const tryId = () => {
    if (state.id.at === 'refused' && (state.id.refusal.code === 'wrong_country' || state.id.refusal.code === 'strong_tries_used')) {
      setTold(null)
      return go('/verify/id')
    }
    setTold(null)
    void step.run('id', async (seed) => follow('id', await openId(seed)))
  }
  const cancelPaid = () => step.run('cancel', async (seed) => show(await cancelId(seed)))
  const startAgain = () =>
    step.run('id', async (seed) => {
      show(await cancelId(seed))
      go('/verify/id')
    })
  const verifyId = () => {
    setTold(null)
    if (state.id.at === 'refused' && state.id.triesLeft === 0) return startAgain()
    go('/verify/id')
  }
  const otherPasskey = () =>
    step.run('other', async () => {
      try {
        await enter(await enterWith(await ask()))
      } catch (err) {
        if (!(err instanceof NoAnswer)) throw err
      }
    })

  /** A check's frame ended: done, its answer waited for; left, back to the hub; at the door, to its own page. */
  const checkEnded = (which: Check, page: string) => (end: FrameEnd) => {
    if (end === 'door') return away(page)
    if (end === 'left') {
      setView({ at: 'step' })
      go('/verify', true)
      return void step.run(which, async (seed) => show(await carryOn(seed)))
    }
    setView({ at: 'step' })
    go('/verify', true)
    setWaitingOn(which)
    void step.run(which, async (seed) => void (await waitFor(seed, which))).finally(() => setWaitingOn(null))
  }

  /** The payment's frame ended: done, the check opened; left, the payment dropped; at the door, Stripe's own page. */
  const payEnded = (choice: IdChoice) => (end: FrameEnd) => {
    if (end === 'done') return void step.run('id', async (seed) => follow('id', await openId(seed)))
    setView({ at: 'step' })
    if (end === 'door') return void step.run('pay', (seed) => payAway(seed, choice))
    void step.run('pay', async (seed) => {
      await dropPayment(seed)
      show(await carryOn(seed))
    })
  }

  const pay = (choice: IdChoice) =>
    step.run('pay', async (seed) => {
      const { s } = await readNow(seed)
      if (s.id.at === 'refused') {
        // Another try on the payment kept, on this choice: nothing to pay.
        return follow('id', await openId(seed, choice))
      }
      // Paid already, as read only now: the hub shows it, and nothing is paid twice.
      if (s.id.at !== 'none') return go('/verify', true)
      setView({ at: 'pay', url: await payHere(seed, choice), choice })
    })

  const onContinue = () => {
    change({ setup: 'profiles' })
    go('/start/profiles', true)
  }

  const screen = (() => {
    if (unreached) return <Unreached />
    if (under18)
      return (
        <Under18
          onClose={() => {
            setUnder18(false)
            go('/verify', true)
          }}
        />
      )
    if (!offer) return <Waiting />
    if (view.at === 'check')
      return <CheckFrame key={view.page} page={view.page} bar={view.which === 'face' ? 'Selfie' : 'ID check'} title={view.which === 'face' ? 'Your face check' : 'Your ID check'} onEnd={checkEnded(view.which, view.page)} />
    if (view.at === 'pay') return <PayFrame key={view.url} url={view.url} offer={offer} onEnd={payEnded(view.choice)} />

    if (path === '/verify/face' && state.face.at !== 'kept') return <Consent offer={offer} busy={busy === 'face'} note={step.note} onStart={startFace} />
    if (path === '/verify/id' && (state.id.at === 'none' || (state.id.at === 'refused' && state.id.triesLeft > 0)) && offer.id.forSale)
      return <IdStart offer={offer} again={state.id.at === 'refused'} busy={busy === 'pay' || busy === 'id'} note={step.note} onGo={pay} />

    return (
      <>
        <Hub
          offer={offer}
          state={state}
          inSetup={inSetup}
          busy={busy}
          waiting={waitingOn}
          note={told ? null : (step.note ?? failed)}
          acts={{ takeSelfie: () => go('/verify/face'), verifyId, goOn, cancelPaid, tryId, onContinue }}
        />
        {told && (
          <Refused
            told={told}
            busy={busy !== null}
            onClose={() => setTold(null)}
            next={{
              // Not for sale, the ID check's screen never shows (above): the sheet says when it opens instead.
              verifyId: offer.id.forSale ? verifyId : null,
              otherPasskey,
              tryFace: state.face.at === 'refused' && state.face.triesLeft > 0 && offer.face.open ? () => (setTold(null), go('/verify/face')) : null,
              tryId,
              startAgain: () => {
                setTold(null)
                startAgain()
              },
            }}
          />
        )}
      </>
    )
  })()

  // Set up, it is Your checks, a page under You: in the shell, with the rail on a laptop. In setup it stands alone, the brand beside it.
  return setup === 'done' ? <Shell tabs={false}>{screen}</Shell> : <Split>{screen}</Split>
}
