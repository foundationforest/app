// One worker of a step of the cast (run.ts starts them side by side): the people at positions k, k+n,
// k+2n… of the step's list, one after another. Each line it prints says what happened to one person,
// for run.ts to read: `ok`, `fail` with why, `people` with the time People was proved, `waiting`
// where a market profile still waits on the index. A person that fails is tried once more at the end
// of the worker's share.
//
//   node test/cast/play.ts <step> <size> <k> <n> [ids, comma-separated]
//
// Steps: people, reviews, refresh (every listing written again where CAST_MIX is 1), prove-people,
// prove-markets, close, unlist (the markets in CAST_UNLIST, comma-separated). The ids, where given,
// are the step's list, in its order; else it is everyone in the cast of `size` cities (people,
// reviews, refresh).

import { closePerson } from './close.ts'
import { type Live, startLive } from './live.ts'
import { bringIn } from './person.ts'
import { placeOf } from './places.ts'
import { provePeople, proveMarkets } from './prove.ts'
import { MARKETS, castOf } from './recipe.ts'
import { refresh } from './refresh.ts'
import { writeReviews } from './reviews.ts'
import { unlist } from './unlist.ts'

const [step = '', sizeText = '', kText = '', nText = '', given] = process.argv.slice(2)
const size = Number(sizeText)
const [k, n] = [Number(kText), Number(nText)]
const today = new Date(process.env.CAST_TODAY ?? Date.now())
// The cast itself only where the step needs it: closing and proving take ids alone. Unlisting takes
// the cast of the markets named, which may be ones it no longer plays.
const unlisting = (process.env.CAST_UNLIST ?? '').split(',').filter(Boolean)
const cast = !given || step === 'people' || step === 'reviews' || step === 'refresh' || step === 'unlist' ? castOf(size, (city) => placeOf(city), today, step === 'unlist' ? unlisting : MARKETS) : null
const byId = new Map(cast?.people.map((p) => [p.id, p]))
const ids = (given ? given.split(',') : cast!.people.map((p) => p.id)).filter((_, i) => i % n === k)

/** How long one person may take before the worker moves on: a hung request must not stop the step. */
const LIMIT = 15 * 60_000

type Did = string
const work: { [step: string]: (live: Live, id: string) => Promise<Did> } = {
  async people(live, id) {
    const b = await bringIn(live, byId.get(id)!)
    return `${b.checked ? 'checked ' : ''}started ${b.started.length} listed ${b.listed}`
  },
  reviews: async (live, id) => `wrote ${await writeReviews(live, cast!, id)}`,
  async refresh(live, id) {
    const done = await refresh(live, byId.get(id)!, process.env.CAST_MIX === '1')
    return `refreshed ${done.written} same ${done.same} missing ${done.missing}`
  },
  async 'prove-people'(live, id) {
    const proved = await provePeople(live, id)
    if (proved) console.log(`people ${id} ${Date.now()}`)
    return proved ? 'People proved' : 'nothing due'
  },
  async 'prove-markets'(live, id) {
    const { made, waiting } = await proveMarkets(live, id)
    if (waiting) console.log(`waiting ${id}`)
    return `trust proofs ${made}${waiting ? ', still waiting' : ''}`
  },
  close: async (live, id) => `closed ${(await closePerson(live, id)).join(', ') || 'nothing'}`,
  unlist: async (live, id) => `removed ${await unlist(live, byId.get(id)!, unlisting)}`,
}

const run = work[step]
if (!run || !Number.isInteger(k) || !Number.isInteger(n) || k < 0 || k >= n) {
  console.error('usage: node test/cast/play.ts <people|reviews|refresh|prove-people|prove-markets|close|unlist> <size> <k> <n> [ids]')
  process.exit(2)
}

const live = await startLive({ verifier: step === 'people' })
const timeout = (id: string) => new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`no end after ${LIMIT / 60_000} minutes`)), LIMIT).unref())
const failed: string[] = []
async function one(id: string, last: boolean): Promise<void> {
  const started = Date.now()
  try {
    const did = await Promise.race([run!(live, id), timeout(id)])
    console.log(`ok ${id} ${((Date.now() - started) / 1000).toFixed(1)}s ${did}`)
  } catch (err) {
    const why = (err instanceof Error ? `${err.name}: ${err.message}` : String(err)).replaceAll('\n', ' ').slice(0, 400)
    if (last) console.log(`fail ${id} ${why}`)
    else {
      console.log(`retry ${id} ${why}`)
      failed.push(id)
    }
  }
}
for (const id of ids) await one(id, false)
for (const id of failed) await one(id, true)
await live.stop()
process.exit(0)
