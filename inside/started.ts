// The list of started folders: one locked entry in the person's Profiles folder, at `folders`, that
// holds each folder the person started, its label and its hosts. A new device has only the seed: it
// finds the Profiles folder from it, and from this list which other folders exist and where.
//
// The list is padded, so its size does not say how many folders there are: its body's canonical
// text is filled with spaces, in `pad`, to LIST_BYTES, or to the next multiple of it once the list
// outgrows that. A locked entry shows its size, never what it holds.
//
// Reading gives the list from the hosts that answered, with the hosts that did not. Writing reads
// once, adds each folder given whose label the list lacks, and sends from that one read only if it
// added one: one request to each host the Profiles folder names, every one of which must answer, as
// one that did not could hold a newer list. A listed folder keeps the hosts the list gives it: every
// device gives every folder it knows at each opening, and one holding an old copy must not write it
// back. A host that answers `older` holds a list another device wrote meanwhile: the write reads
// again and applies again, up to ROUNDS times. Two writes dated apart but sent close together still
// leave only the later one's list; a folder that dropped is added again at the next opening of a
// device that knows it (README.md, Writing rules). A reader takes label and hosts and ignores fields
// it does not know; a writer that finds any refuses, so nothing a newer version wrote is lost.
// Nothing scans labels: a folder missing from the list is found when the app tries to start it, as
// startFolder reads first and says AlreadyStarted.

import { type Body, type Entry, MAX_HOSTS, canonical, folderIdOf, folderKeyOf, isDelete, lockedEntry, normalizeOrigin, startOf } from '@foundationforest/hosts'
import { type MainKey, folderKey, mainKey } from '@foundationforest/keys'

import { NotStarted, NotTaken, appWriter, openLocked } from './folders.ts'
import { type Failed, NotAnswered, type Read, readFolderAt } from './read.ts'
import { type Reach, type Sent, nowOf, oneAtATime, send } from './send.ts'
import { NoHosts } from './unlock.ts'

/** Where the list lives in the Profiles folder. */
export const LIST_PATH = 'folders'
/** The size its body's canonical text is padded to, or to a multiple of. */
export const LIST_BYTES = 16_384
/** How many times a write reads again after another device's list, before it stops with NotTaken. */
const ROUNDS = 3

/** One folder the person started: its label and its hosts. */
export type Listed = { label: string; hosts: string[] }

/** The entry at `folders` is not a list this app reads, or, to write over, has fields it does not know, perhaps from a newer version. */
export class UnknownList extends Error {
  constructor() {
    super('The list of started folders is in a form this app does not read. Update the app.')
    this.name = 'UnknownList'
  }
}

/**
 * A label as a listed folder takes it: `<market>/<role>`, two parts, neither empty, with no space,
 * control character or slash. The standard takes any text; this keeps a mistyped one off the list.
 */
const LABEL = /^[^\s\p{C}/]+\/[^\s\p{C}/]+$/u

/** Why `f` is not a folder as the list holds it, or null: a well-formed label and 1 to 8 hosts, each an origin as the standard's normalizeOrigin leaves it, none twice. */
function wrongIn(f: Listed): string | null {
  if (typeof f.label !== 'string' || !LABEL.test(f.label)) return 'its label is <market>/<role>'
  if (!Array.isArray(f.hosts) || f.hosts.length < 1 || f.hosts.length > MAX_HOSTS) return `it has 1 to ${MAX_HOSTS} hosts`
  if (!f.hosts.every((h) => typeof h === 'string' && normalizeOrigin(h) === h)) return 'each host is an origin, as normalizeOrigin leaves it'
  if (new Set(f.hosts).size !== f.hosts.length) return 'no host is named twice'
  return null
}

const byLabel = (list: readonly Listed[]): Listed[] => [...list].sort((a, b) => (a.label < b.label ? -1 : 1))

/** One folder of a stored list, its hosts sorted; UnknownList where its label or hosts are not as the list holds them, or, with `exact`, where it has other fields. */
function folderIn(f: unknown, exact: boolean): Listed {
  if (typeof f !== 'object' || f === null || Array.isArray(f)) throw new UnknownList()
  const { label, hosts, ...more } = f as Record<string, unknown>
  const listed = { label, hosts } as Listed
  if (wrongIn(listed) || (exact && Object.keys(more).length)) throw new UnknownList()
  return { label: listed.label, hosts: [...listed.hosts].sort() }
}

/** The list a body holds, sorted by label: `folders`, other fields ignored; or, with `exact`, exactly `folders` and `pad`. */
function listIn(body: Body, exact: boolean): Listed[] {
  const { folders, pad, ...rest } = body
  if (!Array.isArray(folders) || (exact && (Object.keys(rest).length || typeof pad !== 'string'))) throw new UnknownList()
  const list = byLabel(folders.map((f) => folderIn(f, exact)))
  if (new Set(list.map((f) => f.label)).size !== list.length) throw new UnknownList()
  return list
}

const byteLength = (text: string) => new TextEncoder().encode(text).length

/** A list's body, sorted by label, each folder's hosts sorted, its canonical text padded with spaces to a multiple of LIST_BYTES. */
export function listBody(list: readonly Listed[]): Body {
  const folders = byLabel(list).map((f) => ({ label: f.label, hosts: [...f.hosts].sort() }))
  const size = byteLength(canonical({ folders, pad: '' }))
  return { folders, pad: ' '.repeat(Math.ceil(size / LIST_BYTES) * LIST_BYTES - size) }
}

/** `main`'s Profiles folder, only its profile entry and the list, from `hosts` and every host it names: NotAnswered when no host that holds it answered, NotStarted when every host answered and none holds it. */
async function readProfiles(main: MainKey, hosts: readonly string[], reach: Reach): Promise<Read> {
  if (!hosts.length) throw new NoHosts()
  const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [LIST_PATH])
  if (!read.profile || isDelete(read.profile)) throw read.failed.length ? new NotAnswered(read.failed) : new NotStarted()
  return read
}

/** The list `read` holds, and its entry, to date a new one after: [] when there is none, or it was deleted. */
async function listOf(main: MainKey, read: Read, exact: boolean): Promise<{ list: Listed[]; held: Entry | undefined }> {
  const held = read.current.get(LIST_PATH)
  if (!held || isDelete(held)) return { list: [], held }
  if (held.fields.locked === undefined) throw new UnknownList()
  let body: Body
  try {
    body = await openLocked(main, held)
  } catch {
    throw new UnknownList()
  }
  return { list: listIn(body, exact), held }
}

/**
 * The folders the person started, sorted by label, from the list in their Profiles folder, read from
 * `hosts` and every host it names, and the hosts that did not answer: one of them could hold a newer
 * list. [] when nothing is listed yet. NotAnswered when no host that holds the Profiles folder
 * answered; NotStarted when every host answered and none holds it; NoHosts when none is given.
 */
export async function readStarted(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<{ folders: Listed[]; unread: Failed[] }> {
  const main = await mainKey(seed, '')
  const read = await readProfiles(main, hosts, reach)
  return { folders: (await listOf(main, read, false)).list, unread: read.failed }
}

/**
 * Each of `folders` whose label the list lacks added to it, and the list written only if one was: a
 * listed label is no change, whatever hosts it is given with. Read once, and sent from that read,
 * one locked entry in one request to each host the Profiles folder names; read and sent again where
 * a host answers `older`, up to ROUNDS times. Every host it names must answer each read
 * (NotAnswered). Gives the list as written, and what the hosts made of the write, or null when
 * nothing was added: a host still answering `older` after ROUNDS holds another device's newer list,
 * and the next opening adds what it lacks. NotTaken when no host took it. Called first thing at each opening, with every folder the device knows, never
 * in the opening that started one of them (README.md).
 */
export async function writeStarted(seed: Uint8Array, folders: readonly Listed[], hosts: readonly string[], reach: Reach = {}): Promise<{ folders: Listed[]; sent: Sent | null }> {
  const given = folders.map((f) => {
    const why = wrongIn(f)
    if (why) throw new Error(`A folder is listed only when ${why}.`)
    return { label: f.label, hosts: [...f.hosts].sort() }
  })
  if (new Set(given.map((f) => f.label)).size !== given.length) throw new Error('Each label is given once.')
  if (!hosts.length) throw new NoHosts()
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, '')
    for (let round = 1; ; round++) {
      const read = await readProfiles(main, hosts, reach)
      const unread = read.failed.filter((f) => read.hosts.includes(f.host))
      if (unread.length) throw new NotAnswered(unread)
      const { list: was, held } = await listOf(main, read, true)
      const listed = new Set(was.map((f) => f.label))
      const added = given.filter((f) => !listed.has(f.label))
      if (!added.length) return { folders: was, sent: null }
      const body = listBody([...was, ...added])
      const list = body.folders as Listed[]
      const profile = read.profile!.fields.body
      const count = folderKeyOf(profile)
      if (!count) throw new Error('The Profiles folder has no folder key to lock with.')
      const time = Math.max(nowOf(reach), startOf(profile), (held?.fields.time ?? -1) + 1)
      const entry = await lockedEntry(await appWriter(main, read), LIST_PATH, body, time, { count, key: await folderKey(main.secret, count) })
      const sent = await send(read.hosts, [entry], reach)
      if (round < ROUNDS && sent.refused.some((r) => r.error === 'older')) continue
      if (!sent.took.length) throw new NotTaken(sent)
      return { folders: list, sent }
    }
  })
}
