// Get verified, as one place with its steps: the hub (/verify), the face check's consent
// (/verify/face) and the one screen before the ID check (/verify/id); a check's page or the payment
// in a frame of the app's page; Checking while the verifier answers; a refusal's sheet over the hub,
// or Under 18. It reads where the checks stand with the seed: where the seed is not held (back from
// a check's own page, or a reload), Continue asks the passkey first. On a laptop the brand stands
// beside it in the other mode.

import { useEffect, useRef, useState } from 'react'

import { type FrameEnd, NoAnswer, type Offer, addBackup, ask, make } from '../../../inside/index.ts'
import { HOSTS } from '../../config.ts'
import { type ChecksState, type IdChoice, type Step, away, cameBack, cancelId, carryOn, markBack, openFace, openId, settle, theOffer } from '../../flows/checks.ts'
import { enter } from '../../flows/enter.ts'
import { dropPayment, payAway, payHere } from '../../flows/pay.ts'
import { go, usePath } from '../../router.ts'
import { type Check, change, enterWith, ifHeld, useSession, withSeed } from '../../session.ts'
import { Checking, Waiting, useAction } from '../../ui.tsx'
import { Resume, Split, Unreached } from './Around.tsx'
import { Consent } from './Consent.tsx'
import { CheckFrame, PayFrame } from './Frame.tsx'
import { Hub } from './Hub.tsx'
import { IdStart } from './IdStart.tsx'
import { Refused, type Sheeted, Under18, toldOf } from './Refusals.tsx'

/** What shows over the step the path names: a check's page or the payment framed, or Checking. */
type View = { at: 'step' } | { at: 'check'; which: Check; page: string } | { at: 'pay'; url: string; choice: IdChoice } | { at: 'checking' }

export function Verify() {
  const path = usePath()
  const { setup } = useSession()
  const inSetup = setup === 'verify'
  const [offer, setOffer] = useState<Offer | null>(null)
  const [unreached, setUnreached] = useState(false)
  const [state, setState] = useState<ChecksState | null>(null)
  const [needSeed, setNeedSeed] = useState(false)
  const [view, setView] = useState<View>({ at: 'step' })
  const [told, setTold] = useState<Sheeted | null>(null)
  const [under18, setUnder18] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [backupAdded, setBackupAdded] = useState(false)

  /** A state read: shown, and where `fresh` names the check just run, its refusal told. */
  const show = (s: ChecksState, fresh?: Check) => {
    setState(s)
    setView({ at: 'step' })
    const t = fresh ? toldOf(s, fresh) : null
    if (t?.at === 'under-18') setUnder18(true)
    else setTold(t)
  }

  /** Where the checks stand, carried on: back from a check's own page, its answer waited for. */
  const load = async (seed: Uint8Array) => {
    const back = cameBack()
    markBack(false)
    const s = await carryOn(seed)
    const waiting = (['face', 'id'] as const).find((c) => s[c].at === 'under_way' && back)
    if (!waiting) return show(s)
    setView({ at: 'checking' })
    show(await settle(seed, waiting), waiting)
  }

  const first = useRef(true)
  useEffect(() => {
    if (!first.current) return
    first.current = false
    theOffer().then(setOffer, () => setUnreached(true))
    ifHeld(load).then(
      (done) => done === undefined && setNeedSeed(true),
      () => setNeedSeed(true),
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

  const resume = useAction(async () => {
    await withSeed(load)
    setNeedSeed(false)
  })

  const startFace = () => step.run('face', async (seed) => follow('face', await openFace(seed)))
  const goOn = (which: Check) =>
    step.run(which, async (seed) => {
      const s = state?.[which]
      // Signed and not kept yet: carried on here, with no page.
      if (s?.at === 'under_way' && !s.page) {
        setView({ at: 'checking' })
        return show(await settle(seed, which), which)
      }
      follow(which, which === 'face' ? await openFace(seed) : await openId(seed))
    })
  const tryId = () => {
    if (state?.id.at === 'refused' && (state.id.refusal.code === 'wrong_country' || state.id.refusal.code === 'strong_tries_used')) {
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
    if (state?.id.at === 'refused' && state.id.triesLeft === 0) return startAgain()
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
  const addBackupHere = () =>
    step.run('backup', async (seed) => {
      await addBackup(seed, await make({ kind: 'backup' }), { hosts: HOSTS })
      setBackupAdded(true)
    })

  /** A check's frame ended: done, its answer waited for; left, back to the hub; at the door, to its own page. */
  const checkEnded = (which: Check, page: string) => (end: FrameEnd) => {
    if (end === 'door') return away(page)
    if (end === 'left') {
      setView({ at: 'step' })
      go('/verify', true)
      return void step.run(which, async (seed) => show(await carryOn(seed)))
    }
    setView({ at: 'checking' })
    go('/verify', true)
    void step.run(which, async (seed) => show(await settle(seed, which), which))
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
      if (state?.id.at === 'refused') {
        // Another try on the payment kept, on this choice: nothing to pay.
        return follow('id', await openId(seed, choice))
      }
      setView({ at: 'pay', url: await payHere(seed, choice), choice })
    })

  const onContinue = () => {
    change({ setup: 'profiles' })
    go('/start/profiles', true)
  }

  const screen = (() => {
    if (unreached) return <Unreached />
    if (needSeed) return <Resume busy={resume.busy} note={resume.note} onContinue={() => resume.run()} />
    if (under18)
      return (
        <Under18
          onClose={() => {
            setUnder18(false)
            go('/verify', true)
          }}
        />
      )
    if (view.at === 'checking') return <Checking />
    if (!offer || !state) return <Waiting />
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
          note={told ? null : step.note}
          backupAdded={backupAdded}
          acts={{ takeSelfie: () => go('/verify/face'), verifyId, goOn, cancelPaid, tryId, addBackup: addBackupHere, onContinue }}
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

  return <Split>{screen}</Split>
}
