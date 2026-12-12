// The test page's verified profile: a label typed in, whose folder is started, gets its verification
// proofs, made on this device in the inside's worker and kept in its folder at the hosts in
// hosts.ts; then they are read back and checked as anyone's app would, from the folder id alone,
// each by the verifier key it names, said as the verifier in hosts.ts's face, ID or strong key.
//
// Starting a market profile's folder needs credits at its host, which nothing on this page brings
// yet: the first run's gift goes to the Profiles folder. Until the app buys credits (#71), Start
// says so when the host refuses, and Make says so when the folder is not started. Start is the
// browser test's way in: there the host is a stand-in, given credits first.
//
// The page keeps one thing for this section: the inside's mark while a proving run is under way
// (inside/proving.ts), in localStorage, so a run the browser ended proves on one thread from then on.

import { folderIdOf } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'

import {
  type Mark,
  NotStarted,
  NotTaken,
  type Offer,
  ONE_THREAD,
  type Shown,
  UNDER_WAY,
  makeVerificationProofs,
  provingThreads,
  readVerificationProofs,
  readVerifier,
  startFolder,
  thisDevice,
} from '../inside/index.ts'
import { HOSTS, VERIFIER } from './hosts.ts'
import { SETUPS } from './setups.ts'
import { $, type Steps, button } from './steps.ts'

/** Where the mark is kept. */
const MARK_AT = 'forest-test/proving'

/** The inside's mark, in this browser's local storage. */
const mark: Mark = {
  kept: () => localStorage.getItem(MARK_AT),
  keep: (text) => (text === null ? localStorage.removeItem(MARK_AT) : localStorage.setItem(MARK_AT, text)),
}

const NO_CREDITS = "starting a market profile's folder needs credits at its host, which this page cannot buy yet (#71)"
const short = (text: string) => `${text.slice(0, 8)}…`
const labelOf = () => $<HTMLInputElement>('verified-label').value

/** The label typed in, refused when empty: the Profiles folder shows no verification proof. */
function marketLabel(): string {
  const label = labelOf()
  if (label === '') throw new Error('Type a label: the Profiles folder, the empty label, shows no verification proof.')
  return label
}

/** Why a run takes the threads it does, as the inside's rule reads this device. */
function threadsLine(): string {
  const device = thisDevice()
  const kept = mark.kept()
  const threads = provingThreads(kept, device)
  const why =
    kept === ONE_THREAD || kept === UNDER_WAY
      ? 'a proving run did not finish on this device'
      : device.memory !== undefined && device.memory <= 4
        ? 'the browser says this device has 4 GB of memory or less'
        : 'up to four, never more than the cores'
  return `cores: ${device.cores}, memory: ${device.memory === undefined ? 'not told' : `${device.memory} GB`}, mark: ${kept ?? 'none'}\nproves on ${threads} thread${threads === 1 ? '' : 's'}: ${why}`
}

/** A proof as a reader's check says it: by which key of the verifier, or not. */
function shownLine({ path, checked }: Shown, offer: Offer | undefined): string {
  if (!checked) return `${path}: does not check`
  if ('unknownVersion' in checked) return `${path}: version ${checked.unknownVersion}, which this app does not know`
  const kind = offer && (['face', 'id', 'strong'] as const).find((k) => offer[k].key === checked.key)
  return `${path}: checks, by ${kind ? `${offer.name}'s ${kind} key` : `a key this page does not know, ${short(checked.key)}`}, profile id ${checked.profileId}`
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
      const main = await mainKey(seed, label)
      steps.say(`folder id: ${folderIdOf(main.publicKey)}`)
      try {
        await steps.time(`start its folder at ${HOSTS.join(', ')}`, () => startFolder(main, label, { hosts: HOSTS }))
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
      steps.say(threadsLine())
      try {
        const made = await steps.time('make and keep its verification proofs', () => makeVerificationProofs(seed, label, HOSTS, { setup: SETUPS.verification, mark, profiles: HOSTS }))
        steps.say(`made and kept: ${made.made.length ? made.made.map(short).join(', ') : 'none'}`)
        steps.say(`left, as they still check: ${made.left.length ? made.left.map(short).join(', ') : 'none'}`)
        if (!made.made.length && !made.left.length) steps.say('the Profiles folder keeps no signature: take a check first (the first run)')
        if (made.sent) steps.say(`taken by: ${made.sent.took.join(', ')}`)
      } catch (err) {
        if (err instanceof NotStarted) steps.say(`its folder is not started: ${NO_CREDITS}`)
        throw err
      }
    }),
  )

  button('verified-read', 'verified-read-out', (steps: Steps) =>
    withSeed(async (seed) => {
      const folder = folderIdOf((await mainKey(seed, marketLabel())).publicKey)
      steps.say(`reads folder ${folder} alone, as anyone's app would`)
      const offer = await steps.time(`read ${VERIFIER}'s keys`, () => readVerifier(VERIFIER)).catch(() => undefined)
      const read = await steps.time('read and check its verification proofs', () => readVerificationProofs(folder, HOSTS))
      steps.say(`its profile entry states the label: ${read.label ?? 'none, the folder is closed'}`)
      if (!read.proofs.length) steps.say('it shows no verification proof')
      for (const shown of read.proofs) steps.say(shownLine(shown, offer))
      for (const f of read.failed) steps.say(`${f.host} did not answer: ${f.error}`)
    }),
  )
}
