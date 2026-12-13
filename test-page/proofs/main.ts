// The proofs page, at /test/proofs: a test page with times, no screen. Each press of a button starts
// a worker (worker.ts) that makes and checks every proof Forest uses, with throwaway keys made there,
// on one thread, two, or up to four, never more than the device's cores; or that writes two lists of
// 10,000 lines and takes them in, as the app takes an index's. Each run is a column of its table,
// beside the runs before it; each step's row counts the seconds while it runs, then shows its time.
// It is all one block of plain text the person can copy: the browser's line, the cores, and every
// run. A later run starts a new worker, as a returning person's visit does, and takes the setup
// files from the browser's cache where it kept them. Writes to no host; keeps nothing.

import { type Said, type Told, count, time } from './said.ts'
import { SETUPS } from '../setups.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

/** A run: its number, what its column is headed, what each row shows, since when a running row runs, and its last rows. */
type Run = { n: number; head: string; shows: string[]; since: number[]; ends: string[] }
/** A table: its rows' names, the page's own first, then the worker's, in the order it says them; its runs; its last rows' names. */
type Table = { names: string[]; runs: Run[]; ends: string[] }

const START = 'start the worker, load the code'
const proofs: Table = { names: [START], runs: [], ends: ["all five, from the worker's start", 'every one checked'] }
const lists: Table = { names: [START], runs: [], ends: ["both, from the worker's start", 'every one checked'] }
/** The lines in each list the lists run writes and takes in. */
const LINES = 10_000
const cores = navigator.hardwareConcurrency || 1
const began = new Date().toISOString()
let runs = 0
/** What failed or was refused, by run. */
const notes: string[] = []

/** A table's lines: each column as wide as its widest cell; a running row shows the seconds so far. */
function lines({ names, runs, ends }: Table): string[] {
  if (!runs.length) return []
  const now = performance.now()
  const cell = (run: Run, i: number) => (run.shows[i] === '…' ? `${Math.floor((now - run.since[i]!) / 1000)} s…` : (run.shows[i] ?? ''))
  const table = [
    ['', ...runs.map((r) => `run ${r.n}`)],
    ['', ...runs.map((r) => r.head)],
    ...names.map((name, i) => [name, ...runs.map((r) => cell(r, i))]),
    ...ends.map((name, j) => [name, ...runs.map((r) => r.ends[j] ?? '…')]),
  ]
  const widths = table[0]!.map((_, c) => Math.max(...table.map((row) => row[c]!.length)))
  return ['', ...table.map((row) => row.map((cell, c) => cell.padEnd(widths[c]!)).join('   ').trimEnd())]
}

/** The page's text: its lines, the proofs' table, the lists' table, and what failed. */
function show() {
  const head = [`Forest proofs on this device, ${began}`, `browser: ${navigator.userAgent}`, `cores: ${navigator.hardwareConcurrency ?? 'not told'}`]
  $('out').textContent = [...head, ...lines(proofs), ...lines(lists), ...(notes.length ? ['', ...notes] : [])].join('\n')
}

/** One run, in a new worker, told `told`: its column of `table` filled as it goes, until it ends. */
function runOnce(table: Table, head: string, told: Told): Promise<void> {
  const started = performance.now()
  const run: Run = { n: ++runs, head, shows: ['…'], since: [started], ends: [] }
  table.runs.push(run)
  const ticking = setInterval(show, 1000)
  show()
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  return new Promise<void>((ended) => {
    const end = (total: string, checked: string, note?: string) => {
      clearInterval(ticking)
      run.shows = run.shows.map((shows) => (shows === '…' ? '' : shows))
      run.ends = [total, checked]
      if (note) notes.push(`run ${run.n}: ${note}`)
      show()
      worker.terminate()
      ended()
    }
    worker.addEventListener('error', (e) => end('ERROR', 'no', `ERROR the worker stopped: ${e.message || 'no reason given'}`))
    worker.addEventListener('message', ({ data }: MessageEvent<Said>) => {
      if ('ready' in data) {
        run.shows[0] = time(performance.now() - started)
        worker.postMessage(told)
      } else if ('at' in data) {
        const i = 1 + data.at
        // A row keeps the name its step ended with, the setup files' size in it, while a later run's step runs.
        if (data.shows !== '…' || !table.names[i]) table.names[i] = data.name
        run.shows[i] = data.shows
        run.since[i] = performance.now()
      } else if ('refused' in data) notes.push(`run ${run.n}: REFUSED by the page's security policy: ${data.refused}`)
      else if ('failed' in data) return end('ERROR', 'no', `ERROR ${data.failed}`)
      else return end(time(performance.now() - started), data.done.checked ? 'yes' : 'NO')
      show()
    })
  })
}

/** The buttons: what each starts, and whether this device can. The worker never starts more threads than the cores it is told of, and says how many it started. */
const buttons: Array<[HTMLButtonElement, () => Promise<void>, boolean]> = [
  [$('one'), () => runOnce(proofs, 'one thread', { setups: SETUPS, threads: 1 }), true],
  [$('two'), () => runOnce(proofs, 'two threads', { setups: SETUPS, threads: 2 }), cores >= 2],
  [$('four'), () => runOnce(proofs, 'up to four', { setups: SETUPS, threads: 4 }), cores >= 2],
  [$('lists'), () => runOnce(lists, `${count(LINES)} lines`, { lines: LINES }), true],
]
const ready = () => buttons.forEach(([button, , can]) => (button.disabled = !can))
for (const [button, start] of buttons) {
  button.addEventListener('click', async () => {
    for (const [b] of buttons) b.disabled = true
    await start()
    ready()
  })
}
ready()

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('out').textContent ?? '')
    $('copy').textContent = 'Copied'
  } catch {
    $('copy').textContent = 'Not copied: select the text above'
  }
})

show()
