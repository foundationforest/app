// The notice the index sets, one line the screens show on top of every screen while it is set
// (README.md, The screens, The notice): `notice` in the JSON the index answers at `GET /`, a string,
// or null when none is set. Its words live only in the index's own setting, so removing that setting
// takes the line off everywhere with no change here. Anything but a string with words in it is no
// notice: a missing field, a null, an empty string, an answer that is not JSON, an index that does
// not answer. It never throws, so nothing that reads it waits on it or fails by it.

import type { Reach } from './send.ts'

/** How long the read may take before it is no notice. */
const TIMEOUT_MS = 20_000

/** The notice `index` sets, its words as text; null where it sets none or does not answer. */
export async function readNotice(index: string, reach: Reach = {}): Promise<string | null> {
  try {
    const res = await (reach.fetch ?? fetch)(`${index}/`, {
      headers: { accept: 'application/json' },
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (res.status !== 200) return null
    const body = (await res.json()) as unknown
    const notice = typeof body === 'object' && body !== null ? (body as { notice?: unknown }).notice : undefined
    return typeof notice === 'string' && notice.trim() ? notice.trim() : null
  } catch {
    return null
  }
}
