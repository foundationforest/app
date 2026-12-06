// The messages the person opened, held in this page's memory while it is open, so a thread shows
// again without a second unlock; never stored. With them, the ids of those that were new when they
// were opened, so a thread shows its dot until it is looked at; the id of every inbox entry read, so
// one no thread shows (a tap, or a message whose sender does not count) is new no more once opened;
// and whether every inbox was opened (`all`) or only a thread the person wrote in before opening
// them, which leaves the rest still to open. Forget, or a closed page, lets them go.

import type { Thread } from './flows/inbox.ts'
import type { Found } from './list.ts'

type Held = { threads: Thread[]; fresh: Set<string>; read: Set<string>; all: boolean } | null

let held: Held = null
const listeners = new Set<() => void>()

const told = () => {
  for (const l of listeners) l()
}

/** The threads opened, or null when none was opened in this page. */
export const opened = (): Held => held

/** Every inbox opened: its threads, in place of any before them, with the ids of the messages that were new, and of every inbox entry read. */
export function hold(threads: Thread[], fresh: Iterable<string> = [], read: Iterable<string> = []): void {
  held = { threads, fresh: new Set([...(held?.fresh ?? []), ...fresh]), read: new Set([...(held?.read ?? []), ...read]), all: true }
  told()
}

/** One thread changed: a message the person sent added to it, or a new thread; the rest as they were, opened or not. */
export function holdThread(thread: Thread): void {
  const rest = (held?.threads ?? []).filter((t) => !(t.mine === thread.mine && t.them === thread.them))
  held = { threads: [thread, ...rest], fresh: held?.fresh ?? new Set(), read: held?.read ?? new Set(), all: held?.all ?? false }
  told()
}

/** Whether every inbox was opened in this page, not only a thread written in before. */
export const allOpened = (): boolean => held?.all === true

/** Whether a thread holds a message that was new when it was opened. */
export const isFresh = (thread: Thread): boolean => thread.messages.some((m) => held?.fresh.has(m.id))

/** The new inbox entries not opened yet, by profile: those the list found (list.ts) that no thread opened in this page holds, and that no opening read. */
export function unopenedOf(found: Found): Record<string, string[]> {
  const ids = new Set([...(held?.threads ?? []).flatMap((t) => t.messages.map((m) => m.id)), ...(held?.read ?? [])])
  return Object.fromEntries(Object.entries(found).map(([address, list]) => [address, list.filter((id) => !ids.has(id))]))
}

/** A thread looked at: its messages new no more. */
export function looked(thread: Thread): void {
  if (!held || !isFresh(thread)) return
  for (const m of thread.messages) held.fresh.delete(m.id)
  told()
}

/** Nothing held: after Forget. */
export function letGo(): void {
  held = null
  told()
}

export function onOpened(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
