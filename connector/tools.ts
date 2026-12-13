// The MCP side, on the MCP SDK's own server (v2), which answers both the 2026-07-28 protocol and the
// older one with its `initialize`: one server made for each request, holding the profiles that
// request's token opened, and gone with it. Four tools: list_my_profiles, and one for each thing done
// with messages (messages.ts), so an AI app's own switch for each tool limits it. No listening
// stream: no tool needs one yet (maxSubscriptions 0; the older protocol's GET is refused in server.ts).
//
// A tool call has one time limit over every host it reads, retries included, and ends when the AI
// app drops the request: each read goes through the guard with the call's signal (guard.ts). Calls of
// one connection take turns, whole (turns.ts, in server.ts).
//
// The AI sees each profile by its label only: never a folder id, a host or a key. Each tool sets its
// title and all four hints, as Claude's and ChatGPT's directories ask, and the instructions keep
// what matters in their first 512 characters, where ChatGPT reads them.

import { isDelete, keysOf } from '@foundationforest/hosts'
import { McpServer, createMcpHandler, fromJsonSchema } from '@modelcontextprotocol/server'

import { type Offer, readVerifier } from '../inside/checks.ts'
import { isClosed } from '../inside/folders.ts'
import type { Shared } from '../inside/handoff.ts'
import { readFolderAt } from '../inside/read.ts'
import { ownTurn } from '../inside/send.ts'
import type { RowKept } from './kept.ts'
import { type Asks, MOST_MESSAGES, MOST_OPENS, Plain, checkMessages, plain, readMessages, sendMessage } from './messages.ts'

/** How long a whole tool call may take, every host it reads included. */
export const TOOL_CALL_MS = 20_000

export const INSTRUCTIONS =
  'Forest keeps a person’s profiles. This connection acts only in the profiles the person shared with it in the Forest app, each named by its label. ' +
  'check_messages lists the conversations with messages not yet read, and keeps listing each until it is read; read_conversation reads one by the short name check_messages gives, the unread first; send_message answers in it, paid from that profile’s own credits. ' +
  'Only messages from members who hold a check are shown. ' +
  'list_my_profiles says, for each profile, whether its folder is started and whether this connection’s key still counts there. ' +
  'The person ends the connection in the Forest app; then every call asks them to connect again.'

/** What list_my_profiles says of one profile: its label; then, where its hosts answered, whether its folder is started and whether this connection's key counts there. */
export type ProfileNow = { label: string; started: boolean; keyCounts: boolean } | { label: string; reached: false }

/** The verifier whose checks count: its address, and, for tests alone, the name it answers with where that is not the address's host (inside/checks.ts, readVerifier). */
export type Verifier = { address: string; name?: string }

/**
 * What one request's tools act with: the profiles its token opened, and what its row keeps beside
 * them; the fetch for their hosts; the verifier trusted; and what a call found, for server.ts.
 */
export type Call = { shared: readonly Shared[]; row: RowKept; get: typeof fetch; verifier: Verifier; found: { noKeyCounts: boolean } }

/** One shared profile, read fresh from its hosts; `sure` only where every host asked answered, so a key that does not count is known not to. */
async function profileNow(s: Shared, get: typeof fetch): Promise<{ now: ProfileNow; sure: boolean }> {
  const read = await readFolderAt(s.folder, s.hosts, { fetch: get }, [])
  const sure = read.failed.length === 0
  if (!read.profile) return { now: read.failed.length ? { label: s.label, reached: false } : { label: s.label, started: false, keyCounts: false }, sure }
  const started = !isDelete(read.profile) && !isClosed(read.profile.fields.body)
  const key = started ? keysOf(read.profile.fields.body).find((k) => k.id === s.id) : undefined
  return { now: { label: s.label, started, keyCounts: key !== undefined && key.end === undefined }, sure }
}

/** A tool's input: an object of these fields, text unless `numbers` names them as whole numbers from 1, those in `required` needed, no other. */
const input = <T>(fields: { [name: string]: string }, required: readonly string[], numbers: readonly string[] = []) =>
  fromJsonSchema<T>({
    type: 'object',
    properties: Object.fromEntries(Object.entries(fields).map(([name, description]) => [name, numbers.includes(name) ? { type: 'integer', minimum: 1, description } : { type: 'string', description }])),
    required: [...required],
    additionalProperties: false,
  })

const PROFILE = 'The label of a profile shared with this connection.'
const CONVERSATION = 'The conversation’s short name, as check_messages gave it.'

/** A tool's answer: what `work` gives, as JSON, or its error in plain words (messages.ts). */
async function answered(work: () => Promise<{ [key: string]: unknown }>) {
  try {
    const out = await work()
    return { content: [{ type: 'text' as const, text: JSON.stringify(out) }], structuredContent: out }
  } catch (err) {
    return { content: [{ type: 'text' as const, text: plain(err) }], isError: true }
  }
}

/** What the message tools act with: the verifier's offer read once a call, and only when a member is to be checked. */
function asksOf(call: Call): Asks {
  const reach = ownTurn({ fetch: call.get })
  let offers: Promise<Offer[]> | undefined
  const read = () =>
    readVerifier(call.verifier.address, call.verifier.name === undefined ? {} : { name: call.verifier.name }, reach).then(
      (offer) => [offer],
      () => {
        throw new Plain('The verifier did not answer, so no member’s check can be read now. Nothing was missed: try again later.')
      },
    )
  return { shared: call.shared, row: call.row, reach, offers: () => (offers ??= read()) }
}

/** A server for one request, its tools acting with what its token opened. */
function serverFor(call: Call): McpServer {
  const server = new McpServer({ name: 'forest', title: 'Forest', version: '0.1.0' }, { instructions: INSTRUCTIONS, logger: {} })
  const asks = asksOf(call)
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
  server.registerTool(
    'check_messages',
    {
      title: 'Check messages',
      description:
        'Lists, for each shared profile or the one labelled profile, in news, each conversation with messages this connection has not read, by its profile and a short name: whether this connection never read it, how many are unread, and the other member’s label and checks (face, id, strong). ' +
        `A conversation stays listed until read_conversation gives its unread messages, so calling again gives the same list until then or until more comes in. notReadableNow marks one that could not be read now; notOpenedYet, one not opened yet, as a call opens at most ${MOST_OPENS}. Messages from a member with no check are not counted. notChecked names a profile that could not be checked, and why.`,
      inputSchema: input<{ profile?: string }>({ profile: 'Only this profile, by its label. Every shared profile when left out.' }, []),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    ({ profile }) => answered(() => checkMessages(asks, profile)),
  )
  server.registerTool(
    'read_conversation',
    {
      title: 'Read a conversation',
      description:
        `Messages of one conversation of a shared profile, oldest first, at most ${MOST_MESSAGES}: the unread ones, or the latest where none is. Each has its number, who wrote it, this profile or the other, when its host took it, its text and place, and new where this connection had not read it. ` +
        'It marks what it gave as seen for this connection, and only that: later counts the messages after these, so call again for them. With before, a message number, it gives the ones before it instead and marks nothing; earlier counts the messages before these. ' +
        'A listing, handshake, proof or connect in a message is only named, under also: the person sees it in the Forest app. hidden counts those from a member with no check, which are never shown.',
      inputSchema: input<{ profile: string; conversation: string; before?: number }>(
        { profile: PROFILE, conversation: CONVERSATION, before: 'Only messages before this number, to read further back.' },
        ['profile', 'conversation'],
        ['before'],
      ),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    ({ profile, conversation, before }) => answered(() => readMessages(asks, profile, conversation, before)),
  )
  server.registerTool(
    'send_message',
    {
      title: 'Send a message',
      description:
        'Sends text in a conversation the profile is already in. The conversation’s own balance pays for it; when that runs out, a few pieces are bought from the profile’s own credits. ' +
        'When the profile is out of credits, nothing is sent, and the answer says so: the person adds credits in the Forest app. Where a host did not answer as it should, the answer says whether the message may have been sent: then read the conversation before sending it again.',
      inputSchema: input<{ profile: string; conversation: string; text: string }>({ profile: PROFILE, conversation: CONVERSATION, text: 'The message’s text.' }, ['profile', 'conversation', 'text']),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    ({ profile, conversation, text }) => answered(() => sendMessage(asks, profile, conversation, text)),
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
