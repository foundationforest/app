// The MCP side, on the MCP SDK's own server (v2), which answers both the 2026-07-28 protocol and the
// older one with its `initialize`: one server made for each request, holding the profiles that
// request's token opened, and gone with it. One tool so far, list_my_profiles. No listening stream:
// no tool needs one yet (maxSubscriptions 0; the older protocol's GET is refused in server.ts).
//
// A tool call has one time limit over every host it reads, retries included, and ends when the AI
// app drops the request: each read goes through the guard with the call's signal (guard.ts).
//
// The AI sees each profile by its label only: never a folder id, a host or a key. Each tool sets its
// title and all four hints, as Claude's and ChatGPT's directories ask, and the instructions keep
// what matters in their first 512 characters, where ChatGPT reads them.

import { isDelete, keysOf } from '@foundationforest/hosts'
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server'

import { isClosed } from '../inside/folders.ts'
import type { Shared } from '../inside/handoff.ts'
import { readFolderAt } from '../inside/read.ts'

/** How long a whole tool call may take, every host it reads included. */
export const TOOL_CALL_MS = 20_000

export const INSTRUCTIONS =
  'Forest keeps a person’s profiles, each a folder at hosts the person chose. This connection acts only in the profiles the person shared with it in the Forest app, each named by its label. ' +
  'list_my_profiles says, for each, whether its folder is started and whether this connection’s key still counts there. ' +
  'The person ends the connection in the Forest app; then every call asks them to connect again.'

/** What list_my_profiles says of one profile: its label; then, where its hosts answered, whether its folder is started and whether this connection's key counts there. */
export type ProfileNow = { label: string; started: boolean; keyCounts: boolean } | { label: string; reached: false }

/** What one request's tools act with: the profiles its token opened, the fetch for their hosts, and what a call found, for server.ts. */
export type Call = { shared: readonly Shared[]; get: typeof fetch; found: { noKeyCounts: boolean } }

/** One shared profile, read fresh from its hosts; `sure` only where every host asked answered, so a key that does not count is known not to. */
async function profileNow(s: Shared, get: typeof fetch): Promise<{ now: ProfileNow; sure: boolean }> {
  const read = await readFolderAt(s.folder, s.hosts, { fetch: get }, [])
  const sure = read.failed.length === 0
  if (!read.profile) return { now: read.failed.length ? { label: s.label, reached: false } : { label: s.label, started: false, keyCounts: false }, sure }
  const started = !isDelete(read.profile) && !isClosed(read.profile.fields.body)
  const key = started ? keysOf(read.profile.fields.body).find((k) => k.id === s.id) : undefined
  return { now: { label: s.label, started, keyCounts: key !== undefined && key.end === undefined }, sure }
}

/** A server for one request, its tools acting with what its token opened. */
function serverFor(call: Call): McpServer {
  const server = new McpServer({ name: 'forest', title: 'Forest', version: '0.1.0' }, { instructions: INSTRUCTIONS, logger: {} })
  server.registerTool(
    'list_my_profiles',
    {
      title: 'List my profiles',
      description:
        'Lists the profiles the person shared with this connection, by label, each read fresh from its hosts: whether its folder is started, and whether this connection’s key still counts there. reached is false where no host answered.',
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async () => {
      const read = await Promise.all(call.shared.map((s) => profileNow(s, call.get)))
      call.found.noKeyCounts = read.every((r) => r.sure && 'keyCounts' in r.now && !r.now.keyCounts)
      const profiles = read.map((r) => r.now)
      return { content: [{ type: 'text', text: JSON.stringify({ profiles }) }], structuredContent: { profiles } }
    },
  )
  return server
}

/** A fetch for one call: `get` with the call's signal, which ends at TOOL_CALL_MS or when `dropped` does. */
export function forCall(get: typeof fetch, dropped: AbortSignal): typeof fetch {
  const signal = AbortSignal.any([dropped, AbortSignal.timeout(TOOL_CALL_MS)])
  return (input, init) => get(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal })
}

/** The MCP handler: each request's server acts with its Call (`authInfo.extra.call`), and nothing is logged. */
export function mcpHandler() {
  return createMcpHandler((ctx) => serverFor(ctx.authInfo?.extra?.call as Call), { logger: {}, onerror: () => {}, responseMode: 'json', maxSubscriptions: 0 })
}
