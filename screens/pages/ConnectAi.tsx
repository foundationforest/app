// The ways to add Forest to an AI app, under Your AI and Connect your AI (YourAi.tsx), and the steps
// of the two that have them. Add to Claude opens, in a new tab, Claude's own link to its Add custom
// connector dialog with Forest's name and address filled in, which the person reviews and adds (a
// person signed out of Claude signs in first). ChatGPT has no such link, so Add to ChatGPT opens its
// steps with the address to copy, as Another AI does with the general ones. When the AI app asks,
// Forest opens to pick the profiles it may use (Connect.tsx).

import { CONNECTOR } from '../config.ts'
import { Icon } from '../icons.tsx'
import { Link, Top, useCopy } from '../ui.tsx'

/** Claude's link to its Add custom connector dialog, Forest's name and the connector's address filled in. */
export const CLAUDE_ADD = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Forest&connectorUrl=${encodeURIComponent(CONNECTOR)}`

/** Where ChatGPT adds a custom MCP server: its Plugins page, on the web only. */
const CHATGPT_PLUGINS = 'https://chatgpt.com/plugins'

/** The AI apps with steps, by the path they open at: each step a line, a link where one helps. */
const APPS: Record<string, { title: string; steps: Array<Array<string | { text: string; href: string }>> }> = {
  chatgpt: {
    title: 'Add to ChatGPT',
    steps: [
      ['On chatgpt.com, open ', { text: 'Plugins', href: CHATGPT_PLUGINS }, ', press +, then Add custom MCP server.'],
      ['Name it Forest, paste this address, and create it.'],
      ['Install it, sign in when it asks, and pick your profiles.'],
    ],
  },
  other: {
    title: 'Another AI',
    steps: [["In your AI app's settings, find Connectors, Plugins or MCP servers."], ['Add a custom one named Forest, with this address.'], ['Sign in when it asks, and pick your profiles.']],
  },
}

/** Where the ways and their steps live: under Your AI, or setup's step. */
const baseOf = (setup: boolean) => (setup ? '/start/ai' : '/you/ai')

/** The ways to add one, in this order: Claude's link, ChatGPT's steps, and Another AI, quietly. */
export function Ways({ setup }: { setup: boolean }) {
  const base = baseOf(setup)
  return (
    <>
      <div className="two-up">
        <a className="btn" href={CLAUDE_ADD} target="_blank" rel="noopener noreferrer">
          Add to Claude
          <Icon name="arrow-up-right" size={18} />
        </a>
        <Link className="btn" to={`${base}/chatgpt`}>
          Add to ChatGPT
        </Link>
      </div>
      <Link className="text-link" to={`${base}/other`}>
        Another AI
      </Link>
    </>
  )
}

/** The connector's address to copy, and the steps to add it in one kind of AI app. */
export function ConnectSteps({ app, setup }: { app: string; setup: boolean }) {
  const { title, steps } = APPS[app in APPS ? app : 'other']!
  const { copied, copy } = useCopy(CONNECTOR)
  const address = CONNECTOR.replace(/^https:\/\//, '')
  return (
    <main className="page">
      <Top title={title} back={baseOf(setup)} />
      <div className="copy-address">
        <strong>{address}</strong>
        <button type="button" className="round" aria-label={copied ? 'Copied' : 'Copy the address'} onClick={() => void copy()}>
          <Icon name={copied ? 'check' : 'copy'} size={18} bold={copied} />
        </button>
      </div>
      <ol className="connect-steps">
        {steps.map((line, i) => (
          <li key={i}>
            <span aria-hidden>{i + 1}</span>
            <span>
              {line.map((part, j) =>
                typeof part === 'string' ? (
                  part
                ) : (
                  <a key={j} href={part.href} target="_blank" rel="noopener noreferrer">
                    {part.text}
                  </a>
                ),
              )}
            </span>
          </li>
        ))}
      </ol>
    </main>
  )
}
