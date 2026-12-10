// A profile's keys, from the seed and its label, by the standards' recipe (keys/ and hosts/): its
// profile id, its main key, whose public key is its folder id, and the keys its folder's profile
// entry lists. The seed gives each again whenever it is asked, so none is stored.
//
// A profile is never made or removed: for every label the seed already gives its profile id and its
// main key. What starts and closes is its folder at its hosts. Each life of a folder begins at its
// start: the `start` of the profile entry that began it, the first or one that started it again.
//
// Access key ids are not random here. Each is the first 16 bytes of HKDF-SHA512 of the main key's
// secret with the text `forest-app/key/<family>/<start>/<count>`: its family, `app` for the app's
// own key and `handed` for the keys handed out, the spare among them; the start of the life it is
// listed in; and its count in that family and life, from 1. So any device tells the app's own key,
// the spare and the handed-out keys apart with nothing kept, and a folder started again never lists
// an id it listed before, even where every host lost its profile entry: a new life has a new start.
// Without the main key's secret, nobody tells such an id from 16 random bytes, and none comes twice.
//
// Knock keys and folder keys keep the standard's counts, from 1: the profile entry says the current
// ones, and the hosts' update rules keep them going up when a folder is closed and started again.

import { type AccessKey, type KnockKey, type MainKey, accessKey, folderKey, hkdf, knockKey, mainKey, profileId } from '@foundationforest/keys'
import { folderIdOf } from '@foundationforest/hosts'

/** The families of access keys: the app's own, and the ones handed out, the spare among them. */
export const FAMILIES = ['app', 'handed'] as const
export type Family = (typeof FAMILIES)[number]

/** Bytes in an access key's id. */
export const KEY_ID_BYTES = 16

const isStart = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0
const isCount = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 1

/**
 * The text an access key's id is made with. Its bytes never change: every device must find the same
 * ids for the same keys. Each part is a family's name or a number in decimal, so none can spell
 * another.
 */
export function keyText(family: Family, start: number, count: number): string {
  if (!FAMILIES.includes(family)) throw new Error(`a family is one of ${FAMILIES.join(', ')}`)
  if (!isStart(start)) throw new Error('a start is whole milliseconds since 1970')
  if (!isCount(count)) throw new Error('a count is a whole number from 1')
  return `forest-app/key/${family}/${start}/${count}`
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

/** The id of an access key: 16 bytes from the main key's secret, its family, its life's start and its count, as 32 lower-case hex characters. */
export async function keyId(mainSecret: Uint8Array, family: Family, start: number, count: number): Promise<string> {
  return hex(await hkdf(mainSecret, keyText(family, start, count), KEY_ID_BYTES))
}

/** An access key with its id. */
export type Keyed = { id: string; key: AccessKey }

/** The access key of a family, a life's start and a count: its id, and the key that id gives (the standard's `accessKey`). */
export async function keyOf(mainSecret: Uint8Array, family: Family, start: number, count: number): Promise<Keyed> {
  const id = await keyId(mainSecret, family, start, count)
  return { id, key: await accessKey(mainSecret, id) }
}

/** Where a listed id comes from: its family and count in the life asked about. */
export type Whose = { family: Family; count: number }

/**
 * Which of `ids` are this folder's own keys of the life that began at `start`, each with its family
 * and count; an id from another life, or not made this way, is left out. Counts go up from 1 with no
 * gap in each family, so trying as many counts as there are ids finds every one.
 */
export async function whose(mainSecret: Uint8Array, start: number, ids: string[]): Promise<Map<string, Whose>> {
  const listed = new Set(ids)
  const found = new Map<string, Whose>()
  for (const family of FAMILIES) {
    for (let count = 1; count <= listed.size; count++) {
      const id = await keyId(mainSecret, family, start, count)
      if (!listed.has(id)) break
      found.set(id, { family, count })
    }
  }
  return found
}

/** A profile's keys for one life of its folder. */
export type ProfileKeys = {
  label: string
  /** The profile's id; none for the empty label, the Profiles folder, which takes part in no proof. */
  profileId?: string
  /** Signs the profile entry, and nothing else. */
  main: MainKey
  /** The main key's public key in base58: where the folder lives. */
  folder: string
  /** The app's own access key. */
  app: Keyed
  /** The spare: the next key to hand out, listed before anyone holds it. */
  spare: Keyed
  /** The knock key of its count. */
  knock: KnockKey & { count: number }
  /** The folder key of its count: what locked entries are locked with now. */
  folderKey: { count: number; key: Uint8Array }
}

/**
 * A profile's keys, for the life of its folder that began at `start`: its profile id, main key and
 * folder id, the app's own key (count 1 unless told), the spare (the handed-out key of `spare`, 1
 * unless told), and the knock key and folder key of their counts (1 unless told).
 */
export async function profileKeys(seed: Uint8Array, label: string, start: number, counts: { app?: number; spare?: number; knock?: number; folderKey?: number } = {}): Promise<ProfileKeys> {
  const main = await mainKey(seed, label)
  const knock = counts.knock ?? 1
  const folder = counts.folderKey ?? 1
  return {
    label,
    ...(label !== '' && { profileId: await profileId(seed, label) }),
    main,
    folder: folderIdOf(main.publicKey),
    app: await keyOf(main.secret, 'app', start, counts.app ?? 1),
    spare: await keyOf(main.secret, 'handed', start, counts.spare ?? 1),
    knock: { ...(await knockKey(main.secret, knock)), count: knock },
    folderKey: { count: folder, key: await folderKey(main.secret, folder) },
  }
}
