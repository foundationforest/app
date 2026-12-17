// The greeter's memory: one small JSON file, on the service's volume (test/cast/README.md, The
// greeter). It is the only thing that keeps the greeter from greeting someone twice, so it is never
// started over: a file that cannot be read stops the greeter, and each step is written down before it
// is sent, so a restart goes on from what it says. Written whole each time, to a file beside it that
// then takes its name, so a stop mid-write leaves the one before. It holds conversation keys, so only
// its owner reads it.

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import type { Cursor } from '../../inside/index.ts'

/** Where a reaction stands: written down before it is sent ('sending'), then done, or given up. */
export type Step = 'sending' | 'done' | 'failed'

/** A profile greeted: who, by whom, in which conversation, and how far each reaction went. */
export type Greeted = {
  /** The profile's folder and label, as the index's link gave them, and when the greeter first saw it count. */
  folder: string
  label: string
  seen: number
  /** The test person who greets, and their profile in that market. */
  sender: string
  senderLabel: string
  /** When the profile was started, by its entry's time at the index: the log says how long the greeting took from then. */
  started?: number
  /** The conversation: its host and key (base64url), and the sender's knock id for it once started. */
  host: string
  key: string
  knock: string | null
  /** The first message's body, the greeter's own words, the listing it is about, and the test person's handshake, signed once. */
  body: { text: string; listing?: { folder: string; id: string }; handshake: string }
  start: Step
  /** On the person's first reply: the test person's short answer. */
  answer?: Step
  /** Once the person's handshake holds: the test person's review of them. */
  review?: Step
  /** Failures in a row of the step under way, and the last one's words. */
  fails?: number
  why?: string
}

export type Memory = {
  v: 1
  /** The index's links read so far: GET /v1/links?after=<this>. */
  links: number
  /** Profiles seen counting, not yet greeted, by profile id: their folder, label, when first seen, and failures in a row to look at them. */
  seen: { [profileId: string]: { folder: string; label: string; at: number; fails?: number } }
  /** Profiles greeted, by profile id. */
  greeted: { [profileId: string]: Greeted }
  /** Profiles looked at and not greeted, by profile id, and why: never looked at again. */
  skipped: { [profileId: string]: string }
  /** Each sender's place in its knocks' news, by `<id> <label>`. */
  news: { [sender: string]: Cursor }
}

const fresh = (): Memory => ({ v: 1, links: 0, seen: {}, greeted: {}, skipped: {}, news: {} })

/** The memory in `file`, or a fresh one where there is no file. A file that cannot be read throws: greeting from nothing would greet everyone again. */
export function loadMemory(file: string): Memory {
  if (!existsSync(file)) return fresh()
  let memory: Memory
  try {
    memory = JSON.parse(readFileSync(file, 'utf8')) as Memory
  } catch {
    throw new Error(`The greeter's memory ${file} cannot be read: it greets nobody until the file is mended or moved away, as starting over would greet everyone again.`)
  }
  if (memory?.v !== 1 || typeof memory.links !== 'number' || typeof memory.greeted !== 'object') throw new Error(`The greeter's memory ${file} is not one it wrote.`)
  return { ...fresh(), ...memory }
}

/** The memory written to `file`: to a file beside it first, which then takes its name. */
export function saveMemory(file: string, memory: Memory): void {
  const next = `${file}.next`
  writeFileSync(next, JSON.stringify(memory), { mode: 0o600 })
  renameSync(next, file)
}
