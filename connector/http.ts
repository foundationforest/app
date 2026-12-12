// Node's HTTP server, each request handed on as a web Request and its Response written back. A body
// over MAX_BODY bytes is refused before it is read whole. A request whose path does not start with
// one slash is a 400: one starting with two would read as another host's address. When the client
// drops a request, its Request's signal aborts, and the work under it ends (tools.ts). Nothing is
// logged.

import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

/** The most bytes a request's body may have. */
export const MAX_BODY = 4_194_304

const plain = (error: string, message: string) => JSON.stringify({ error, message })

/** A server on `port` and `bind`, each request given to `handle` as if it came to `origin`; its address once it listens. */
export function serve(port: number, bind: string, origin: () => string, handle: (req: Request) => Promise<Response>): Promise<{ server: Server; address: string }> {
  const server = createServer(async (req, res) => {
    const dropped = new AbortController()
    res.on('close', () => {
      if (!res.writableFinished) dropped.abort()
    })
    try {
      const path = req.url ?? ''
      if (!path.startsWith('/') || path.startsWith('//')) {
        res.writeHead(400, { 'content-type': 'application/json', connection: 'close' }).end(plain('bad_path', 'The path starts with one slash.'))
        return
      }
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req as AsyncIterable<Buffer>) {
        size += chunk.length
        if (size > MAX_BODY) {
          res.writeHead(413, { 'content-type': 'application/json', connection: 'close' }).end(plain('too_large', 'The body is too large.'))
          req.destroy()
          return
        }
        chunks.push(chunk)
      }
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
      const method = req.method ?? 'GET'
      const request = new Request(new URL(path, origin()), { method, headers, signal: dropped.signal, ...(method !== 'GET' && method !== 'HEAD' && { body: Buffer.concat(chunks) }) })
      const response = await handle(request)
      res.writeHead(response.status, Object.fromEntries(response.headers))
      if (response.body) for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) res.write(chunk)
      res.end()
    } catch {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, bind, () => {
      const a = server.address() as AddressInfo
      resolve({ server, address: `http://${a.family === 'IPv6' ? `[${a.address}]` : a.address}:${a.port}` })
    })
  })
}
