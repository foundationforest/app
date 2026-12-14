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

const PORT = server.address().port
for (const engine of (process.env.ENGINES ?? 'webkit').split(',')) {
  const browser = await (engine === 'webkit' ? webkit : chromium).launch()
  for (const routing of ['none', 'continue', 'fulfill']) {
    console.log(`=== ${engine} ${browser.version()}, routing: ${routing}`)
    const context = await browser.newContext()
    if (routing !== 'none') await context.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (routing === 'continue') return route.continue()
      return route.fulfill({ response: await route.fetch({ url: `http://127.0.0.1:${PORT}${url.pathname}${url.search}` }) })
    })
    const page = await context.newPage()
    page.on('pageerror', (e) => console.log('  pageerror:', e.message))
    await page.goto(`${origin}/harness/harness.html`)
    await page.waitForFunction(() => document.title === 'ready')
    for (const type of ['classic', 'module']) {
      const said = await race(
        page.evaluate((type) => new Promise((resolve) => {
          const nested = `postMessage('nested answered')`
          const outer = `
            const w = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(nested)}], { type: 'application/javascript' })))
            w.onmessage = (e) => postMessage(e.data)
            w.onerror = (e) => postMessage('nested error: ' + (e.message || 'no message'))`
          const w = new Worker(URL.createObjectURL(new Blob([outer], { type: 'application/javascript' })), { type })
          w.onmessage = (e) => resolve(e.data)
          w.onerror = (e) => resolve('outer error: ' + e.message)
          setTimeout(() => resolve('no answer in 10 s'), 10_000)
        }), type),
        20_000,
      )
      console.log(`  a blob: worker started from a ${type} blob: worker:`, JSON.stringify(said))
    }
    for (const threads of [1, 2]) {
      const made = await race(page.evaluate(([s, t]) => globalThis.proving.verification(s, t, 60_000).then((m) => ({ threads: m.threads, sets: m.sets, ms: Math.round(m.ms) })), [setup, threads]), 300_000)
      console.log(`  asked ${threads} thread(s), 60 s for the first proof:`, JSON.stringify(made))
    }
    await context.close()
  }
  await browser.close()
}
server.close()
