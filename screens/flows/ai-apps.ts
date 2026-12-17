// Which AI apps are connected, as the device remembers them (session.ts), for Connect your AI and
// Your AI: whether one is connected at all, its words for the screen, and which of the two named ways
// is still to offer. Claude and ChatGPT are known by the name their own client documents give
// (`client_name`, "Claude" and "ChatGPT"; connector/README.md). Anyone can take a name, so it only
// decides which buttons show, never what an AI app may do.

import type { AiApp } from '../session.ts'

/** The two AI apps with a way of their own. */
export type Named = 'Claude' | 'ChatGPT'

/** The AI apps connected and not ending. */
export const live = (ai: AiApp[] | null): AiApp[] => (ai ?? []).filter((a) => !a.ending)

/** Whether `app` is among the AI apps connected. */
export const connectedTo = (ai: AiApp[] | null, app: Named): boolean => live(ai).some((a) => a.name.trim().toLowerCase() === app.toLowerCase())

/** "Claude is connected", "Claude and ChatGPT are connected"; null where none is. */
export function connectedWords(ai: AiApp[] | null): string | null {
  const names = [...new Set(live(ai).map((a) => a.name))]
  if (!names.length) return null
  if (names.length === 1) return `${names[0]} is connected`
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} are connected`
}
