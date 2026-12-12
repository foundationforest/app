// A host's answer the inside cannot use, told apart from a request that never reached it. The host's
// client throws its own Error for both an answer that does not check (a directory, a buy's pieces)
// and, through fetch, a request that failed on the way. The first is the host's doing and is
// refused, HostSaid `bad_answer`; the second is given as it is, so the step can be tried again.

import { HostSaid } from '../host/client.ts'
import { BAD_ANSWER } from './checks.ts'
import type { Reach } from './send.ts'

/** `reach`'s fetch, noting whether any host answered: an error after that is the answer's. */
export function noting(reach: Reach): { fetch: typeof fetch; answered: () => boolean } {
  let answered = false
  const through = reach.fetch ?? fetch
  return {
    fetch: (async (...args: Parameters<typeof fetch>) => {
      const res = await through(...args)
      answered = true
      return res
    }) as typeof fetch,
    answered: () => answered,
  }
}

/** The errors reading an answer throws: the client's own, and those of the JSON and bytes it reads. */
const READING = ['Error', 'TypeError', 'RangeError', 'SyntaxError']

/**
 * An error from the host's client as the inside gives it: the host's refusal, a failed request, and
 * an error of the inside's own, named, as they are; one from reading the answer, once the host
 * answered, HostSaid `bad_answer`.
 */
export function asAnswer(err: unknown, answered: boolean, host: string, what: string): unknown {
  if (err instanceof HostSaid || !answered || !(err instanceof Error) || !READING.includes(err.name)) return err
  return new HostSaid(200, BAD_ANSWER, `${host} ${what}: ${err.message}`)
}
