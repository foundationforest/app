// Morning emails, for the screens: the inside's (inside/emails.ts), with the seed, the hosts and the
// notify service the app is set to (config.ts). Nothing of them is kept on the device: the email,
// its secret and each profile's push address are kept locked in the Profiles folder, where a new
// device finds them with the seed. What was read is held in memory, for this page's life alone.

import { type Emails, type EmailsState, type Listed, emailsState, givePushAddresses, readEmails, readStarted, seenBy, turnOffEmails, turnOnEmails } from '../../inside/index.ts'
import { HOSTS, NOTIFY } from '../config.ts'

/** The emails as last read with the seed, for this page's life: undefined until read. */
let held: Emails | null | undefined

/** Where morning emails stand: read from the Profiles folder, then asked of their service. Where they are on or waiting, a started profile with no push address yet gets one. */
export async function readState(seed: Uint8Array): Promise<EmailsState> {
  const state = await emailsState(seed, HOSTS)
  held = state.emails
  if (state.state !== 'off') await giveAddresses(seed).catch(() => undefined)
  return state
}

/** Morning emails turned on for `email`, with this device's time zone and language, each started profile given a push address. */
export async function turnOn(seed: Uint8Array, email: string): Promise<EmailsState> {
  if (!NOTIFY) throw new Error('No notify service is set.')
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const lang = navigator.language || 'en'
  const { folders } = await readStarted(seed, HOSTS)
  held = undefined
  const { state } = await turnOnEmails(seed, { service: NOTIFY, email, zone, lang, folders }, HOSTS)
  // Read again at the next seen: the state was read before the push addresses were made.
  return state
}

/** Morning emails turned off: the email gone at the service, each push address at its hosts, and what the Profiles folder kept. */
export async function turnOff(seed: Uint8Array): Promise<void> {
  held = undefined
  await turnOffEmails(seed, HOSTS)
  held = null
}

/** A push address for each started profile that has none, where morning emails are kept: after a profile starts, or `folders` as listed then. */
export async function giveAddresses(seed: Uint8Array, folders?: readonly Listed[]): Promise<void> {
  await givePushAddresses(seed, folders ?? (await readStarted(seed, HOSTS)).folders, HOSTS)
  held = undefined
}

/** The news of `label`'s profile cleared at the service, once the app has read its messages. Never in the way: a failure leaves a morning email to come. */
export async function seen(seed: Uint8Array, label: string): Promise<void> {
  try {
    if (held === undefined) held = (await readEmails(seed, HOSTS)).emails
    await seenBy(held, label)
  } catch {
    // The next read tries again.
  }
}
