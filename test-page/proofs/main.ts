// The proofs page, at /test/proofs: a test page with times, no screen. Each run starts a worker
// (worker.ts) that makes and checks every proof Forest uses, with throwaway keys made there; the
// page shows each step as it runs and its time when it ends, all in one block of plain text the
// person can copy: the browser's line, the cores, the memory where the browser tells it, and each
// run's times. A second run on the page starts a new worker, as a returning person's visit does, and
// takes the setup files from the browser's cache where it kept them. Writes to no host; keeps nothing.

import { type Said, time } from './said.ts'
import { SETUPS } from './setups.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

/**
 * What the browser tells of a page's memory. A page learns its memory only through
 * measureUserAgentSpecificMemory, which a browser gives only to a page that is cross-origin
 * isolated, and Chromium alone has it. performance.memory, where there is one, is the page's
 * JavaScript heap alone, rounded, and it is not in the worker that proves.
 */
const MEMORY = 'memory at its most: not told. A browser tells a page its memory only when the page is cross-origin isolated, and this one is not.'

const head = [
  `Forest proofs on this device, ${new Date().toISOString()}`,
  `browser: ${navigator.userAgent}`,
  `cores: ${navigator.hardwareConcurrency ?? 'not told'}; the proofs run on one`,
  MEMORY,
]
const runs: string[][] = []
const show = () => void ($('out').textContent = [...head, ...runs.flatMap((r) => ['', ...r])].join('\n'))

/** One run, in a new worker: its lines as they come, until it ends. */
function runOnce(): Promise<void> {
  const lines = [`run ${runs.length + 1}`, 'start a worker and load the proving code: …']
  runs.push(lines)
  show()
  const began = performance.now()
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  return new Promise<void>((ended) => {
    const end = (line: string) => {
      lines.push(line)
      show()
      worker.terminate()
      ended()
    }
    worker.addEventListener('error', (e) => end(`ERROR the worker stopped: ${e.message || 'no reason given'}`))
    worker.addEventListener('message', ({ data }: MessageEvent<Said>) => {
      if ('ready' in data) {
        lines[1] = `start a worker and load the proving code: ${time(performance.now() - began)}`
        worker.postMessage(SETUPS)
      } else if ('at' in data) lines[2 + data.at] = data.text
      else if ('refused' in data) lines.push(`REFUSED by the page's security policy: ${data.refused}`)
      else if ('failed' in data) return end(`ERROR ${data.failed}`)
      else return end(`all five proofs, from the worker's start: ${time(performance.now() - began)}, ${data.done.checked ? 'every one checked' : 'NOT every one checked'}`)
      show()
    })
  })
}

$('run').addEventListener('click', async () => {
  const button = $<HTMLButtonElement>('run')
  button.disabled = true
  await runOnce()
  button.textContent = 'Make them again'
  button.disabled = false
})

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('out').textContent ?? '')
    $('copy').textContent = 'Copied'
  } catch {
    $('copy').textContent = 'Not copied: select the text above'
  }
})

show()
