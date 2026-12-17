// The ways to add Forest to an AI app, under Your AI and Connect your AI (YourAi.tsx), and the pages
// of the two that have them. Add to Claude opens, in a new tab, Claude's own link to its Add custom
// connector dialog with Forest's name and address filled in, which the person reviews and adds (a
// person signed out of Claude signs in first); this screen then says, in two lines, what to press
// there. Claude documents no way for that link to start the sign-in by itself: after Add, its own
// Connect does, and it opens Forest to pick the profiles (Connect.tsx). ChatGPT has no such link, so
// Add to ChatGPT opens its steps with the address to copy. Another AI opens the address to copy and
// one line. No other app is named: Gemini needs registration by request, and Grok's and Le Chat's
// custom connectors are unproven with the connector's sign-in. Setup shows the ways as two big
// buttons; Your AI as rows, offering only the named apps not connected yet.

import { useState } from 'react'

import { CONNECTOR } from '../config.ts'
import { connectedTo } from '../flows/ai-apps.ts'
import { Icon } from '../icons.tsx'
import type { AiApp } from '../session.ts'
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

/** What to do in Claude once its dialog is open: two numbered lines, shown here once Add to Claude is pressed. */
export function ClaudeNext() {
  return (
    <ol className="claude-next" aria-label="In Claude">
      <li>
        <span aria-hidden>1</span>
        <span>In Claude, press Add.</span>
      </li>
      <li>
        <span aria-hidden>2</span>
        <span>Then press Connect: you'll come back here to pick your profiles.</span>
      </li>
    </ol>
  )
}

/** Setup's ways, in this order: Claude's link and ChatGPT's steps, two big buttons, and Another AI, quietly. */
export function Ways() {
  const [pressed, setPressed] = useState(false)
  const base = baseOf(true)
  return (
    <>
      <div className="two-up">
        <a className="btn" href={CLAUDE_ADD} target="_blank" rel="noopener noreferrer" onClick={() => setPressed(true)}>
          Add to Claude
          <Icon name="arrow-up-right" size={18} />
        </a>
        <Link className="btn" to={`${base}/chatgpt`}>
          Add to ChatGPT
        </Link>
      </div>
      {pressed && <ClaudeNext />}
      <Link className="text-link" to={`${base}/other`}>
        Another AI
      </Link>
    </>
  )
}

/** Your AI's ways, as rows: Add to Claude and Add to ChatGPT only where that app is not connected, then Another AI. */
export function WayRows({ ai }: { ai: AiApp[] | null }) {
  const [pressed, setPressed] = useState(false)
  const base = baseOf(false)
  const claude = !connectedTo(ai, 'Claude')
  return (
    <>
      <ul className="rows card ways">
        {claude && (
          <li>
            <a className="row link" href={CLAUDE_ADD} target="_blank" rel="noopener noreferrer" onClick={() => setPressed(true)}>
              <strong>Add to Claude</strong>
              <Icon name="arrow-up-right" size={18} />
            </a>
          </li>
        )}
        {!connectedTo(ai, 'ChatGPT') && (
          <li>
            <Link className="row link" to={`${base}/chatgpt`}>
              <strong>Add to ChatGPT</strong>
              <Icon name="caret-right" size={18} />
            </Link>
          </li>
        )}
        <li>
          <Link className="row link" to={`${base}/other`}>
            <strong>Another AI</strong>
            <Icon name="caret-right" size={18} />
          </Link>
        </li>
      </ul>
      {claude && pressed && <ClaudeNext />}
    </>
  )
}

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

/** Another AI: the address to copy and one line. */
function AnotherAi({ setup }: { setup: boolean }) {
  return (
    <main className="page another-ai">
      <Top title="Another AI" back={baseOf(setup)} />
      <CopyBox text={CONNECTOR} shown={shownAddress} label="Copy the address" />
      <p className="soft">This is Forest's address for AI apps. In your AI's settings, add a new connector with it.</p>
    </main>
  )
}
