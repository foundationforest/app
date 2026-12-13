// The test page's People: the person's one profile in no market, label people, at the hosts in
// hosts.ts (README.md, People). Start People starts its folder, funded from the stock where the host
// asks, and says its folder id, for the other person to type. Ask sends a connect to the People
// folder id typed, in the conversation of the two where one is read, else a new one, with the words
// typed and the person's name as a facts proof made on this device for that folder, where a kept
// signature holds one; answering an ask is asking back. See asks reads, for each conversation of
// two, where the two stand, the other's name checked then; it writes nothing. Write writes this
// person's connection with the folder typed, once both have asked; Remove deletes it. Both are paid
// as a listing is. The section keeps nothing of its own: credits' text (credits.ts), and the mark
// while a proof is made (mark.ts).

import { creditsText } from '../host/client.ts'
import {
  ConnectRefused,
  type Keeper,
  type Named,
  type Standing,
  type Trusted,
  askToConnect,
  connectionPath,
  connectionWith,
  peopleFolder,
  peopleSpeaker,
  readConversations,
  removeConnection,
  startPeople,
  theirName,
  writeConnection,
} from '../inside/index.ts'
import { keeperOf } from './credits.ts'
import type { Seeds } from './first-run.ts'
import { HOSTS, VERIFIER } from './hosts.ts'
import { mark } from './mark.ts'
import { SETUPS } from './setups.ts'
import { $, type Steps, button } from './steps.ts'
import { trustedKeys } from './verified.ts'

const HOST = HOSTS[0]!

/** What a write was funded with at the host. */
const fundedLine = ({ funded }: { funded: { [host: string]: number } }) => `funded with: ${funded[HOST] === undefined ? 'nothing' : `${creditsText(funded[HOST])} credits`}`

/** A name as a line: its facts' values, and the verifier whose key signed them. */
const nameLine = (named: Named) => `${named.name.map((f) => f.value).join(', ')}, checked under ${named.verifier}`

/** The other's People folder id, typed in. */
function otherFolder(): string {
  const folder = $<HTMLInputElement>('people-folder').value.trim()
  if (folder === '') throw new Error("Type the other's People folder id: theirs shows under Start People, on their device.")
  return folder
}

/** Where the two stand, as lines; the other's name checked now, as the screen asks for it. */
async function standingLines(steps: Steps, me: { folder: string }, standing: Standing, trusted: readonly Trusted[]): Promise<void> {
  steps.say(`${standing.other}: ${standing.stands}`)
  const theirs = standing.theirs
  if (theirs) {
    const named = await steps.time('  check the name in their ask', () => theirName(me, theirs.conversation, theirs.message, trusted))
    steps.say(`  their words: ${theirs.message.shown.text ?? 'none'}`)
    steps.say(`  their name: ${named ? nameLine(named) : 'none that holds: their words stand with no mark'}`)
  }
  if (standing.written) steps.say(`  yours names them by ${'profileId' in standing.written ? `profile id ${standing.written.profileId}` : 'their folder'}`)
  if (standing.removed !== null) steps.say(`  removed by you at ${new Date(standing.removed).toISOString()}`)
  steps.say(`  they hold one about you: ${standing.held === null ? 'not read' : standing.held ? 'yes' : 'no'}`)
  for (const f of standing.failed) steps.say(`  not read: ${f.host}`)
}

/** The People section's buttons. */
export function peoplePart({ current, withSeed }: Seeds): void {
  const withKeeper = (action: (seed: Uint8Array, keeper: Keeper) => Promise<void>) => withSeed(current(), async (seed) => action(seed, await keeperOf(seed)))
  const step = (id: string, action: (steps: Steps) => Promise<void>) => button(id, `${id}-out`, action)
  /** The conversations of this person's People profile. */
  const conversationsOf = async (steps: Steps, seed: Uint8Array) => {
    const me = await peopleSpeaker(seed, HOSTS)
    return { me, ...(await steps.time('read the conversations of your People profile', () => readConversations(me))) }
  }

  step('people-start', (steps) =>
    withKeeper(async (seed, keeper) => {
      steps.say(`your People folder id: ${await peopleFolder(seed)}`)
      const started = await steps.time(`start it at ${HOSTS.join(', ')}, funded where the host asks`, () => startPeople(seed, keeper, HOSTS))
      steps.say(fundedLine(started))
    }),
  )

  step('people-ask', (steps) =>
    withKeeper(async (seed, keeper) => {
      const other = otherFolder()
      const text = $<HTMLInputElement>('people-text').value
      const { conversations } = await conversationsOf(steps, seed)
      const conversation = conversations.find((c) => c.members.length === 2 && c.members.includes(other))
      const trusted = await steps.time(`read the keys this page trusts, ${VERIFIER}'s`, trustedKeys)
      const asked = await steps.time(conversation ? 'ask, in your conversation of two' : 'ask, in a new conversation of two', () =>
        askToConnect(seed, keeper, { folder: other, hosts: HOSTS }, { ...(text !== '' && { text }), ...(conversation && { conversation }) }, { trusted, proving: { setup: SETUPS.facts, mark, profiles: HOSTS } }, HOSTS),
      )
      steps.say(`asked: message ${asked.number}, ${conversation ? 'in the conversation read' : 'in a new conversation'}`)
      steps.say(`your name shown: ${asked.named ? nameLine(asked.named) : 'none: no signature kept in your Profiles folder holds a name'}`)
    }),
  )

  step('people-asks', (steps) =>
    withSeed(current(), async (seed) => {
      const { me, conversations, failed } = await conversationsOf(steps, seed)
      const others = [...new Set(conversations.filter((c) => c.members.length === 2).flatMap((c) => c.members.filter((m) => m !== me.folder)))]
      if (!others.length) steps.say('no conversation of two')
      const trusted = others.length ? await steps.time(`read the keys this page trusts, ${VERIFIER}'s`, trustedKeys) : []
      for (const other of others) {
        try {
          await standingLines(steps, me, await connectionWith(seed, conversations, other, HOSTS), trusted)
        } catch (err) {
          if (!(err instanceof ConnectRefused)) throw err
          steps.say(`${other}: ${err.why}`)
        }
      }
      for (const f of failed) steps.say(`not read: ${f.host}`)
    }),
  )

  step('people-write', (steps) =>
    withKeeper(async (seed, keeper) => {
      const other = otherFolder()
      const { conversations } = await conversationsOf(steps, seed)
      const trusted = await steps.time(`read the keys this page trusts, ${VERIFIER}'s`, trustedKeys)
      const done = await steps.time('write your connection, if both asked', () => writeConnection(seed, keeper, conversations, other, trusted, HOSTS))
      steps.say(`where you stood: ${done.standing.stands}`)
      if (!done.written || !done.subject) return steps.say('not written: it is written once both have asked')
      steps.say(`written at: ${connectionPath(other)}${done.written.entries.length ? '' : ', as every host held it already'}`)
      steps.say(`naming them by: ${'profileId' in done.subject ? `profile id ${done.subject.profileId}` : 'their folder'}`)
      steps.say(fundedLine(done.written))
    }),
  )

  step('people-remove', (steps) =>
    withKeeper(async (seed, keeper) => {
      const other = otherFolder()
      const { conversations } = await conversationsOf(steps, seed)
      const removed = await steps.time('remove your connection: a delete at its path, dated after every ask read', () => removeConnection(seed, keeper, conversations, other, HOSTS))
      steps.say(`removed: ${connectionPath(other)}${removed.entries.length ? '' : ', which was not there: nothing sent'}`)
      steps.say(fundedLine(removed))
      steps.say('they are told nothing')
    }),
  )
}
