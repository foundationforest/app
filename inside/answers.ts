// A host's answer the inside cannot use, told apart from a request that never reached it or a host
// that failed. The host's client throws its own Error for an answer that does not check (a directory,
// a buy's pieces), for a status it does not take, and, through fetch, for a request that failed on
// the way. Only the first is the host's doing in the wrong form, refused as HostSaid `bad_answer`:
// a 200 whose body the inside cannot read. The others are given as they are, so the step can be
// tried again.

import { HostSaid } from '../host/client.ts'
import { BAD_ANSWER } from './checks.ts'
import type { Reach } from './send.ts'

/** The statuses whose answer has no body. */
const NO_BODY = [101, 204, 205, 304]

/**
 * `reach`'s fetch, noting the status of the last answer a host gave whole, null before any. An answer
 * is read whole before its status is noted, so one cut off on the way is a failed request, given as
 * it is, never an answer in the wrong form.
 */
export function noting(reach: Reach): { fetch: typeof fetch; status: () => number | null } {
  let status: number | null = null
  const through = reach.fetch ?? fetch
  return {
    fetch: (async (...args: Parameters<typeof fetch>) => {
      const res = await through(...args)
      const body = NO_BODY.includes(res.status) ? null : await res.arrayBuffer()
      status = res.status
      return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers })
    }) as typeof fetch,
    status: () => status,
  }
}

/** The errors reading an answer throws: the client's own, and those of the JSON and bytes it reads. */
const READING = ['Error', 'TypeError', 'RangeError', 'SyntaxError']

/**
 * An error from the host's client as the inside gives it: the host's refusal, a failed request, a
 * status other than 200, and an error of the inside's own, named, as they are; one from reading an
 * answer the host gave with 200, HostSaid `bad_answer`.
 */
export function asAnswer(err: unknown, status: number | null, host: string, what: string): unknown {
  if (err instanceof HostSaid || status !== 200 || !(err instanceof Error) || !READING.includes(err.name)) return err
  return new HostSaid(200, BAD_ANSWER, `${host} ${what}: ${err.message}`)
}

/** An answer the host gave with 200 that the inside cannot use: HostSaid `bad_answer`, saying what. */
export const badAnswer = (host: string, what: string) => new HostSaid(200, BAD_ANSWER, `${host} ${what}`)
