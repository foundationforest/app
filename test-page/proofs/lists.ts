// The proofs page's lists run, in its worker: a throwaway index writes a reports list and a trust
// list of `lines` lines each, for people made up (listBytes), and the app takes each in whole
// (readList), as it takes an index's lists, the writing and the taking in timed apart. The standards
// give about 4 s for 10,000 reports lines on a server, and ten times that for 100,000
// (indexes/README.md); this gives a device's. readList is one call, so while it runs the page counts
// the seconds: that is the progress there is.

import { indexKey, listBytes, readList } from '@foundationforest/indexes'
import { base58 } from '@scure/base'

import { randomLines } from './lines.ts'
import { rowsOf } from './rows.ts'
import { type Said, count, time } from './said.ts'

/** Write and take in a reports list and a trust list of `lines` lines each, and say each step; true when each was taken in and a line of it found. */
export async function lists(lines: number, say: (said: Said) => void): Promise<boolean> {
  const { row, step } = rowsOf(say)
  const index = indexKey(crypto.getRandomValues(new Uint8Array(32)))
  const found: boolean[] = []
  for (const [kind, width] of [['reports', 1], ['trust', 3]] as const) {
    row(`${kind} list, ${count(lines)} lines`)
    const made = randomLines(lines, width)
    const input = { lines: made, time: Date.now(), days: 30 }
    const bytes = await step(
      '  the index writes it',
      () => listBytes(index, kind === 'reports' ? { kind, ...input, labels: ['test/1'] } : { kind, ...input }),
      (b, ms) => `${time(ms)}, ${(b.length / 1e6).toFixed(2)} MB`,
    )
    // The check, a line looked up, runs once the time is taken.
    await step(
      '  the app takes it in',
      () => readList(bytes, index.key),
      (list, ms) => {
        const line = made[Math.floor(made.length / 2)]!
        const { leaf, listed } = list.lookup(base58.decode(line.profileId).reduce((n, b) => (n << 8n) | BigInt(b), 0n))
        found.push(listed && leaf.numbers.join() === line.numbers.join())
        return `${time(ms)}, ${found.at(-1) ? 'checked' : 'NOT CHECKED'}`
      },
    )
  }
  return found.length === 2 && found.every(Boolean)
}
