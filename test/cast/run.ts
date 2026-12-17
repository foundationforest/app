// The cast's player: one step at a time, as workers side by side (play.ts), each on its share of
// the people. What each worker prints goes to .cast/log.txt; here, a line now and then, every
// failure, and at the end how the index stands. See test/cast/README.md.
//
//   node test/cast/run.ts people  [size] [--workers n]     # face checks, profiles, listings
//   node test/cast/run.ts reviews [size] [--workers n]     # the reviews, handshakes signed by hand
//   node test/cast/run.ts refresh [size] [--mix] [--workers n]  # the listings written again with the recipe's words
//   node test/cast/run.ts prove <first|back|rest> [size] [--workers n]
//   node test/cast/run.ts close <id,id,…> [--workers n]
//   node test/cast/run.ts unlist <market…> [--workers n]   # the cast's listings there removed
//   node test/cast/run.ts status
//   node test/cast/run.ts greet [size]                     # the greeter, until stopped (greet.ts)
//
// `prove` makes the proofs a review needs to count, for one group: `first` the people that review
// (locals, clients, students), `back` the offers that review a local back, `rest` everyone else. In
// two passes with a wait between (prove.ts says why): People for the whole group, then, once the
// index has signed a trust list after the last of them, each market profile. Whoever still waits
// on the index is tried again after its next signing, three times at most.
//
// `refresh --mix` writes every listing again, in the order mix.ts gives, so the index's Newest mixes
// the markets and the cities: all but the last TAIL people side by side, then those one at a time,
// as workers side by side drift apart and the last written are the ones Newest shows.

import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { CITIES, cityKey } from './cities.ts'
import { startGreeter } from './greet.ts'
import { sponsorOf } from './greet-credits.ts'
import { FACE_KEY, INDEX, SPONSOR, STATE, castSecret, startLive } from './live.ts'
import { lookUpPlaces, placeOf } from './places.ts'
import { mixed } from './mix.ts'
import { EVERY, MARKETS, castOf, provingOrder } from './recipe.ts'

const args = process.argv.slice(2)
const flag = args.indexOf('--workers')
const given = flag >= 0 ? Number(args.splice(flag, 2)[1]) : null
const mixing = args.includes('--mix')
if (mixing) args.splice(args.indexOf('--mix'), 1)
const [step = '', ...rest] = args
// Proofs share the cores: on 4, three workers made more People proofs an hour than six did.
const workers = given ?? (step === 'prove' ? 3 : 6)
const today = new Date()
const LOG = new URL('log.txt', STATE)
const started = Date.now()
const minutes = () => `${((Date.now() - started) / 60_000).toFixed(1)} min`

function sizeOf(text: string | undefined): number {
  const size = Number(text ?? CITIES.length)
  if (!Number.isInteger(size) || size < 1 || size > CITIES.length) throw new Error(`The size is a number of cities, 1 to ${CITIES.length}.`)
  return size
}

/** How many people `refresh --mix` writes last, one at a time: ten rounds of its groups, more than Newest's first pages. */
const TAIL = 150

/** One step played by `side` workers side by side over `ids` (or everyone in the cast of `size`): each worker's lines. */
async function play(name: string, size: number, ids: string[] | null, side = workers): Promise<string[]> {
  const n = Math.max(1, Math.min(side, ids?.length ?? side))
  const lines: string[] = []
  const total = ids?.length ?? null
  let [ok, failed] = [0, 0]
  const tick = setInterval(() => console.log(`  ${name}: ${ok} done${total === null ? '' : ` of ${total}`}, ${failed} failed, ${minutes()}`), 60_000)
  const one = (k: number) =>
    new Promise<void>((resolve, reject) => {
      const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', new URL('play.ts', import.meta.url).pathname, name, String(size), String(k), String(n), ...(ids ? [ids.join(',')] : [])], {
        env: { ...process.env, CAST_TODAY: today.toISOString() },
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      let left = ''
      const take = (chunk: Buffer) => {
        const text = left + chunk.toString()
        const parts = text.split('\n')
        left = parts.pop()!
        for (const line of parts) {
          appendFileSync(LOG, `${new Date().toISOString()} ${name} w${k} ${line}\n`)
          lines.push(line)
          if (line.startsWith('ok ')) ok++
          if (line.startsWith('fail ')) {
            failed++
            console.log(`  ${line}`)
          }
        }
      }
      child.stdout.on('data', take)
      child.stderr.on('data', (chunk: Buffer) => appendFileSync(LOG, `${new Date().toISOString()} ${name} w${k} stderr ${chunk.toString().trimEnd()}\n`))
      child.on('error', reject)
      child.on('close', (code) => {
        if (left) take(Buffer.from('\n'))
        if (code !== 0) {
          failed++
          console.log(`  worker ${k} of ${name} ended with ${code}: see .cast/log.txt`)
        }
        resolve()
      })
    })
  await Promise.all(Array.from({ length: n }, (_, k) => one(k)))
  clearInterval(tick)
  console.log(`${name}: ${ok} done, ${failed} failed, ${minutes()}`)
  return lines
}

const idsOf = (lines: string[], word: string) => lines.filter((l) => l.startsWith(`${word} `)).map((l) => l.split(' ')[1]!)

type About = { counted: number; listings: number; signings: { trust: { time: number; lines: number } | null } }
const about = async (): Promise<About> => (await fetch(`${INDEX}/`)).json() as Promise<About>

/** Waits until the index has signed a trust list after `time`: its signing time, or null after `limit`. */
async function signedAfter(time: number, limit = 15 * 60_000): Promise<number | null> {
  const until = Date.now() + limit
  while (Date.now() < until) {
    const trust = (await about()).signings.trust
    if (trust && trust.time > time) return trust.time
    await new Promise((resolve) => setTimeout(resolve, 15_000))
  }
  return null
}

/** How many offers in each market show a rating, and how many there are: every page of each. */
async function ratings(): Promise<{ [market: string]: { offers: number; rated: number } }> {
  const out: { [market: string]: { offers: number; rated: number } } = {}
  for (const market of MARKETS) {
    const counts = { offers: 0, rated: 0 }
    let after: string | null = ''
    while (after !== null) {
      const res = await fetch(`${INDEX}/v1/listings?market=${market}&side=offers${after ? `&after=${after}` : ''}`)
      const page = (await res.json()) as { listings: { by: { rating: unknown } }[]; cursor: string | null }
      counts.offers += page.listings.length
      counts.rated += page.listings.filter((l) => l.by.rating).length
      after = page.cursor
    }
    out[market] = counts
  }
  return out
}

async function status(): Promise<void> {
  const [a, r] = await Promise.all([about(), ratings()])
  const rated = Object.values(r).reduce((s, m) => s + m.rated, 0)
  const offers = Object.values(r).reduce((s, m) => s + m.offers, 0)
  console.log(`status: counted ${a.counted}, listings ${a.listings}, offers ${offers}, rated ${rated}, trust list ${a.signings.trust?.lines ?? 0} lines, ${new Date().toISOString()}`)
}

async function prove(group: string, size: number): Promise<void> {
  const cast = castOf(size, placeOf, today)
  const order = provingOrder(cast)
  const ids = order[group as keyof typeof order]
  if (!ids) throw new Error('prove takes first, back or rest.')
  console.log(`prove ${group}: ${ids.length} people`)
  const before = (await about()).signings.trust?.time ?? 0
  const people = await play('prove-people', size, ids)
  const times = people.filter((l) => l.startsWith('people ')).map((l) => Number(l.split(' ')[2]))
  if (times.length) {
    console.log(`  waiting for a trust list signed after ${times.length} People proofs`)
    if ((await signedAfter(Math.max(...times))) === null) console.log('  no new trust list after 15 minutes: proving markets anyway')
  }
  let waiting = ids
  let since = Math.max(before, ...times)
  for (let round = 0; round < 4 && waiting.length; round++) {
    if (round) {
      console.log(`  ${waiting.length} still waiting: next trust list`)
      if ((await signedAfter(since)) === null) break
    }
    since = (await about()).signings.trust?.time ?? since
    const lines = await play('prove-markets', size, waiting)
    waiting = [...idsOf(lines, 'waiting'), ...idsOf(lines, 'fail')]
  }
  if (waiting.length) console.log(`  still waiting: ${waiting.join(' ')}`)
}

/** Seconds between the greeter's rounds, and the longest a round may take before the process stops, for its service to start it again. */
const ROUND = 15_000
const HUNG = 20 * 60_000

/** The greeter, round after round, until stopped: GREET=off sends nothing. */
async function greet(size: number): Promise<void> {
  const send = process.env.GREET !== 'off'
  const log = (line: string) => console.log(`${new Date().toISOString()} ${line}`)
  const secret = castSecret()
  const sponsor = await sponsorOf(secret)
  if (sponsor.publicKey !== SPONSOR) throw new Error('CAST_SECRET gives another sponsor key than the one the host takes the cast’s gifts from.')
  await lookUpPlaces(INDEX, CITIES.slice(0, size))
  const cities = new Map(CITIES.map((c) => [cityKey(c), c]))
  const live = await startLive({ verifier: false })
  const people = castOf(size, placeOf, today).people
  const greeter = await startGreeter({
    host: live.host,
    index: live.index,
    testKey: FACE_KEY,
    sponsor,
    people,
    placeOf: (key) => placeOf(cities.get(key)!),
    seedOf: live.seedOf,
    keeperOf: live.keeperOf,
    file: fileURLToPath(new URL('greeter.json', STATE)),
    send,
    log,
  })
  log(`greeter on: ${send ? 'sending' : 'GREET=off, sending nothing'}; ${people.length} test people; ${Object.keys(greeter.memory.greeted).length} greeted before`)
  for (;;) {
    // A request that never ends would stop every greeting: the process stops instead, and its
    // service starts it again, to go on from its memory.
    const hung = setTimeout(() => {
      log(`a round took over ${HUNG / 60_000} minutes: stopping, to be started again`)
      process.exit(1)
    }, HUNG)
    try {
      await greeter.round()
    } catch (err) {
      log(`fail round: ${(err as Error).message}`)
    }
    clearTimeout(hung)
    await new Promise((resolve) => setTimeout(resolve, ROUND))
  }
}

// With CAST_STATE, a volume is mounted there: without it, the greeter's memory would be lost at the
// next start, and everyone greeted again.
if (process.env.CAST_STATE && !existsSync(STATE)) throw new Error(`CAST_STATE names ${process.env.CAST_STATE}, which does not exist: mount the volume there.`)
mkdirSync(STATE, { recursive: true })
switch (step) {
  case 'people': {
    const size = sizeOf(rest[0])
    await lookUpPlaces(INDEX, CITIES.slice(0, size))
    await play('people', size, null)
    break
  }
  case 'reviews': {
    const size = sizeOf(rest[0])
    await lookUpPlaces(INDEX, CITIES.slice(0, size))
    await play('reviews', size, null)
    break
  }
  case 'refresh': {
    const size = sizeOf(rest[0])
    await lookUpPlaces(INDEX, CITIES.slice(0, size))
    let lines: string[]
    if (mixing) {
      // Read by each worker (play.ts).
      process.env.CAST_MIX = '1'
      const ids = mixed(castOf(size, placeOf, today).people).map((p) => p.id)
      console.log(`refresh --mix: ${ids.length} people, the last ${Math.min(TAIL, ids.length)} one at a time`)
      lines = [...(await play('refresh', size, ids.slice(0, -TAIL))), ...(await play('refresh', size, ids.slice(-TAIL), 1))]
    } else lines = await play('refresh', size, null)
    const sum = (word: string) => lines.filter((l) => l.startsWith('ok ')).reduce((total, l) => total + Number(new RegExp(`${word} (\\d+)`).exec(l)?.[1] ?? 0), 0)
    console.log(`refresh: ${sum('refreshed')} listings written again, ${sum('same')} already as the recipe has them, ${sum('missing')} missing`)
    break
  }
  case 'prove': {
    const size = sizeOf(rest[1])
    await lookUpPlaces(INDEX, CITIES.slice(0, size))
    await prove(rest[0] ?? '', size)
    break
  }
  case 'close': {
    const ids = (rest[0] ?? '').split(',').filter(Boolean)
    if (!ids.length) throw new Error('close takes the ids to close, comma-separated.')
    await play('close', 1, ids)
    break
  }
  case 'unlist': {
    const markets = rest
    const unknown = markets.filter((m) => !EVERY.includes(m))
    if (!markets.length || unknown.length) throw new Error(`unlist takes markets the shapes hold: ${unknown.join(', ') || 'none given'} is not one (${EVERY.join(', ')}).`)
    const size = CITIES.length
    await lookUpPlaces(INDEX, CITIES)
    // The cast of those markets alone, the dropped ones too: everyone in it with a listing there.
    const ids = castOf(size, placeOf, today, markets).people.filter((p) => p.listings.length).map((p) => p.id)
    console.log(`unlist ${markets.join(' ')}: ${ids.length} people`)
    // Read by each worker (play.ts).
    process.env.CAST_UNLIST = markets.join(',')
    const lines = await play('unlist', size, ids)
    const removed = lines.filter((l) => l.startsWith('ok ')).reduce((sum, l) => sum + Number(/removed (\d+)/.exec(l)?.[1] ?? 0), 0)
    console.log(`unlist: ${removed} listings removed`)
    break
  }
  case 'status':
    break
  case 'greet':
    await greet(sizeOf(rest[0]))
    break
  default:
    console.error('usage: ./cast.sh <people|reviews|refresh [--mix]|prove first|back|rest|close ids|unlist markets|status|greet> [size] [--workers n]')
    process.exit(2)
}
await status()
