// Paying a host with pieces, as host-next takes them (services' host-next README, Money): a knock with
// one piece in its request's `forest-payment` header, `piece <piece>`; an item from its conversation's
// balance, which pieces fill by POST /credits/spend. Pieces are the credits part's to make; the caller
// passes them in, by host, since a piece spends only at the host that sold it. Every host is taken to
// charge as host-next does (README, Limits).
//
// A piece leaves the lists given only when a host took what it paid for, so whatever a step ends
// with, an error among them, what stays in the lists is the caller's to keep.

import type { Reach } from './send.ts'

/** Pieces by host origin, each in base64url, as host-next sells them: one spends only where it was sold. */
export type Pieces = { [host: string]: string[] }

/** Too few pieces were given: how many more each host needs. Nothing was sent. */
export class NeedsPieces extends Error {
  readonly missing: { [host: string]: number }
  constructor(missing: { [host: string]: number }) {
    super(`More pieces are needed: ${Object.entries(missing).map(([host, n]) => `${n} at ${host}`).join(', ')}.`)
    this.name = 'NeedsPieces'
    this.missing = missing
  }
}

/** Throws NeedsPieces unless `pieces` holds one for each host in `hosts`, a host named twice needing two. */
export function enough(pieces: Pieces, hosts: readonly string[]): void {
  const needed = new Map<string, number>()
  for (const host of hosts) needed.set(host, (needed.get(host) ?? 0) + 1)
  const missing = Object.fromEntries([...needed].map(([host, n]) => [host, n - (pieces[host]?.length ?? 0)]).filter(([, n]) => (n as number) > 0))
  if (Object.keys(missing).length) throw new NeedsPieces(missing)
}

/**
 * One of `host`'s pieces, out of the list, for `pay`, which says whether the host took what it paid
 * for: when it did not, or `pay` throws, the piece goes back.
 */
export async function withPiece<T>(pieces: Pieces, host: string, pay: (piece: string) => Promise<{ took: boolean; value: T }>): Promise<T> {
  const piece = pieces[host]?.shift()
  if (piece === undefined) throw new NeedsPieces({ [host]: 1 })
  let took = false
  try {
    const paid = await pay(piece)
    took = paid.took
    return paid.value
  } finally {
    if (!took) pieces[host]!.unshift(piece)
  }
}

/** The `forest-payment` header that pays for one knock with `piece`. */
export const knockPayment = (piece: string): string => `piece ${piece}`

/** One of `host`'s pieces spent into the balance of the conversation at `address` there. Throws, with the host's code, where it is not taken. */
export async function fillConversation(pieces: Pieces, host: string, address: string, reach: Reach): Promise<void> {
  await withPiece(pieces, host, async (piece) => {
    const res = await (reach.fetch ?? fetch)(`${host}/credits/spend`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ conversation: address, pieces: [piece] }) })
    const said = (await res.json().catch(() => ({}))) as { error?: string; detail?: string }
    if (!res.ok) throw new Error(`${host} took no piece for the conversation: ${said.error ?? res.status}${said.detail ? `, ${said.detail}` : ''}`)
    return { took: true, value: undefined }
  })
}
