// What You shows on its rows, read with the seed and remembered on the device (screens/session.ts):
// the person's credits as one number (creditsTotal; inside/README.md, Credits), the AI apps connected, and
// where morning emails stand. Read only while You or a page under it is open and the seed is held, so
// no host or notify service is asked for them on any other screen. One after another, each on its
// own: one that fails leaves what was remembered.

import { type Connection, cleanName, creditsTotal, emailsState, listConnections } from '../../inside/index.ts'
import { HOSTS, NOTIFY } from '../config.ts'
import { type AiApp, change, ifHeld, onHeld } from '../session.ts'
import { keeper } from './profiles.ts'

/** A connection as Your AI lists it. */
export const aiApp = (c: Connection): AiApp => ({ id: c.id, name: cleanName(c.name) ?? 'An AI app', profiles: c.profiles.length, ending: c.ended })

/** The AI apps connected, read and remembered. */
export async function readAi(seed: Uint8Array): Promise<AiApp[]> {
  const ai = (await listConnections(seed, HOSTS)).connections.map(aiApp)
  change({ ai })
  return ai
}

/** The credits, remembered only when every part was read: a total short of a host says less than the person holds. */
async function readCredits(seed: Uint8Array): Promise<void> {
  const { millionths, notRead } = await creditsTotal(seed, await keeper(seed), HOSTS)
  if (notRead.length === 0) change({ credits: millionths })
}

/** Where morning emails stand, remembered: never the email itself. */
async function readEmails(seed: Uint8Array): Promise<void> {
  change({ emails: (await emailsState(seed, HOSTS)).state })
}

/** Everything You shows, read again. */
export async function readYou(seed: Uint8Array): Promise<void> {
  await readCredits(seed).catch(() => undefined)
  await readAi(seed).catch(() => undefined)
  if (NOTIFY) await readEmails(seed).catch(() => undefined)
}

/** When You last read, in ms since 1970: it reads again only a minute later, so going back and forth asks nothing. */
let readAt = 0

/** For as long as You is open: what it shows read once the seed is held, now or when it comes. Gives back how to stop. */
export function readYouWhenHeld(): () => void {
  const read = () => {
    if (Date.now() - readAt < 60_000) return
    void ifHeld(async (seed) => {
      readAt = Date.now()
      await readYou(seed)
    }).catch(() => undefined)
  }
  read()
  return onHeld(read)
}
