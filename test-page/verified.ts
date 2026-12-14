// The test page's verified profile: a label typed in, whose folder is started, gets its verification
// proofs, made on this device in the inside's worker and kept in its folder at the hosts in
// hosts.ts. Then a folder id, with no passkey, is read as anyone's app would read it: its proofs
// checked, each said by its key, by name only where the key is one this page trusts, the keys the
// verifier in hosts.ts offers.
//
// Starting a market profile's folder needs credits at its host, which the first run's gift does not
// bring: it goes to the Profiles folder. Credits, above (credits.ts), funds the folder of a label
// with pieces and starts it. Start here sends none, so a host refuses it; Start says where to go when
// the host refuses, and Make when the folder is not started. Start is the browser test's way in:
// there the host is a stand-in, given credits first. Make pays for its write as every write is paid:
// from the stock Credits buys, only where the host refuses it for lack of credits.
//
// The page keeps one thing for this section: the inside's mark (mark.ts).

import { folderIdOf } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'

import {
  FIRST_PROOF,
  NeedsPieces,
  NotStarted,
  NotTaken,
  type Shown,
  type Threads,
  type Trusted,
  makeVerificationProofs,
  provingThreads,
  readVerificationProofs,
  readVerifier,
  startFolder,
  thisDevice,
  trustedOf,
} from '../inside/index.ts'
import { fundedLine, keeperOf } from './credits.ts'
import { HOSTS, VERIFIER } from './hosts.ts'
import { mark } from './mark.ts'
import { SETUPS } from './setups.ts'
import { $, type Steps, button } from './steps.ts'

const NO_CREDITS = "starting a market profile's folder needs credits at its host: fund and start it under Credits, above, with this label"
const short = (text: string) => `${text.slice(0, 8)}…`

/** The label typed in, refused when empty: the Profiles folder shows no verification proof. */
function marketLabel(): string {
  const label = $<HTMLInputElement>('verified-label').value
  if (label === '') throw new Error('Type a label: the Profiles folder, the empty label, shows no verification proof.')
  return label
}

/** The folder id of `label`, said and put where Read takes it. */
async function folderOf(steps: Steps, seed: Uint8Array, label: string): Promise<string> {
  const folder = folderIdOf((await mainKey(seed, label)).publicKey)
  steps.say(`folder id: ${folder}`)
  $<HTMLInputElement>('verified-folder').value = folder
  return folder
}

const WHY: Record<Threads['why'], string> = {
  unfinished: 'a run on several threads did not finish on this device, or made no proof in its time',
  memory: 'the browser says this device has less than 4 GB of memory',
  cores: 'up to four, never more than the cores',
}

/** `count` threads, in words. */
const threadsOf = (count: number) => `${count} thread${count === 1 ? '' : 's'}`

/** Why a run takes the threads it does, as the inside's rule reads this device, and the count. */
function threadsLine(): { line: string; threads: number } {
  const device = thisDevice()
  const { threads, why } = provingThreads(mark.isSet(), device)
  return { line: `cores: ${device.cores}, memory: ${device.memory === undefined ? 'not told' : `${device.memory} GB`}, mark: ${mark.isSet() ? 'set' : 'not set'}\nproves on ${threadsOf(threads)}: ${WHY[why]}`, threads }
}

/** The keys this page trusts: the verifier's in hosts.ts, as it offers them, the inside's default (trustedOf). */
export async function trustedKeys(): Promise<Trusted[]> {
  return trustedOf(await readVerifier(VERIFIER))
}

/** A proof as the reader's check says it: by whom first, a key this page does not trust before anything else. */
function shownLine({ path, key, checks, profileId, unknownVersion, trusted }: Shown): string {
  const by = trusted === null ? `by a key this page does not trust, ${short(key)}` : `by ${trusted}`
  const what = checks ? `checks, profile id ${profileId}` : unknownVersion ? `version ${unknownVersion}, which this app does not know` : 'does not check'
  return `${by}: ${what} (${path})`
}

export type Seeds = {
  /** `action` with the seed of the passkey in use, asking for it when it is not held. */
  withSeed<T>(action: (seed: Uint8Array) => Promise<T>): Promise<T>
}

/** The verified profile's buttons. */
export function verifiedProfile({ withSeed }: Seeds): void {
  button('verified-start', 'verified-start-out', (steps: Steps) =>
    withSeed(async (seed) => {
      const label = marketLabel()
      await folderOf(steps, seed, label)
      try {
        await steps.time(`start its folder at ${HOSTS.join(', ')}`, async () => startFolder(await mainKey(seed, label), label, { hosts: HOSTS }))
        steps.say('started')
      } catch (err) {
        if (err instanceof NotTaken) steps.say(`not started: ${NO_CREDITS}`)
        throw err
      }
    }),
  )

  button('verified-make', 'verified-make-out', (steps: Steps) =>
    withSeed(async (seed) => {
      const label = marketLabel()
      await folderOf(steps, seed, label)
      const rule = threadsLine()
      steps.say(rule.line)
      try {
        const keeper = await keeperOf(seed)
        const made = await steps.time('make and keep its verification proofs', () => makeVerificationProofs(seed, keeper, label, HOSTS, { setup: SETUPS.verification, mark, profiles: HOSTS }))
        steps.say(`made and kept: ${made.made.length ? made.made.map(short).join(', ') : 'none'}`)
        if (made.made.length) steps.say(`on ${threadsOf(made.threads)}${made.threads < rule.threads ? `: no proof came on ${rule.threads} in ${FIRST_PROOF / 1000} s, so made again on one, and the mark set` : ''}`)
        steps.say(`left: ${made.left.length ? made.left.map(short).join(', ') : 'none'}`)
        if (!made.made.length && !made.left.length) steps.say('the Profiles folder keeps no signature: take a check first (the first run)')
        if (made.sent) steps.say(`taken by: ${made.sent.took.join(', ')}`)
        if (made.made.length) steps.say(fundedLine(made))
      } catch (err) {
        if (err instanceof NotStarted) steps.say(`its folder is not started: ${NO_CREDITS}`)
        if (err instanceof NeedsPieces) steps.say('not kept: its host wants credits for the write, and the stock is short: Buy the stock under Credits, above, then Make again')
        throw err
      }
    }),
  )

  button('verified-read', 'verified-read-out', async (steps: Steps) => {
    const folder = $<HTMLInputElement>('verified-folder').value.trim()
    if (folder === '') throw new Error('Type a folder id, or Start or Make one above.')
    steps.say(`reads folder ${folder} at ${HOSTS.join(', ')}, with no passkey, as anyone's app would`)
    const trusted = await steps.time(`read the keys this page trusts, ${VERIFIER}'s`, trustedKeys)
    const read = await steps.time('read and check its verification proofs', () => readVerificationProofs(folder, HOSTS, trusted))
    steps.say(`its profile entry states the label: ${read.label ?? 'none, the folder is closed'}`)
    if (!read.proofs.length) steps.say('it shows no verification proof')
    for (const shown of read.proofs) steps.say(shownLine(shown))
    for (const f of read.failed) steps.say(`${f.host} did not answer: ${f.error}`)
    if (read.held.length) steps.say(`also held at, not asked: ${read.held.join(', ')}`)
  })
}
