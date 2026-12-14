// Sending to hosts, one step at a time. Every step that writes (starting a folder, writing its
// entries, ending a key, closing it, a backup's add and remove) runs whole before the next begins:
// it reads what it builds on, then writes, and no other step of this device writes in between. So a
// step never builds on what this device itself is changing, and each request carries one folder's
// entries. Nothing waits between steps. The standard's `write` sends each request, as it is: it
// halves a request a host finds too big and sends once more to a host that answers busy, and no
// second retry is added over it. Its `upload` sends a file's bytes once an entry names them.

import { type Entry, type WriteOutcome, upload, write } from '@foundationforest/hosts'

/** How the inside reaches hosts: `fetch`, the global one unless given, and `now`, the clock, Date.now unless given. */
export type Reach = { fetch?: typeof fetch; now?: () => number }

/** The clock a step reads. */
export const nowOf = (reach: Reach): number => (reach.now ?? Date.now)()

let tail: Promise<unknown> = Promise.resolve()
/** The reaches a step got while it runs: a step it runs runs within it, not after it. */
const running = new WeakSet<Reach>()

/** `step` once every step before it has ended, then the next; a step called from within one runs at once, as part of it. */
export function oneAtATime<T>(reach: Reach, step: (reach: Reach) => Promise<T>): Promise<T> {
  if (running.has(reach)) return step(reach)
  const within: Reach = { ...reach }
  running.add(within)
  const run = tail.then(() => step(within))
  tail = run.catch(() => undefined)
  return run
}

/**
 * `reach` for a caller that orders its own steps, as the connector does for each AI app's call: a
 * step given it runs at once, never queued behind another caller's, since a server is no one device.
 * Two such steps given copies of one list of pieces may both try one: the host takes it once, and
 * refuses the other as spent, which drops it.
 */
export function ownTurn(reach: Reach): Reach {
  const own: Reach = { ...reach }
  running.add(own)
  return own
}

/** `reach` with `fetch` in its place: within the step `reach` runs within, if it does, so a step given it runs as part of that one. */
export function withFetch(reach: Reach, through: typeof fetch): Reach {
  const changed: Reach = { ...reach, fetch: through }
  if (running.has(reach)) running.add(changed)
  return changed
}

/**
 * What hosts made of one request: the hosts that took every entry in it, and the others, each with the
 * first reason, and, where the host gives one as text, its `payment` field: our host gives there the
 * price of a write it refused for lack of credits, in credits as decimal text.
 */
export type Sent = { took: string[]; refused: Array<{ host: string; error: string; message?: string; payment?: string }>; outcomes: WriteOutcome[] }

/** Why a host did not take every entry, or null when it took them all, `already here` counting as taken. */
function refusalOf(outcome: WriteOutcome, count: number): { error: string; message?: string; payment?: string } | null {
  if (outcome.status !== 200) return { error: outcome.error ?? `status ${outcome.status}`, ...(outcome.message !== undefined && { message: outcome.message }) }
  const failed = outcome.results.find((r) => !r.ok)
  if (failed) return { error: failed.error ?? 'refused', ...(failed.message !== undefined && { message: failed.message }), ...(typeof failed.payment === 'string' && { payment: failed.payment }) }
  return outcome.results.length === count ? null : { error: 'missing', message: `answered ${outcome.results.length} of ${count}` }
}

/** What hosts made of a request of `count` units, from each host's outcome. */
function sentOf(outcomes: WriteOutcome[], count: number): Sent {
  const sent: Sent = { took: [], refused: [], outcomes }
  for (const outcome of outcomes) {
    const why = refusalOf(outcome, count)
    if (why) sent.refused.push({ host: outcome.host, ...why })
    else sent.took.push(outcome.host)
  }
  return sent
}

/**
 * Whether a host's answer said no: it answered, and named why, as a host does. One that did not answer,
 * or answered with no word of its own, such as a gateway's page, may have done what was asked.
 */
export function saidNo(outcome: WriteOutcome): boolean {
  if (outcome.status === 0) return false
  return (outcome.status === 200 ? outcome.results.find((r) => !r.ok)?.error : outcome.error) !== undefined
}

/** One request, one folder's `entries`, to each of `hosts`, by the standard's `write`. */
export async function send(hosts: readonly string[], entries: Entry[], reach: Reach): Promise<Sent> {
  const outcomes = await write([...new Set(hosts)], entries, { ...(reach.fetch && { fetch: reach.fetch }) })
  return sentOf(outcomes, entries.length)
}

/**
 * A file's bytes to each of `hosts`, by the standard's `upload`, once an entry they hold names them:
 * what each made of it, as of a request of one unit, `already here` counting as taken.
 */
export async function sendFile(hosts: readonly string[], bytes: Uint8Array, type: string, reach: Reach): Promise<Sent> {
  const outcomes = await upload([...new Set(hosts)], bytes, type, { ...(reach.fetch && { fetch: reach.fetch }) })
  const why = (o: { error?: string; message?: string }) => ({ ...(o.error !== undefined && { error: o.error }), ...(o.message !== undefined && { message: o.message }) })
  return sentOf(
    outcomes.map((o): WriteOutcome => (o.status === 200 ? { host: o.host, status: 200, results: [{ i: 0, ok: o.ok, ...why(o) }] } : { host: o.host, status: o.status, results: [], ...why(o) })),
    1,
  )
}
