// The MCP side, on the MCP SDK's own server (v2), which answers both the 2026-07-28 protocol and the
// older one with its `initialize`: one server made for each request, holding the profiles that
// request's token opened, and gone with it. One tool so far, list_my_profiles.
//
// The AI sees each profile by its label only: never a folder id, a host or a key. Each tool sets its
// title and all three hints, as Claude's and ChatGPT's directories ask, and the instructions keep
// what matters in their first 512 characters, where ChatGPT reads them.

import { isDelete, keysOf } from '@foundationforest/hosts'
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server'

import { isClosed } from '../inside/folders.ts'
import type { Shared } from '../inside/handoff.ts'
import { readFolderAt } from '../inside/read.ts'

export const INSTRUCTIONS =
  'Forest keeps a person’s profiles, each a folder at hosts the person chose. This connection acts only in the profiles the person shared with it in the Forest app, each named by its label. ' +
  'list_my_profiles says, for each, whether its folder is started and whether this connection’s key still counts there. ' +
  'The person ends the connection in the Forest app; then every call asks them to connect again.'

/** What list_my_profiles says of one profile: its label; then, where a host answered, whether its folder is started and whether this connection's key counts there. */
export type ProfileNow = { label: string; started: boolean; keyCounts: boolean } | { label: string; reached: false }

/** One shared profile, read fresh from its hosts through the guard. */
async function profileNow(s: Shared, get: typeof fetch): Promise<ProfileNow> {
  const read = await readFolderAt(s.folder, s.hosts, { fetch: get }, [])
  if (!read.profile) return read.failed.length ? { label: s.label, reached: false } : { label: s.label, started: false, keyCounts: false }
  const started = !isDelete(read.profile) && !isClosed(read.profile.fields.body)
  const key = started ? keysOf(read.profile.fields.body).find((k) => k.id === s.id) : undefined
  return { label: s.label, started, keyCounts: key !== undefined && key.end === undefined }
}

/** A server for one request, its tools acting with `shared`. */
function serverFor(shared: readonly Shared[], get: typeof fetch): McpServer {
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
      const profiles = await Promise.all(shared.map((s) => profileNow(s, get)))
      return { content: [{ type: 'text', text: JSON.stringify({ profiles }) }], structuredContent: { profiles } }
    },
  )
  return server
}

/** The MCP handler: each request's server holds what its token opened (`authInfo.extra.shared`), and nothing is logged. */
export function mcpHandler(get: typeof fetch) {
  return createMcpHandler((ctx) => serverFor((ctx.authInfo?.extra?.shared as Shared[] | undefined) ?? [], get), { logger: {}, onerror: () => {}, responseMode: 'json' })
}
