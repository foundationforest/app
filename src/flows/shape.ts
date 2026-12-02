// A profile entry's shape (the standard's folders/README.md, The profile entry): it states its
// profile's label in one field, `label`, exactly as the keys' recipe took it, as the reference app
// writes it (services' mcp/test/app.ts, `addProfile`), and holds no pay address: no app pays yet,
// and each profile's comes from the seed and its label at any time, so it is written when payments
// are live. A profile entry this app wrote before held `market` and `role` in its label's place, and
// `pay`; every one it writes again is put in shape (profile-entry.ts), and each still in the old shape
// is written again after an unlock (../trust.ts).
//
// A reader takes a profile entry with no `label` as stating none: a market profile's is
// `<market>/<role>`, People's `people`, one word.

import type { Body } from '@foundationforest/folders'

/** What a profile entry held before it stated its label in one field, and a pay address: none is in one this app writes. */
const OLD = ['market', 'role', 'pay']

/** `body` as the app writes a profile entry of `label`: its label in `label`, no `market`, `role` or `pay`, its other fields as they were. */
export function shaped(body: Body, label: string): Body {
  const { label: _, ...rest } = body
  for (const key of OLD) delete rest[key]
  return { label, ...rest }
}

/** Whether a profile entry of `label` is not in shape: it states another label, or none, or holds `market`, `role` or `pay`. */
export const outOfShape = (body: Body, label: string): boolean => body.label !== label || OLD.some((key) => key in body)

/** The market and role a profile entry states, its `label`'s two halves; null with no label, or one that is no market profile's (People's). */
export function pairIn(body: Body | null | undefined): { market: string; role: string } | null {
  const [market, role, ...more] = typeof body?.label === 'string' ? body.label.split('/') : []
  return market && role && more.length === 0 ? { market, role } : null
}
