// What the screens read from the device, the host and the index, kept fresh: the person's profiles
// and AI apps as the device keeps them, and the profiles in the order they were made (order.ts); how
// each is verified, as its profile entry at the host says, and so how the person is; what each
// posted, read from its folder as a screen showing it opens; the new entries in their inboxes, one
// list for the page (list.ts); what the index says of each, read as a screen showing it opens and
// held in the page meanwhile, and what a market outgrew of what each posted, the same way; each
// place's mark, what is new on it (counts.ts); a list's order kept while it is on screen;
// whether a profile was made on another device; the messages opened in this page; the passkeys added
// to the Profiles folder (backups, as the standard names them); whether a seed is held in it;
// the names the person gave others and the morning email; what the index says of anyone's profile;
// the captions places gives the places a screen shows; and whether a newer version of the app is live.

import { useEffect, useRef, useState } from 'react'

import { config } from './config.ts'
import { sawKeys } from './elsewhere-ai.ts'
import { aboutOf } from './about.ts'
import { type Mark, allMessagesMark, messagesMark, offerMark, profileMark } from './counts.ts'
import { CHANGED, type Check, type Connection, type Email, type IdShown, type Profile, checks, connections, deletion, email, folder, ids, madeOf, names, profiles, seen } from './device.ts'
import { type Card, readCard } from './flows/cards.ts'
import { type Backup, backupsAt } from './flows/backups.ts'
import { type IdCheck, idCheckOf } from './flows/verify.ts'
import { anyNew, labelIds } from './flows/elsewhere.ts'
import { type Received, newOf, rate } from './flows/feedback.ts'
import { type Posted, readEntries } from './flows/entries.ts'
import { onOutgrown, outgrownHeld, readOutgrown } from './flows/outgrown.ts'
import { isHeld, onHeld } from './held.ts'
import { newMessagesList } from './list.ts'
import { isFresh, onOpened, opened, unopenedOf } from './opened.ts'
import { inMadeOrder, steady } from './order.ts'
import { type Held, onRated, ratedOf } from './rated.ts'
import { readRated } from './services/index.ts'
import { captionOf } from './services/places.ts'
import type { Caption } from './show.ts'
import type { PlaceValue } from './markets.ts'
import { entryIn, newerLive } from './version.ts'

/** A render again whenever what the device keeps changes. */
function useDevice(): void {
  const [, tick] = useState(0)
  useEffect(() => {
    const changed = () => tick((n) => n + 1)
    addEventListener(CHANGED, changed)
    return () => removeEventListener(CHANGED, changed)
  }, [])
}

/** The person's profiles, as this device keeps them, read again whenever that changes. */
export function useProfiles(): Profile[] {
  const [list, setList] = useState(profiles)
  useEffect(() => {
    const changed = () => setList(profiles())
    addEventListener(CHANGED, changed)
    return () => removeEventListener(CHANGED, changed)
  }, [])
  return list
}

/** The names the person gave other profiles, by address, as this device keeps them, read again whenever that changes. */
export function useNames(): Record<string, string> {
  const [all, setAll] = useState(names)
  useEffect(() => {
    const changed = () => setAll(names())
    addEventListener(CHANGED, changed)
    return () => removeEventListener(CHANGED, changed)
  }, [])
  return all
}

/** The day a face deletion runs, as this device keeps it from the Profiles folder (none: nothing waits), read again whenever that changes. */
export function useDeletion(): string | null {
  const [kept, setKept] = useState(deletion)
  useEffect(() => {
    const changed = () => setKept(deletion())
    addEventListener(CHANGED, changed)
    return () => removeEventListener(CHANGED, changed)
  }, [])
  return kept
}

/** The morning email, as this device keeps it from the Profiles folder (none: Off), read again whenever that changes. */
export function useEmail(): Email | null {
  const [kept, setKept] = useState(email)
  useEffect(() => {
    const changed = () => setKept(email())
    addEventListener(CHANGED, changed)
    return () => removeEventListener(CHANGED, changed)
  }, [])
  return kept
}

/** What the index said of profiles, read once a page by address: public, so held while the page is open, never stored; a read that failed is read again next time. */
const indexed = new Map<string, Promise<Held>>()

/** What the index says of the profile at `address`, anyone's: undefined while it is read. */
export function useIndexed(address: string): Held | undefined {
  const [h, setH] = useState<Held | undefined>(undefined)
  useEffect(() => {
    setH(undefined)
    let live = true
    let got = indexed.get(address)
    if (!got) {
      got = readRated(config.index, address).then(
        (rated): Held => ({ rated }),
        (): Held => {
          indexed.delete(address)
          return { failed: true }
        },
      )
      indexed.set(address, got)
    }
    void got.then((r) => live && setH(r))
    return () => void (live = false)
  }, [address])
  return h
}

/** The person's AI apps, as this device keeps them, read again whenever that changes. */
export function useConnections(): Connection[] {
  const [list, setList] = useState(connections)
  useEffect(() => {
    const changed = () => setList(connections())
    addEventListener(CHANGED, changed)
    return () => removeEventListener(CHANGED, changed)
  }, [])
  return list
}

/** Each profile's card, by address, as the host serves its folder: how it is verified and how many listings it holds; filled in as each answers. A key one lists that this device doesn't know is noted, for the next unlock to find its AI app (elsewhere-ai.ts). */
export function useCards(list: Profile[], again = 0): Record<string, Card> {
  const [cards, setCards] = useState<Record<string, Card>>({})
  const addresses = list.map((p) => p.address).join(',')
  useEffect(() => {
    let live = true
    for (const p of list) {
      readCard(config, p.address).then(
        (card) => {
          if (card) sawKeys(card.keys)
          if (live && card) setCards((was) => ({ ...was, [p.address]: card }))
        },
        () => undefined,
      )
    }
    return () => void (live = false)
  }, [addresses, again])
  return cards
}

/** How the person is verified: the stamps their Profiles folder holds, as this device last saw them (every way a passkey comes into use here notes them), and what their profiles' entries show. */
export function useChecks(): Set<Check> {
  useDevice()
  const cards = useCards(useProfiles())
  return new Set<Check>([...checks(), ...Object.values(cards).flatMap((c) => c.checks)])
}

/**
 * The ID check as the verifier says it is in GET /, asked once a page: for sale, and whether its
 * payments are test payments. Neither while it hasn't answered, or when it can't be reached, so a
 * check that isn't for sale never shows for a moment.
 */
export function useIdCheck(): IdCheck {
  const [id, setId] = useState<IdCheck>({ forSale: false, testPayments: false })
  useEffect(() => {
    let live = true
    idCheckOf(config).then(
      (got) => live && setId(got),
      () => undefined,
    )
    return () => void (live = false)
  }, [])
  return id
}

/** The new inbox entries of every profile, by address, listed with nothing unlocked: the page's one list (list.ts), followed while the screen is open, the last one shown at once. */
export function useNewMessages(): Record<string, string[]> {
  const [found, setFound] = useState(newMessagesList.last)
  useEffect(() => newMessagesList.follow(setFound), [])
  return found
}

/** What the index said of each profile in `list` when last read in this page, as it is held. */
export function useHeldRated(list: Profile[]): Record<string, Held | undefined> {
  const [, tick] = useState(0)
  useEffect(() => onRated(() => tick((n) => n + 1)), [])
  return Object.fromEntries(list.map((p) => [p.address, ratedOf(p.address)]))
}

/** What the index says of each profile in `list`: read as the screen opens, held in the page meanwhile. */
export function useRated(list: Profile[]): Record<string, Held | undefined> {
  const addresses = list.map((p) => p.address).join(',')
  useEffect(() => void rate(config.index, list), [addresses])
  return useHeldRated(list)
}

/** What a market outgrew of what each profile in `list` posted, when last read in this page. */
export function useHeldOutgrown(list: Profile[]): Record<string, Posted[] | undefined> {
  const [, tick] = useState(0)
  useEffect(() => onOutgrown(() => tick((n) => n + 1)), [])
  return Object.fromEntries(list.map((p) => [p.address, outgrownHeld(p.address)]))
}

/** What a market outgrew of what each profile in `list` posted: read as the screen opens, held in the page meanwhile. */
export function useOutgrown(list: Profile[]): Record<string, Posted[] | undefined> {
  const addresses = list.map((p) => p.address).join(',')
  useEffect(() => void readOutgrown(config, list), [addresses])
  return useHeldOutgrown(list)
}

/** What is new on one profile: its mark (counts.ts); its messages' mark, what its messages button shows; its new reviews, vouches and reports; and what of it a market outgrew. */
export type News = { mark: Mark; messages: Mark; received: Received[]; outgrown: Posted[] }

/** What is new on each profile in `list`, by address, and the Messages tab's mark: the conversations with something new, the dot while new messages are not opened yet (counts.ts). */
export function useMarks(list: Profile[]): { of: Record<string, News>; messages: Mark } {
  useDevice()
  const found = useNewMessages()
  const held = useOpened()
  const rated = useHeldRated(list)
  const outgrownOf = useHeldOutgrown(list)
  const marks = seen()
  const unopened = unopenedOf(found)
  const of: Record<string, News> = {}
  for (const p of list) {
    const r = rated[p.address]
    const received = r && 'rated' in r && p.address in marks ? newOf(r.rated, marks[p.address]!) : []
    const fresh = (held?.threads ?? []).filter((t) => t.mine === p.address && isFresh(t)).length
    const messages = messagesMark(unopened[p.address]?.length ?? 0, fresh)
    const outgrown = outgrownOf[p.address] ?? []
    of[p.address] = { mark: profileMark(messages, received.length, outgrown.length), messages, received, outgrown }
  }
  return { of, messages: allMessagesMark(list.map((p) => of[p.address]!.messages)) }
}

/** An offer's mark, and when it was last new: the ! when its market outgrew it; once the messages are opened, its conversations with something new; and the time of its last message, sent or received, else when it was posted or last edited. */
export function useOffers(address: string, listings: Posted[], outgrown: Posted[]): Record<string, { mark: Mark; time: number }> {
  const held = useOpened()
  const threads = (held?.threads ?? []).filter((t) => t.mine === address)
  const out: Record<string, { mark: Mark; time: number }> = {}
  for (const l of listings) {
    const at = `${address}/${l.path}`
    const about = threads.filter((t) => aboutOf(t.messages, t.mine, t.them) === at)
    const last = Math.max(0, ...about.map((t) => t.messages.at(-1)?.time ?? 0))
    out[l.path] = { mark: offerMark(outgrown.some((o) => o.path === l.path), held?.all ?? false, about.filter(isFresh).length), time: about.length ? last : l.time }
  }
  return out
}

/** The person's profiles in the order they were made in (order.ts). */
export function useInOrder(list: Profile[]) {
  useDevice()
  return inMadeOrder(list, madeOf())
}

/** `items` in the order they first showed in, while the screen is open: any new since on top (order.ts, `steady`). */
export function useSteady<T>(items: T[], key: (item: T) => string): T[] {
  const kept = useRef<string[] | null>(null)
  const order = steady(kept.current, items.map(key))
  kept.current = order
  const by = new Map(items.map((t) => [key(t), t]))
  return order.map((k) => by.get(k)!)
}

/** What a profile posted, as its folder holds it: its listings, and its reviews, vouches and reports; or why it couldn't be read. */
export type Entries = { entries: Posted[] } | { failed: unknown }

/** Each profile's entries read in this page, so a screen opening shows the last read at once. */
const entriesHeld = new Map<string, Entries>()
const ENTRIES = 'forest:entries'

/** Each profile's entries in `list`, by address: read from its folder as the screen opens, the last read meanwhile; undefined until read. */
export function useEntries(list: Profile[]): Record<string, Entries | undefined> {
  const [, tick] = useState(0)
  const addresses = list.map((p) => p.address).join(',')
  useEffect(() => {
    const changed = () => tick((n) => n + 1)
    addEventListener(ENTRIES, changed)
    for (const p of list) {
      readEntries(config, p.address).then(
        (entries) => entriesHeld.set(p.address, { entries }),
        (failed: unknown) => entriesHeld.set(p.address, { failed }),
      ).finally(() => dispatchEvent(new Event(ENTRIES)))
    }
    return () => removeEventListener(ENTRIES, changed)
  }, [addresses])
  return Object.fromEntries(list.map((p) => [p.address, entriesHeld.get(p.address)]))
}

/** The person's ID stamps, as the device last read them (device.ts). */
export function useIds(): IdShown[] {
  useDevice()
  return ids()
}

/** Whether the Profiles folder holds a profile made on another device: its list read with nothing unlocked as the screen opens, and again whenever the page comes back into view. */
export function useElsewhere(): boolean {
  useDevice()
  const kept = folder()
  const address = kept?.address
  const [ids, setIds] = useState<string[]>([])
  useEffect(() => {
    setIds([])
    if (!address) return
    let live = true
    const look = () =>
      labelIds(config.host, address).then(
        (found) => live && setIds(found),
        () => undefined,
      )
    const shown = () => document.visibilityState === 'visible' && void look()
    void look()
    document.addEventListener('visibilitychange', shown)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', shown)
    }
  }, [address])
  return kept !== null && anyNew(ids, kept, new Set(profiles().map((p) => p.label)))
}

/** The event that has the backups read again: one was added or removed. */
const BACKUPS = 'forest:backups'

/** The backups read again, wherever they show: after one is added or removed. */
export const backupsChanged = () => dispatchEvent(new Event(BACKUPS))

/** The last read of the backups, so a screen opening shows it at once. */
let lastBackups: { address: string; list: Backup[] } | null = null

/** The passkeys added after the first, as the Profiles folder lists them, read with nothing unlocked as a screen opens, again when the page comes back into view, and after one is added or removed; null until read. */
export function useBackups(): Backup[] | null {
  useDevice()
  const address = folder()?.address
  const [list, setList] = useState<Backup[] | null>(() => (lastBackups && lastBackups.address === address ? lastBackups.list : null))
  useEffect(() => {
    if (!address) return
    let live = true
    const look = () =>
      backupsAt(config.host, address).then(
        (found) => {
          lastBackups = { address, list: found }
          if (live) setList(found)
        },
        () => undefined,
      )
    const shown = () => document.visibilityState === 'visible' && void look()
    void look()
    document.addEventListener('visibilitychange', shown)
    addEventListener(BACKUPS, look)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', shown)
      removeEventListener(BACKUPS, look)
    }
  }, [address])
  return address && lastBackups?.address === address ? list : null
}

/** The messages opened in this page, or null. */
export function useOpened() {
  const [held, setHeld] = useState(opened)
  useEffect(() => onOpened(() => setHeld(opened())), [])
  return held
}

/** Whether a seed is held in the page (held.ts): a tap that needs it asks nothing. */
export function useHeld(): boolean {
  const [held, setHeld] = useState(isHeld)
  useEffect(() => onHeld(() => setHeld(isHeld())), [])
  return held
}

/** How often the page asks whether a newer version is live while it is open, besides each time it comes back into view. */
const VERSION_EVERY_MS = 10 * 60_000

/** Whether a newer version of the app than this page's is live (version.ts). Never asked in development, where the page is the source itself. */
export function useNewVersion(): boolean {
  const [newer, setNewer] = useState(false)
  useEffect(() => {
    if (import.meta.env.DEV) return
    const mine = entryIn(document.documentElement.outerHTML)
    let live = true
    const look = () => {
      if (document.visibilityState !== 'visible') return
      void newerLive(mine).then((n) => live && n && setNewer(true))
    }
    const every = setInterval(look, VERSION_EVERY_MS)
    document.addEventListener('visibilitychange', look)
    return () => {
      live = false
      clearInterval(every)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  return newer
}

/** The captions places gives `list`, the places a screen shows, each asked once a page: a render again as each comes; none for a place places can't name. */
export function useCaptions(list: PlaceValue[]): Caption {
  const [known, setKnown] = useState<Record<string, string>>({})
  const key = (p: PlaceValue) => `${p.lat},${p.lon},${p.radiusKm}`
  const keys = [...new Set(list.map(key))].sort().join(' ')
  useEffect(() => {
    let live = true
    for (const p of list) {
      void captionOf(config.places, p).then((caption) => {
        if (live && caption) setKnown((was) => (was[key(p)] === caption ? was : { ...was, [key(p)]: caption }))
      })
    }
    return () => void (live = false)
  }, [keys])
  return (p) => known[key(p)]
}
