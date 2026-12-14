// A proxy on loopback in front of a test service, a host or the index, that does to the requests a
// test picks what a network can: loses the answer after the service acted, fails the request before it
// reaches the service, or gives another answer than the service's. The service is named by the
// proxy's origin, so every request to it goes through here.

import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

/**
 * What the proxy does to the requests `match` picks: `lose` sends one on and never brings its answer
 * back; `fail` answers 500 and sends nothing on; a function sends it on and answers what it makes of
 * the service's answer. `once`, only the next one.
 */
export type Tamper = {
  match: (method: string, url: string, body: string) => boolean
  how: 'lose' | 'fail' | ((answer: { status: number; body: string }) => { status: number; body: string })
  once?: true
}

export type Proxy = {
  /** The origin the service is named by. */
  origin: string
  /** What is done now, null for nothing; and how many requests it picked. */
  tamper: { now: Tamper | null; hits: number }
  /** Where requests go on to, set once the service is running. */
  to(upstream: string): void
  stop(): Promise<void>
}

export async function startProxy(): Promise<Proxy> {
  let upstream = ''
  const tamper: Proxy['tamper'] = { now: null, hits: 0 }
  const server: Server = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk as Buffer)
    const t = tamper.now?.match(req.method!, req.url!, Buffer.concat(chunks).toString('latin1')) ? tamper.now : null
    if (t) {
      tamper.hits++
      if (t.once) tamper.now = null
      if (t.how === 'fail') return void res.writeHead(500, { 'content-type': 'text/plain' }).end('failed here')
    }
    const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !['host', 'connection', 'content-length', 'transfer-encoding'].includes(k))) as Record<string, string>
    const answer = await fetch(`${upstream}${req.url}`, { method: req.method!, headers, ...(chunks.length && { body: Buffer.concat(chunks) }) })
    let body = Buffer.from(await answer.arrayBuffer())
    let status = answer.status
    if (t?.how === 'lose') return void req.socket.destroy()
    if (t) {
      const made = (t.how as Exclude<Tamper['how'], 'lose' | 'fail'>)({ status, body: body.toString('latin1') })
      status = made.status
      body = Buffer.from(made.body, 'latin1')
    }
    const back = Object.fromEntries([...answer.headers].filter(([k]) => !['content-length', 'transfer-encoding', 'content-encoding', 'connection'].includes(k)))
    res.writeHead(status, { ...back, 'content-length': String(body.length) }).end(body)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    tamper,
    to: (url) => void (upstream = url),
    stop: async () => {
      server.closeAllConnections()
      await new Promise((done) => server.close(done))
    },
  }
}
