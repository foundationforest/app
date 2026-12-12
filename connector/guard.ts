// The one way the connector reaches an address someone else names: a host in a row, an AI app's
// client document. It is a fetch, so the standards' clients and the inside take it as they are.
//
// - https only;
// - public addresses only: the name is looked up once, every address it gives must be public, and
//   the connection goes to one of those, so a name cannot point elsewhere between the check and the
//   connection; an address written as numbers is checked the same;
// - no redirects: an answer in 300 to 399 is refused, never followed; no upgrade to another
//   protocol; no answer in a content coding, which would only arrive to be refused;
// - a size limit, on what the answer says and on what arrives, and a time limit on the whole
//   exchange; the caller's own signal ends it too, which is how a tool call keeps one limit over
//   every exchange it makes (tools.ts).
//
// The tests run their hosts and AI apps on loopback: `loopback` lets 127.0.0.0/8 and ::1 through,
// and http to them, and nothing else. It is never set from the environment.

import { lookup } from 'node:dns'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { BlockList, isIP } from 'node:net'

/** What one guarded fetch takes: the most bytes an answer may have, the most ms an exchange may take, and, for tests alone, loopback. */
export type GuardOptions = { maxBytes: number; timeoutMs: number; loopback?: boolean }

/** The guard refused the address or the answer. */
export class Refused extends Error {
  constructor(why: string) {
    super(`refused: ${why}`)
    this.name = 'Refused'
  }
}

/** IPv4 ranges that are not public: this network, private, shared, loopback, link-local, protocol, documentation, 6to4 relay, benchmarking, multicast and reserved. */
const notPublic4 = new BlockList()
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) notPublic4.addSubnet(net, prefix, 'ipv4')

/** IPv6 is public only in global unicast, 2000::/3, and not in its special parts: Teredo and the other protocol blocks, documentation and 6to4, which carry IPv4 addresses of any kind. */
const global6 = new BlockList()
global6.addSubnet('2000::', 3, 'ipv6')
const special6 = new BlockList()
for (const [net, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) special6.addSubnet(net, prefix, 'ipv6')

const isLoopbackAddress = (address: string) => (isIP(address) === 4 ? address.startsWith('127.') : address === '::1')

/** Whether an address, written as numbers, may be reached. */
export function allowedAddress(address: string, loopback = false): boolean {
  if (loopback && isLoopbackAddress(address)) return true
  if (isIP(address) === 4) return !notPublic4.check(address, 'ipv4')
  if (isIP(address) === 6) return global6.check(address, 'ipv6') && !special6.check(address, 'ipv6')
  return false
}

type Found = { address: string; family: number }
type LookupDone = (err: NodeJS.ErrnoException | null, address: string | Found[], family?: number) => void

/** A name looked up once, every address it gives checked: what the connection then goes to. */
function guardedLookup(loopback: boolean) {
  return (hostname: string, options: { all?: boolean; family?: number }, done: LookupDone) => {
    lookup(hostname, { all: true, ...(options.family && { family: options.family }) }, (err, found) => {
      if (err) return done(err, [])
      if (!found.length || found.some((f) => !allowedAddress(f.address, loopback))) return done(new Refused('not a public address'), [])
      if (options.all) done(null, found)
      else done(null, found[0]!.address, found[0]!.family)
    })
  }
}

const NO_BODY = new Set([204, 205, 304])

/** A fetch that reaches only what the guard lets through (the top of this file), each answer read whole within its limits. */
export function guarded(options: GuardOptions): typeof fetch {
  const loopback = options.loopback === true
  return async (input, init) => {
    // A Request refuses an address with a user in it, so none gets past this line.
    const asked = new Request(input, init)
    const url = new URL(asked.url)
    const name = url.hostname.replace(/^\[|\]$/g, '')
    if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:' && (name === 'localhost' || isLoopbackAddress(name)))) throw new Refused('only https')
    if (isIP(name) && !allowedAddress(name, loopback)) throw new Refused('not a public address')
    const body = asked.method === 'GET' || asked.method === 'HEAD' ? undefined : new Uint8Array(await asked.arrayBuffer())
    const headers: Record<string, string> = { ...Object.fromEntries(asked.headers), 'accept-encoding': 'identity' }
    if (body) headers['content-length'] = String(body.length)
    return new Promise<Response>((resolve, reject) => {
      let done = false
      const end = (err: Error | null, res?: Response) => {
        if (done) return
        done = true
        clearTimeout(timer)
        asked.signal.removeEventListener('abort', aborted)
        if (err) {
          req.destroy()
          reject(err)
        } else resolve(res!)
      }
      const aborted = () => end(asked.signal.reason instanceof Error ? asked.signal.reason : new Refused('aborted'))
      const req = (url.protocol === 'https:' ? httpsRequest : httpRequest)(url, { method: asked.method, headers, agent: false, lookup: guardedLookup(loopback) as never }, (res) => {
        res.on('error', (err) => end(err))
        const status = res.statusCode ?? 0
        if (status >= 300 && status < 400) return end(new Refused('it redirects'))
        const coding = res.headers['content-encoding']
        if (coding !== undefined && coding.trim().toLowerCase() !== 'identity') return end(new Refused('its answer is in a content coding'))
        if (Number(res.headers['content-length'] ?? 0) > options.maxBytes) return end(new Refused('its answer is too large'))
        const chunks: Buffer[] = []
        let size = 0
        res.on('data', (chunk: Buffer) => {
          size += chunk.length
          if (size > options.maxBytes) end(new Refused('its answer is too large'))
          else chunks.push(chunk)
        })
        res.on('end', () => {
          const answer = new Headers()
          for (const [key, value] of Object.entries(res.headers)) if (value !== undefined) answer.set(key, Array.isArray(value) ? value.join(', ') : value)
          try {
            end(null, new Response(NO_BODY.has(status) ? null : Buffer.concat(chunks), { status, headers: answer }))
          } catch (err) {
            end(err as Error)
          }
        })
      })
      req.on('error', (err) => end(err))
      req.on('upgrade', (_res, socket) => {
        socket.destroy()
        end(new Refused('it upgrades'))
      })
      const timer = setTimeout(() => end(new Refused('too slow')), options.timeoutMs)
      if (asked.signal.aborted) return aborted()
      asked.signal.addEventListener('abort', aborted)
      req.end(body)
    })
  }
}
