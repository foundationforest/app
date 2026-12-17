// The session: the passkey in use, its seed held for 15 minutes since the last action
// (inside/hold.ts), and what the device remembers between visits, none of it secret: the passkey's
// id and kind, the checks done and where a check under way stands, and the profiles started, as last
// read with the seed, and what You shows, as last read with it: the credits, the AI apps connected,
// and whether morning emails are on, never the email itself. Screens read it through useSession and
// act through withSeed, which asks the passkey again once the hold ends.

import { useSyncExternalStore } from 'react'

import { type Known, NoAnswer, type Passkey, ask, createHold, unlock } from '../inside/index.ts'
import { remember } from '../test-page/known.ts'
import { HOSTS } from './config.ts'

/** A check the person holds: face, or the ID's (photo or strong). */
export type Check = 'face' | 'id'

/** The ID check's step on this device, as the ID check's screen draws it: none, a check to open, one to finish, one to keep, or its payment spent. */
export type IdStep = 'none' | 'open' | 'finish' | 'keep' | 'spent'

/** An AI app connected, as Your AI lists it: its connection's id, its name, how many profiles it has, and whether it is ending. */
export type AiApp = { id: string; name: string; profiles: number; ending: boolean }

/** What the device remembers. */
export type Remembered = {
  passkey: Known | null
  checks: Check[]
  /** Where each check stood when last read with the seed, so a screen draws before the passkey is asked again: whether a face check is under way, and the ID check's step. */
  stands: { face: boolean; id: IdStep }
  /** The labels of the profiles started, as last read; null before the first read. */
  profiles: string[] | null
  /** Where setup stands: verified once a check is kept, then first profiles, then done. */
  setup: 'verify' | 'profiles' | 'ai' | 'done'
  /** The person's credits in millionths, as last read whole; null before. */
  credits: number | null
  /** The AI apps connected, as last read; null before. */
  ai: AiApp[] | null
  /** Where morning emails stood when last read: off, waiting for their link, or on; null before. */
  emails: 'off' | 'waiting' | 'on' | null
}

const AT = 'forest/app'
const EMPTY: Remembered = { passkey: null, checks: [], stands: { face: false, id: 'none' }, profiles: null, setup: 'verify', credits: null, ai: null, emails: null }

/** What is kept on the device, as another tab may have written it; null where nothing is, or it cannot be read. */
function kept(): Remembered | null {
  try {
    const k = JSON.parse(localStorage.getItem(AT) ?? 'null') as Partial<Remembered> | null
    return k && { ...EMPTY, ...k }
  } catch {
    return null
  }
}

let state = kept() ?? EMPTY
const listeners = new Set<() => void>()

/** The screens drawn again, and the hold counted again where the passkey in use may have changed. */
function told(): void {
  for (const l of listeners) l()
  recount()
}

/**
 * A change, built on what is kept now, so a tab open at an older step never writes it back over
 * another tab's newer one. Setup never goes back from done while the passkey in use stays the same:
 * a person who reached home is never sent into a setup step again.
 */
export function change(patch: Partial<Remembered>): void {
  const base = kept() ?? state
  const next = { ...base, ...patch }
  if (base.setup === 'done' && next.passkey?.id === base.passkey?.id) next.setup = 'done'
  state = next
  localStorage.setItem(AT, JSON.stringify(state))
  told()
}

// Another tab's change, or its Forget this device, shows here too.
globalThis.addEventListener?.('storage', (e: StorageEvent) => {
  if (e.key !== AT && e.key !== null) return
  state = kept() ?? EMPTY
  told()
})

export const remembered = (): Remembered => state

export function useSession(): Remembered {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
  )
}

const hold = createHold()

/** A passkey that answered, unlocked: its seed held from now, and it is the one in use. A backup's seed is the one its folder holds. */
export async function enterWith(answer: Passkey): Promise<Uint8Array> {
  const k: Known = { id: answer.id, kind: answer.kind }
  remember(k)
  const seed = await unlock(answer, HOSTS)
  setMissed(false)
  hold.hold(k.id, seed)
  if (state.passkey?.id !== k.id) change({ ...EMPTY, passkey: k })
  return seed
}

/**
 * Whether the last ask for the passkey in use got no answer: none there, as when the passkey was
 * deleted from its password manager, or the window closed, which a browser does not tell apart. Kept
 * in memory alone: every screen's line under a press then offers Start again (ui.tsx), so a passkey
 * that is gone never traps anyone. A passkey that answers clears it.
 */
let missed = false
const missedListeners = new Set<() => void>()
function setMissed(now: boolean): void {
  if (now === missed) return
  missed = now
  for (const l of missedListeners) l()
}

/** Whether the last ask for the passkey in use got no answer. */
export function useMissed(): boolean {
  return useSyncExternalStore(
    (l) => (missedListeners.add(l), () => missedListeners.delete(l)),
    () => missed,
  )
}

/** `action` with the seed of the passkey in use: held, or asked again. */
export function withSeed<T>(action: (seed: Uint8Array) => Promise<T>): Promise<T> {
  const k = state.passkey
  if (!k) return Promise.reject(new Error('No passkey is in use.'))
  return hold.withHeld(
    k.id,
    async () => {
      // Only a press that got no answer offers Start again: with none, a browser may refuse the window itself.
      const pressed = pressedNow()
      let answer
      try {
        answer = await ask({ allow: [k] })
      } catch (err) {
        if (err instanceof NoAnswer && pressed) setMissed(true)
        throw err
      }
      setMissed(false)
      return unlock(answer, HOSTS)
    },
    action,
  )
}

/** A line Start shows once after the device is forgotten, kept in memory alone: why it was. */
let farewell: string | null = null
/** The line Start shows, once. */
export function takeFarewell(): string | null {
  const said = farewell
  farewell = null
  return said
}

/**
 * Forget this device: the passkey in use, its seed held, and all the app remembers; `said`, the
 * line Start then shows once. What the test page keeps is its own.
 */
export function forgetDevice(said: string | null = null): void {
  farewell = said
  hold.drop()
  setMissed(false)
  localStorage.removeItem(AT)
  state = EMPTY
  told()
}

/** `listener` told whenever a seed is held or dropped. Gives back how to stop telling it. */
export const onHeld = (listener: () => void): (() => void) => hold.onHeld(listener)

/** Whether the seed of the passkey in use is held now, kept as last counted, so a render reads it and changes nothing. */
let heldNow = false
const heldListeners = new Set<() => void>()

/** Counted again whenever a seed is held or dropped, or the passkey in use changes. */
function recount(): void {
  const k = state.passkey
  const now = k ? hold.isHeldFor(k.id) : false
  if (now === heldNow) return
  heldNow = now
  for (const l of heldListeners) l()
}
onHeld(recount)

/** Whether the seed of the passkey in use is held: a screen drawn from it changes as the seed is held or dropped. */
export function useHeld(): boolean {
  return useSyncExternalStore(
    (l) => (heldListeners.add(l), () => heldListeners.delete(l)),
    () => heldNow,
  )
}

/** Whether the press that led here still counts, so a passkey asked now is not refused for want of one. A browser that cannot say is let try. */
export const pressedNow = (): boolean => (globalThis.navigator as { userActivation?: { isActive: boolean } } | undefined)?.userActivation?.isActive !== false

/** `action` with the seed of the passkey in use if it is held now, else nothing: never asks. */
export function ifHeld<T>(action: (seed: Uint8Array) => Promise<T>): Promise<T | undefined> {
  const k = state.passkey
  return k ? hold.ifHeld(k.id, action) : Promise.resolve(undefined)
}
