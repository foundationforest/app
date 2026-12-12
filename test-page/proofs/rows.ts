// The rows of a run in the worker, said to the page one at a time: a row as it is, or a step, said
// as it starts and said again, with its time, when it ends.

import { type Said, time } from './said.ts'

/** What a step's row shows once done: its cell, or its cell and a new name for it. */
type Done<T> = (value: T, ms: number) => string | { name: string; shows: string }

/** The rows of one run, said through `say`, in order. */
export function rowsOf(say: (said: Said) => void) {
  let rows = 0
  return {
    /** A row that does not change: a heading, or a cell known at once. */
    row(name: string, shows = '') {
      say({ at: rows++, name, shows })
    },
    /** A step: said as it starts, said again when it ends, with its time unless `done` says else. */
    async step<T>(name: string, doing: () => Promise<T> | T, done: Done<T> = (_, ms) => time(ms)): Promise<T> {
      const at = rows++
      say({ at, name, shows: '…' })
      const start = performance.now()
      const value = await doing()
      const ended = done(value, performance.now() - start)
      say(typeof ended === 'string' ? { at, name, shows: ended } : { at, ...ended })
      return value
    },
  }
}
