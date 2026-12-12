// The proofs page, at /test/proofs: a test page with times, no screen. Each press of a button starts
// a worker (worker.ts) that makes and checks every proof Forest uses, with throwaway keys made there:
// on one thread, as the app does, or on every core, with snarkjs's own threads. Each run is a column
// of one table, beside the runs before it; each step's row shows it running and then its time.
// After each proof the page reads the memory, where the browser tells it, while the worker waits. It
// is all one block of plain text the person can copy: the browser's line, the cores, how the memory
// is read, and every run. A later run starts a new worker, as a returning person's visit does, and
// takes the setup files from the browser's cache where it kept them. Writes to no host; keeps nothing.

import { type Cores, type Said, type Told, time } from './said.ts'
import { SETUPS } from './setups.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

/** A run: how it proved, what each of its rows shows, its time in all and whether every proof checked. */
type Run = { cores: Cores; shows: string[]; total: string; checked: string }

const KINDS: Record<Cores, string> = { one: 'one thread', all: 'every core' }
const began = new Date().toISOString()
/** The rows' names: the page's own first, then the worker's, in the order it says them. */
const names = ['start the worker, load the code']
const runs: Run[] = []
/** What failed or was refused, by run. */
const notes: string[] = []

/**
 * The memory, where the browser tells it: measureUserAgentSpecificMemory, Chromium's alone, given
 * only to a page that is cross-origin isolated, which /test/proofs is (vercel.json). It counts the
 * page and every worker it started, snarkjs's own among them, but not their WebAssembly memory, and
 * answers at the browser's next garbage collection, which can take 10 to 20 s.
 */
const measure = (performance as Performance & { measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }> }).measureUserAgentSpecificMemory
let memory = !globalThis.crossOriginIsolated
  ? 'not told: this page is not cross-origin isolated, and a browser tells a page its memory only then'
  : !measure
    ? 'not told: this browser has no way to tell a page its memory; Chromium’s browsers alone have one'
    : 'JS memory after each proof, the page and all its workers, as the browser counts it: their JavaScript and its buffers, not their WebAssembly memory, where the proofs do most of their work, so the least they hold. Each reading waits for the browser, often 10 to 20 s; no time counts the wait.'

/** The memory now, or not told. */
async function readMemory(): Promise<string> {
  if (!globalThis.crossOriginIsolated || !measure) return 'not told'
  try {
    return `${Math.round((await measure.call(performance)).bytes / 1e6)} MB`
  } catch (err) {
    memory = `not told: ${(err as Error).name}: ${(err as Error).message}`
    return 'not told'
  }
}

/** The page's text: its lines, then the runs side by side, each column as wide as its widest cell. */
function show() {
  const head = [`Forest proofs on this device, ${began}`, `browser: ${navigator.userAgent}`, `cores: ${navigator.hardwareConcurrency ?? 'not told'}`, `memory: ${memory}`]
  const table = [
    ['', ...runs.map((_, i) => `run ${i + 1}`)],
    ['', ...runs.map((r) => KINDS[r.cores])],
    ...names.map((name, i) => [name, ...runs.map((r) => r.shows[i] ?? '')]),
    ["all five, from the worker's start", ...runs.map((r) => r.total)],
    ['every one checked', ...runs.map((r) => r.checked)],
  ]
  const widths = table[0]!.map((_, c) => Math.max(...table.map((row) => row[c]!.length)))
  const rows = table.map((row) => row.map((cell, c) => cell.padEnd(widths[c]!)).join('   ').trimEnd())
  $('out').textContent = [...head, ...(runs.length ? ['', ...rows] : []), ...(notes.length ? ['', ...notes] : [])].join('\n')
}

/** One run, in a new worker: its column filled as it goes, until it ends. */
function runOnce(cores: Cores): Promise<void> {
  const run: Run = { cores, shows: ['…'], total: '…', checked: '…' }
  runs.push(run)
  const n = runs.length
  show()
  const started = performance.now()
  /** The time spent reading the memory, which no time counts. */
  let waited = 0
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const tell = (told: Told) => worker.postMessage(told)
  return new Promise<void>((ended) => {
    const end = (total: string, checked: string, note?: string) => {
      Object.assign(run, { total, checked })
      if (note) notes.push(`run ${n}: ${note}`)
      show()
      worker.terminate()
      ended()
    }
    worker.addEventListener('error', (e) => end('ERROR', 'no', `ERROR the worker stopped: ${e.message || 'no reason given'}`))
    worker.addEventListener('message', async ({ data }: MessageEvent<Said>) => {
      if ('ready' in data) {
        run.shows[0] = time(performance.now() - started)
        tell({ setups: SETUPS, cores })
      } else if ('at' in data) {
        names[1 + data.at] = data.name
        run.shows[1 + data.at] = data.shows
      } else if ('measure' in data) {
        const reading = performance.now()
        run.shows[1 + data.measure] = await readMemory()
        waited += performance.now() - reading
        tell({ measured: true })
      } else if ('refused' in data) notes.push(`run ${n}: REFUSED by the page's security policy: ${data.refused}`)
      else if ('failed' in data) return end('ERROR', 'no', `ERROR ${data.failed}`)
      else return end(time(performance.now() - started - waited), data.done.checked ? 'yes' : 'NO')
      show()
    })
  })
}

const buttons = [$<HTMLButtonElement>('one'), $<HTMLButtonElement>('all')]
for (const button of buttons) {
  button.addEventListener('click', async () => {
    for (const b of buttons) b.disabled = true
    await runOnce(button.id as Cores)
    for (const b of buttons) b.disabled = false
  })
}

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('out').textContent ?? '')
    $('copy').textContent = 'Copied'
  } catch {
    $('copy').textContent = 'Not copied: select the text above'
  }
})

show()
