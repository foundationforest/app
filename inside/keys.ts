// A profile's keys, from the seed and its label, by the standards' recipe (keys/ and hosts/): its
// profile id, its main key, whose public key is its folder id, and the access keys its profile entry
// lists. The seed gives each again whenever it is asked, so none is stored.
//
// A profile is never made or removed: for every label the seed already gives its profile id and its
// main key. What starts and closes is its folder at its hosts. Each life of a folder begins at its
// start: the `start` of the profile entry that began it, the first or one that started it again.
//
// Access key ids are not random here. Each is the first 16 bytes of HKDF-SHA512 of the main key's
// secret with the text `forest-app/key/<family>/<start>/<count>`: its family, `app` for the app's
// own key and `handed` for the keys handed out to AI apps, the spare among them; the start of the
// life it is listed in; and its count in that family and life, from 1. So any device tells the app's
// keys from handed ones by the id alone, and a folder started again never lists an id it listed
// before, even where every host lost its profile entry: a new life has a new start. Without the main
// key's secret, nobody tells such an id from 16 random bytes.

import { type ListedKey, RIGHTS, type Right, folderIdOf, listKey } from '@foundationforest/hosts'
import { type AccessKey, type MainKey, accessKey, hkdf, mainKey, profileId } from '@foundationforest/keys'
import { hex } from '@scure/base'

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

/** The id of an access key: 16 bytes from the main key's secret, its family, its life's start and its count, as 32 lower-case hex characters. */
export async function keyId(mainSecret: Uint8Array, family: Family, start: number, count: number): Promise<string> {
  return hex.encode(await hkdf(mainSecret, keyText(family, start, count), KEY_ID_BYTES))
}

/** An access key with its id. */
export type Keyed = { id: string; key: AccessKey }

/** The access key of a family, a life's start and a count: its id, and the key that id gives (the standard's `accessKey`). */
export async function keyOf(mainSecret: Uint8Array, family: Family, start: number, count: number): Promise<Keyed> {
  const id = await keyId(mainSecret, family, start, count)
  return { id, key: await accessKey(mainSecret, id) }
}

/** Where a listed key comes from: its family and count in the life asked about. */
export type Whose = { family: Family; count: number }

/**
 * Which keys of a profile entry's list (the standard's `keysOf`, ended keys included) are this
 * folder's own keys of the life that began at `start`, each with its family and count; a key of
 * another life, or not made this way, is left out. Every count up to the list's length is tried in
 * each family, past any gap: a count beyond it would mean more counts skipped than keys listed.
 */
export async function whose(mainSecret: Uint8Array, start: number, keys: readonly Pick<ListedKey, 'id'>[]): Promise<Map<string, Whose>> {
  const listed = new Set(keys.map((k) => k.id))
  const found = new Map<string, Whose>()
  for (const family of FAMILIES) {
    for (let count = 1; count <= listed.size; count++) {
      const id = await keyId(mainSecret, family, start, count)
      if (listed.has(id)) found.set(id, { family, count })
    }
  }
  return found
}

/** A profile's keys for one life of its folder. */
export type ProfileKeys = {
  /** The profile's id; none for the empty label, the Profiles folder, which takes part in no proof. */
  profileId?: string
  /** Signs the profile entry, and nothing else. */
  main: MainKey
  /** The main key's public key in base58: where the folder lives. */
  folder: string
  /** The app's own access key, count 1. */
  app: Keyed
  /** The spare: the next key to hand out, handed count 1, listed before anyone holds it. None for the empty label: only the person's own keys open the Profiles folder. */
  spare?: Keyed
}

/** A profile's keys for the life of its folder that began at `start`: its profile id, main key and folder id, the app's own key and, but for the empty label, the spare. */
export async function profileKeys(seed: Uint8Array, label: string, start: number): Promise<ProfileKeys> {
  return { ...(label !== '' && { profileId: await profileId(seed, label) }), ...(await lifeKeys(await mainKey(seed, label), label, start)) }
}

/** The keys of the life that began at `start`, from the main key alone: its folder id, the app's own key and, but for the empty label, the spare. */
export async function lifeKeys(main: MainKey, label: string, start: number): Promise<Omit<ProfileKeys, 'profileId'>> {
  return {
    main,
    folder: folderIdOf(main.publicKey),
    app: await keyOf(main.secret, 'app', start, 1),
    ...(label !== '' && { spare: await keyOf(main.secret, 'handed', start, 1) }),
  }
}

/** The access keys a profile entry lists for `keys`, the app's key and any spare, each with `rights`, all four unless told. */
export function listedKeys(keys: ProfileKeys, rights: readonly Right[] = RIGHTS): ListedKey[] {
  return [keys.app, ...(keys.spare ? [keys.spare] : [])].map((k) => listKey(k.key, k.id, [...rights]))
}
