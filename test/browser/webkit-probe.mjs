// Temporary, not to be merged: what Playwright's WebKit on Linux does with snarkjs's threads.
import { createServer } from 'node:http'
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs'
import { join, extname, normalize } from 'node:path'
import { webkit, chromium } from 'playwright'
const out = new URL('./out', import.meta.url).pathname
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' }
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname))
  const file = path.startsWith('/harness/') ? join(out, path) : join(out, 'page', path)
  if (!existsSync(file) || statSync(file).isDirectory()) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(res)
}).listen(0, '127.0.0.1')
await new Promise((r) => server.once('listening', r))
const origin = `http://localhost:${server.address().port}`
const files = readdirSync(join(out, 'page/setups'))
const setup = { wasm: `/setups/${files.find((f) => f.startsWith('verification-') && f.endsWith('.wasm'))}`, zkey: `/setups/${files.find((f) => f.startsWith('verification-') && f.endsWith('.zkey'))}` }
const race = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(`TIMEOUT ${ms / 1000} s`), ms))])

for (const engine of (process.env.ENGINES ?? 'webkit').split(',')) {
  const browser = await (engine === 'webkit' ? webkit : chromium).launch()
  console.log(`=== ${engine} ${browser.version()}`)
  const page = await browser.newPage()
  page.on('console', (m) => console.log('  console:', m.text()))
  page.on('pageerror', (e) => console.log('  pageerror:', e.message))
  let blobs = 0
  page.on('worker', (w) => void (w.url().startsWith('blob:') && blobs++))
  await page.goto(`${origin}/harness/harness.html`)
  await page.waitForFunction(() => document.title === 'ready')
  console.log('  agent:', await page.evaluate(() => navigator.userAgent), 'cores:', await page.evaluate(() => navigator.hardwareConcurrency))

  // A nested blob: worker, from a classic worker and from a module worker, as snarkjs starts its threads from the inside's module worker.
  for (const type of ['classic', 'module']) {
    const said = await race(
      page.evaluate((type) => new Promise((resolve) => {
        const nested = `postMessage('nested answered, cores ' + navigator.hardwareConcurrency)`
        const outer = `
          try {
            Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2, configurable: true })
            const w = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(nested)}], { type: 'application/javascript' })))
            w.onmessage = (e) => postMessage(e.data)
            w.onerror = (e) => postMessage('nested error: ' + (e.message || 'no message'))
            postMessage('outer started, Worker is ' + typeof Worker)
          } catch (err) { postMessage('outer threw: ' + err) }`
        const said = []
        const w = new Worker(URL.createObjectURL(new Blob([outer], { type: 'application/javascript' })), { type })
        w.onmessage = (e) => { said.push(e.data); if (String(e.data).startsWith('nested') || String(e.data).startsWith('outer threw')) resolve(said) }
        w.onerror = (e) => resolve([...said, 'outer error: ' + e.message])
        setTimeout(() => resolve([...said, 'no answer in 10 s']), 10_000)
      }), type),
      20_000,
    )
    console.log(`  nested from a ${type} worker:`, JSON.stringify(said))
  }

  // The inside's own fallback: one thread with no limit, then several with three minutes for the first proof.
  for (const [threads, limit] of [[1, undefined], [2, 180_000], [4, 180_000]]) {
    blobs = 0
    const made = await race(page.evaluate(([s, t, l]) => globalThis.proving.verification(s, t, l).then((m) => ({ threads: m.threads, sets: m.sets, ms: Math.round(m.ms) })), [setup, threads, limit]), 400_000)
    console.log(`  asked ${threads} thread(s), limit ${limit ?? 'none'}:`, JSON.stringify(made), `blob workers seen: ${blobs}`)
  }
  await browser.close()
}
server.close()
