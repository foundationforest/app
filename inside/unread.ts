// What this device counts as news not opened here: for each profile, the cursor its knocks were last
// listed at on this device, and the conversations with news since that were not opened here. One text,
// locked with the seed (device.ts), in a keeper the app passes in, each change in its turn. Another
// device counts for itself. See README.md, What a device keeps.
//
// A knock id alone lets anyone raise that conversation's flag at the profile's hosts, which makes it
// news again: a flag is not signed (the conversations standard). So the text never holds one: it keeps
// a keyed hash of each, 16 bytes of HMAC-SHA256 under a key made from the seed, which raises nothing,
// opens nothing, and can't be turned back into the id. Opening a conversation hashes its knock again.

import { hkdf } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import { type Cursor, type Speaker, news } from './conversations.ts'
import type { Keeper } from './credits.ts'
import { lockOnDevice, openOnDevice } from './device.ts'
import type { Failed } from './read.ts'
import type { Reach } from './send.ts'

/** A profile's place on this device: where its knocks were last listed, and the keyed hash of each conversation with news not opened here. */
type Place = { cursor: Cursor; news: string[] }

/** What the device keeps, by each profile's folder id. */
type Unread = { [folder: string]: Place }

/** The texts the lock's key and the hashes' key are made with, from the seed. Their bytes never change, whatever their words become: what they locked and hashed must open and match again on any device, after any update. */
const TEXT = 'forest-app/unread'
const HASH_TEXT = 'forest-app/unread-hash'

/** Bytes of each hash kept. */
const HASH_BYTES = 16

/** The counts by profile, and the hosts that did not list, each with the profile it was listed for. */
export type UnreadCounts = { counts: { [folder: string]: number }; failed: Array<Failed & { folder: string }> }

const opened = async (seed: Uint8Array, text: string | null): Promise<Unread> => (text === null ? {} : ((await openOnDevice(seed, TEXT, text, 'the news not yet opened')) as Unread))

/** The keyed hash of each knock id, with the key made from the seed. */
async function hasher(seed: Uint8Array): Promise<(knock: string) => Promise<string>> {
  const key = await crypto.subtle.importKey('raw', new Uint8Array(await hkdf(seed, HASH_TEXT, 32)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return async (knock) => b64u.encode(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(knock))).slice(0, HASH_BYTES))
}

/**
 * How many conversations of each profile have news not opened here, after listing each profile's
 * knocks since this device last did, one profile after another. A profile listed here for the first
 * time counts nothing: its cursor is set, and only news after it counts. A host that does not list
 * keeps its place, and is in `failed`. A conversation this device starts knocks the profile's own
 * folder too: mark it opened.
 */
export async function unreadCounts(seed: Uint8Array, profiles: readonly Speaker[], keeper: Keeper, reach: Reach = {}): Promise<UnreadCounts> {
  const hash = await hasher(seed)
  const counts: UnreadCounts['counts'] = {}
  const failed: UnreadCounts['failed'] = []
  await keeper.update(async (text) => {
    const kept = await opened(seed, text)
    // One profile after another, never two side by side, as the total reads them (Writing rules).
    for (const me of profiles) {
      const place = kept[me.folder]
      const listed = await news(me, place?.cursor ?? {}, reach)
      failed.push(...listed.failed.map((f) => ({ ...f, folder: me.folder })))
      const fresh = place ? await Promise.all(listed.knocks.map(hash)) : []
      kept[me.folder] = { cursor: listed.cursor, news: [...new Set([...(place?.news ?? []), ...fresh])] }
    }
    for (const me of profiles) counts[me.folder] = kept[me.folder]!.news.length
    return lockOnDevice(seed, TEXT, kept)
  })
  return { counts, failed }
}

/** A conversation opened here, by the profile's folder id and its knock id (`Conversation.knock`): it no longer counts on this device. */
export async function openedHere(seed: Uint8Array, folder: string, knock: string, keeper: Keeper): Promise<void> {
  const tag = await (await hasher(seed))(knock)
  await keeper.update(async (text) => {
    const kept = await opened(seed, text)
    const place = kept[folder]
    if (!place?.news.includes(tag)) return text
    kept[folder] = { ...place, news: place.news.filter((n) => n !== tag) }
    return lockOnDevice(seed, TEXT, kept)
  })
}
