// The list of started folders: one locked entry in the person's Profiles folder, at `folders`, that
// holds each folder the person started, its label and its hosts. A new device has only the seed: it
// finds the Profiles folder from it, and from this list which other folders exist and where.
//
// The list is padded, so its size does not say how many folders there are: its body's canonical
// text is filled with spaces, in `pad`, to LIST_BYTES, or to the next multiple of it once the list
// outgrows that. A locked entry shows its size, never what it holds.
//
// Reading and writing give an answer only when every host the Profiles folder names answered, as
// read.ts counts answers: one that did not could hold a newer list. Writing reads the list, adds or
// changes what it is given, and writes only if something changed: one entry, in one request. When
// to write it is the caller's rule (README.md, Writing rules): at a later opening, never in the one
// that started the folder. Nothing scans labels: a folder missing from the list is found when the
// app tries to start it, as startFolder reads first and says AlreadyStarted.

import { type Body, MAX_HOSTS, canonical, folderIdOf, isDelete } from '@foundationforest/hosts'
import { type MainKey, mainKey } from '@foundationforest/keys'

import { openLocked, writeEntries } from './folders.ts'
import { readFolderAt } from './read.ts'
import { type Reach, type Sent, oneAtATime } from './send.ts'
import { CannotReach } from './unlock.ts'

/** Where the list lives in the Profiles folder. */
export const LIST_PATH = 'folders'
/** The size its body's canonical text is padded to, or to a multiple of. */
export const LIST_BYTES = 16_384

/** One folder the person started: its label and its hosts. */
export type Listed = { label: string; hosts: string[] }

/** Every host asked answered, and none holds the person's Profiles folder: `asked`, so the person can name another. */
export class ProfilesNotFound extends Error {
  readonly asked: string[]
  constructor(asked: string[]) {
    super(`No host asked holds the Profiles folder: ${asked.join(', ')}.`)
    this.name = 'ProfilesNotFound'
    this.asked = asked
  }
}

/** The entry at `folders` is not a list this app reads, perhaps one a newer version wrote: it is neither used nor written over. */
export class UnknownList extends Error {
  constructor() {
    super('The list of started folders is in a form this app does not read. Update the app.')
    this.name = 'UnknownList'
  }
}

const isText = (v: unknown): v is string => typeof v === 'string'

/** Throws unless `f` is one folder as the list holds it: a label, not the Profiles folder's empty one, and 1 to 8 hosts. */
function check(f: Listed): void {
  if (!isText(f.label) || f.label === '') throw new Error('A listed folder has a label: the Profiles folder is not listed.')
  if (!Array.isArray(f.hosts) || f.hosts.length < 1 || f.hosts.length > MAX_HOSTS || !f.hosts.every(isText)) throw new Error(`A listed folder has 1 to ${MAX_HOSTS} hosts.`)
}

/** One folder as a list holds it, exactly its label and hosts, or UnknownList. */
function folderIn(f: unknown): Listed {
  if (typeof f !== 'object' || f === null || Array.isArray(f)) throw new UnknownList()
  const { label, hosts, ...more } = f as Record<string, unknown>
  const listed = { label, hosts } as Listed
  try {
    if (Object.keys(more).length) throw new UnknownList()
    check(listed)
  } catch {
    throw new UnknownList()
  }
  return { label: listed.label, hosts: [...listed.hosts] }
}

/** The list a body holds, sorted by label, or UnknownList: exactly `folders` and `pad`. */
function listIn(body: Body): Listed[] {
  const { folders, pad, ...rest } = body
  if (Object.keys(rest).length || !isText(pad) || !Array.isArray(folders)) throw new UnknownList()
  return sorted(folders.map(folderIn))
}

const sorted = (list: readonly Listed[]): Listed[] => [...list].sort((a, b) => (a.label < b.label ? -1 : 1))

const byteLength = (text: string) => new TextEncoder().encode(text).length

/** A list's body, sorted by label, its canonical text padded with spaces to a multiple of LIST_BYTES. */
export function listBody(list: readonly Listed[]): Body {
  const folders = sorted(list).map((f) => ({ label: f.label, hosts: [...f.hosts] }))
  const size = byteLength(canonical({ folders, pad: '' }))
  return { folders, pad: ' '.repeat(Math.ceil(size / LIST_BYTES) * LIST_BYTES - size) }
}

/** The list in `main`'s Profiles folder, read from `hosts` and every host it names: [] when there is none yet. */
async function readList(main: MainKey, hosts: readonly string[], reach: Reach): Promise<Listed[]> {
  const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [LIST_PATH])
  if (!read.profile || isDelete(read.profile)) throw read.failed.length ? new CannotReach(read.failed) : new ProfilesNotFound(read.asked)
  const unread = read.failed.filter((f) => read.hosts.includes(f.host))
  if (unread.length) throw new CannotReach(unread)
  const held = read.current.get(LIST_PATH)
  if (!held || isDelete(held)) return []
  if (held.fields.locked === undefined) throw new UnknownList()
  let body: Body
  try {
    body = await openLocked(main, held)
  } catch {
    throw new UnknownList()
  }
  return listIn(body)
}

/**
 * The folders the person started, sorted by label, from the list in their Profiles folder, read from
 * `hosts` and every host it names: [] when nothing is listed yet. ProfilesNotFound when every host
 * asked answered and none holds the Profiles folder; CannotReach when a host it needed did not.
 */
export async function readStarted(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<Listed[]> {
  return readList(await mainKey(seed, ''), hosts, reach)
}

/**
 * `folders` added to the list, or their hosts changed where their label is listed, and the list
 * written only if that changed it: one locked entry, in one request to the Profiles folder. Gives
 * the list as it now stands, and what the hosts made of the write, or null when nothing changed.
 * Called at a later opening than the one that started a folder, never in it (README.md).
 */
export async function writeStarted(seed: Uint8Array, folders: readonly Listed[], hosts: readonly string[], reach: Reach = {}): Promise<{ folders: Listed[]; sent: Sent | null }> {
  for (const f of folders) check(f)
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, '')
    const was = await readList(main, hosts, reach)
    const next = new Map(was.map((f) => [f.label, f]))
    for (const f of folders) next.set(f.label, { label: f.label, hosts: [...f.hosts] })
    const body = listBody([...next.values()])
    const list = body.folders as Listed[]
    if (canonical(list) === canonical(was)) return { folders: list, sent: null }
    const { sent } = await writeEntries(main, [{ path: LIST_PATH, body, locked: true }], hosts, reach)
    return { folders: list, sent }
  })
}
