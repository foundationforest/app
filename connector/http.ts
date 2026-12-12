// Node's HTTP server, each request handed on as a web Request and its Response written back. A body
// over MAX_BODY bytes is refused before it is read whole. Nothing is logged.

import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

/** The most bytes a request's body may have. */
export const MAX_BODY = 4_194_304

/** A server on `port` and `bind`, each request given to `handle` as if it came to `origin`; its address once it listens. */
export function serve(port: number, bind: string, origin: () => string, handle: (req: Request) => Promise<Response>): Promise<{ server: Server; address: string }> {
  const server = createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req as AsyncIterable<Buffer>) {
        size += chunk.length
        if (size > MAX_BODY) {
          res.writeHead(413, { 'content-type': 'application/json', connection: 'close' }).end('{"error":"too_large","message":"The body is too large."}')
          req.destroy()
          return
        }
        chunks.push(chunk)
      }
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
      const method = req.method ?? 'GET'
      const request = new Request(new URL(req.url ?? '/', origin()), { method, headers, ...(method !== 'GET' && method !== 'HEAD' && { body: Buffer.concat(chunks) }) })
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
