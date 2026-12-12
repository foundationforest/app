// The passkeys this device used here, each one's id and kind, which are not secret: asking names
// them, and making excludes them; one that answers with no secret is forgotten. The test page and the
// connect page keep the one list.

import { KINDS, type Known } from '../inside/index.ts'

/** Where this device keeps the passkeys used here: each one's id and kind. */
const KNOWN = 'forest-test/passkeys'

/** The passkeys used here. A bare id, kept before passkeys had kinds, is left out: its passkey is refused anyway. */
export function known(): Known[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KNOWN) ?? '[]')
    const isKnown = (k: unknown): k is Known => typeof (k as Known)?.id === 'string' && KINDS.includes((k as Known).kind)
    return Array.isArray(list) ? list.filter(isKnown).map(({ id, kind }) => ({ id, kind })) : []
  } catch {
    return []
  }
}

export function remember(k: Known) {
  const list = known()
  if (!list.some((had) => had.id === k.id)) localStorage.setItem(KNOWN, JSON.stringify([...list, { id: k.id, kind: k.kind }]))
}

/** A passkey no longer asked for by its id: one that answered and gave no secret. */
export function forget(id: string) {
  const list = known()
  if (list.some((had) => had.id === id)) localStorage.setItem(KNOWN, JSON.stringify(list.filter((had) => had.id !== id)))
}
