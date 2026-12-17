// A profile's conversations as Messages and a thread show them, through the inside: read with the
// profile's own key, each the other member, the listing it is about, and whether that member's
// handshake holds, so a review of them counts; a message written, the person's first in a
// conversation carrying their handshake by itself (inside/conversations.ts, writeWithHandshake). The
// last read of each profile is kept for this page's life, so a thread opens on it at once and reads
// again behind it.

import { mainKey } from '@foundationforest/keys'

import { type MessageBody, type Opened, type Speaker, readConversations, readListingsAt, withStock, writeWithHandshake, writerAt } from '../../inside/index.ts'
import { HOST, HOSTS } from '../config.ts'
import { shownOf } from './listings.ts'
import { nameIn } from './names.ts'

/** Where a listing is: its folder and its id, as a message names it (the inside does not name the type). */
export type ListingAt = NonNullable<Opened['messages'][number]['shown']['listing']>

export { otherOf, shortId } from './names.ts'
import { keeper } from './profiles.ts'

/** The app's key of `label`'s folder, as a speaker at the hosts. */
export const speakerOf = async (seed: Uint8Array, label: string): Promise<Speaker> => ({ ...(await writerAt(await mainKey(seed, label), HOST)), hosts: HOSTS })

/** The label a member's profile entry states, as last read; null where it states none. */
export function labelOf(c: Opened, folder: string): string | null {
  const label = (c.profiles.get(folder)?.fields.body as { label?: unknown } | undefined)?.label
  return typeof label === 'string' && label !== '' ? label : null
}

/** When a conversation's last message was written, for the list's order. */
export const lastAt = (c: Opened): number => c.messages.at(-1)?.time ?? 0

/** Whether the other member's handshake holds in it: one is checked for this profile, so only theirs can. A review and a report need one, and their first message from the Forest app carries it. */
export const theyShookHands = (c: Opened): boolean => c.handshakes.length > 0

/** The listing a conversation is about: the last one a message named. */
export const listingAtOf = (c: Opened): ListingAt | null => [...c.messages].reverse().find((m) => m.shown.listing)?.shown.listing ?? null

/** A profile's conversations, the newest last, and the name to show for each other member, by knock. */
export type Talks = { label: string; me: Speaker; conversations: Opened[]; names: Map<string, string> }

const kept = new Map<string, Talks>()

/** The last read of `label`'s conversations this page load, if any. */
export const lastTalks = (label: string): Talks | undefined => kept.get(label)

/** `label`'s conversations read now, kept for next time. */
export async function readTalks(seed: Uint8Array, label: string): Promise<Talks> {
  const me = await speakerOf(seed, label)
  const conversations = (await readConversations(me)).conversations.sort((a, b) => lastAt(a) - lastAt(b))
  const names = new Map(await Promise.all(conversations.map(async (c) => [c.knock, await nameIn(c, me.folder)] as const)))
  const talks = { label, me, conversations, names }
  kept.set(label, talks)
  return talks
}

/** One conversation of `label` by its knock, as last read. */
export const talkOf = (label: string, knock: string): { talks: Talks; c: Opened } | null => {
  const talks = kept.get(label)
  const c = talks?.conversations.find((x) => x.knock === knock)
  return talks && c ? { talks, c } : null
}

/** The titles and prices of the listings conversations are about, by folder and id, read once this page load. */
const listings = new Map<string, Promise<{ title: string; price: string } | null>>()

/** The title and price of the listing `c` is about, read from the folder that holds it; null where none, or it is gone. */
export function listingOf(c: Opened, at: ListingAt): Promise<{ title: string; price: string } | null> {
  const key = `${at.folder}/${at.id}`
  let got = listings.get(key)
  if (!got) {
    const label = labelOf(c, at.folder)
    got = label
      ? readListingsAt(at.folder, label, [...new Set([...HOSTS, c.host])]).then(
          (read) => {
            const l = read.listings.find((x) => x.id === at.id)
            return l ? shownOf(l) : null
          },
          () => null,
        )
      : Promise.resolve(null)
    listings.set(key, got)
  }
  return got
}

/**
 * A message the person wrote in `c`, from `label`'s profile, paid from the stock as the inside asks:
 * their first there carries their handshake, signed by the profile's main key, so the other member
 * can review them (writeWithHandshake); any later one is a message alone.
 */
export async function say(seed: Uint8Array, label: string, me: Speaker, c: Opened, body: Omit<MessageBody, 'handshake'>): Promise<void> {
  const main = await mainKey(seed, label)
  await withStock(seed, await keeper(seed), (pieces, reach) => writeWithHandshake(me, main, c, body, pieces, reach))
}
