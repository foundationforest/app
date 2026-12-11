// What the browser test runs on both sides, in Node and in Chromium (harness.ts), so the two can be
// compared: a profile's keys and words for a seed, and entries made on one side and checked on the
// other. Values that hold a secret are compared by their SHA-256, never printed.

import { checkProfileSignature, giveNotes, keysOf, listKnock, lockedEntry, openEntry, openNote, profileEntry, readEntry, viewFolder } from '@foundationforest/hosts'
import { exportWords, folderKey, importWords, knockKey } from '@foundationforest/keys'
import { base64, hex } from '@scure/base'

import { listedKeys, profileKeys, whose } from '../../inside/keys.ts'

const sha256 = async (bytes: Uint8Array) => hex.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))))

/** A profile's keys for one life, as public values and hashes of secrets. */
export async function summary(seedHex: string, label: string, start: number) {
  const seed = hex.decode(seedHex)
  const k = await profileKeys(seed, label, start)
  const words = exportWords(seed)
  const knock = await knockKey(k.main.secret, 1)
  return {
    words: await sha256(new TextEncoder().encode(words)),
    wordsBack: hex.encode(importWords(words)) === seedHex,
    profileId: k.profileId ?? null,
    folder: k.folder,
    main: { publicKey: hex.encode(k.main.publicKey), secret: await sha256(k.main.secret) },
    app: { id: k.app.id, signing: hex.encode(k.app.key.signing), encryption: await sha256(k.app.key.encryption), secret: await sha256(k.app.key.secret) },
    spare: k.spare ? { id: k.spare.id, signing: hex.encode(k.spare.key.signing), encryption: await sha256(k.spare.key.encryption) } : null,
    knock: { encryption: await sha256(knock.encryption), secret: await sha256(knock.secret) },
    folderKey: await sha256(await folderKey(k.main.secret, 1)),
    whose: Object.fromEntries(await whose(k.main.secret, start, listedKeys(k))),
  }
}

const TEXT = 'locked on one side, opened on the other'

/** A first profile entry listing the app's key and the spare, and an entry the app's key locked: their bytes in base64. */
export async function entriesMade(seedHex: string, label: string, start: number) {
  const k = await profileKeys(hex.decode(seedHex), label, start)
  const body = await giveNotes(k.main.secret, { hosts: ['https://host.example'], label, start, knock: await listKnock(k.main.secret, 1), folderKey: 1, keys: listedKeys(k) })
  const profile = profileEntry(k.main, body, start)
  const locked = await lockedEntry({ folder: k.folder, id: k.app.id, key: k.app.key }, 'test/locked', { text: TEXT }, start + 1, { count: 1, key: await folderKey(k.main.secret, 1) })
  return { profile: base64.encode(profile.bytes), locked: base64.encode(locked.bytes) }
}

/** Entries made on the other side, checked here: the main key's signature, both counting, and the locked one opened with the app's note. */
export async function entriesChecked(seedHex: string, label: string, start: number, made: { profile: string; locked: string }) {
  const k = await profileKeys(hex.decode(seedHex), label, start)
  const profile = readEntry(base64.decode(made.profile))
  const view = viewFolder(k.folder, [profile, readEntry(base64.decode(made.locked))], start + 2)
  const note = await openNote(k.app.key, keysOf(profile.fields.body).find((key) => key.id === k.app.id)!.note!)
  const opened = await openEntry(view.current.get('test/locked')!, note.folderKeys)
  return { signed: checkProfileSignature(profile), counting: [...view.current.keys()].sort(), opened: opened.body.text === TEXT }
}
