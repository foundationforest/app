// The ways to add Forest to an AI app, under Your AI and Connect your AI (YourAi.tsx), and the pages
// of the two that have them. Add to Claude opens, in a new tab, Claude's own link to its Add custom
// connector dialog with Forest's name and address filled in, which the person reviews and adds (a
// person signed out of Claude signs in first). ChatGPT has no such link, so Add to ChatGPT opens its
// steps with the address to copy. Another AI opens the address to copy and one line, and Claude
// Code's command to copy: its own documentation says it signs in to a server that offers client ID
// metadata documents and no registration by request, as the connector does (connector/README.md).
// No other app is named: Gemini needs registration by request, and Grok's and Le Chat's custom
// connectors are unproven with the connector's sign-in. When the AI app asks, Forest opens to pick
// the profiles it may use (Connect.tsx).

import { CONNECTOR } from '../config.ts'
import { Icon } from '../icons.tsx'
import { CopyBox, Link, Top } from '../ui.tsx'

/** Claude's link to its Add custom connector dialog, Forest's name and the connector's address filled in. */
export const CLAUDE_ADD = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Forest&connectorUrl=${encodeURIComponent(CONNECTOR)}`

/** Where ChatGPT adds a custom MCP server: its Plugins page, on the web only. */
const CHATGPT_PLUGINS = 'https://chatgpt.com/plugins'

/** The AI app with steps, by the path it opens at: each step a line, a link where one helps. */
const APPS: Record<string, { title: string; steps: Array<Array<string | { text: string; href: string }>> }> = {
  chatgpt: {
    title: 'Add to ChatGPT',
    steps: [
      ['On chatgpt.com, open ', { text: 'Plugins', href: CHATGPT_PLUGINS }, ', press +, then Add custom MCP server.'],
      ['Name it Forest, paste this address, and create it.'],
      ['Install it, sign in when it asks, and pick your profiles.'],
    ],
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

/** Claude Code's command that adds the connector, named forest. */
export const CLAUDE_CODE = `claude mcp add --transport http forest ${CONNECTOR}`

/** The connector's address, shown without its scheme. */
const shownAddress = CONNECTOR.replace(/^https:\/\//, '')

/** The connector's address to copy, and the steps to add it in ChatGPT; any other path, Another AI. */
export function ConnectSteps({ app, setup }: { app: string; setup: boolean }) {
  if (!(app in APPS)) return <AnotherAi setup={setup} />
  const { title, steps } = APPS[app]!
  return (
    <main className="page">
      <Top title={title} back={baseOf(setup)} />
      <CopyBox text={CONNECTOR} shown={shownAddress} label="Copy the address" />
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

/** Another AI: the address to copy and one line; then Claude Code, its command to copy. */
function AnotherAi({ setup }: { setup: boolean }) {
  return (
    <main className="page another-ai">
      <Top title="Another AI" back={baseOf(setup)} />
      <CopyBox text={CONNECTOR} shown={shownAddress} label="Copy the address" />
      <p className="soft">Add it as a custom connector in your AI's settings, then sign in.</p>
      <section aria-labelledby="claude-code">
        <h2 id="claude-code">Claude Code</h2>
        <CopyBox text={CLAUDE_CODE} label="Copy the command" code />
      </section>
    </main>
  )
}
