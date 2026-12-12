// Paying a host with pieces, as host-next takes them (services' host-next README, Money): a knock with
// one piece in its request's `forest-payment` header, `piece <piece>`; an item from its conversation's
// balance, which pieces fill by POST /credits/spend. Pieces are the credits part's to make; the caller
// passes them in, by host, since a piece spends only at the host that sold it. Every host is taken to
// charge as host-next does (README, Limits).
//
// The lists given are the caller's, and change in place: a piece leaves its list when a host took
// what it paid for, or refused it as a piece (spent before, or not one it sold), which no host will
// take again; then the next one is tried. Any other way a step ends, an error among them, its piece
// stays in the list.

import type { Reach } from './send.ts'

/** Pieces by host origin, each in base64url, as host-next sells them: one spends only where it was sold. */
export type Pieces = { [host: string]: string[] }

/** Too few pieces were given: how many more each host needs. */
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

/** What became of a piece: the host took what it paid for, refused the piece itself, or neither, and the piece stays. */
export type Paid<T> = { piece: 'taken' | 'refused' | 'kept'; value: T }

/**
 * One of `host`'s pieces, out of the list, for `pay`: taken, it stays out; refused as a piece, it
 * stays out and the next one goes; kept, or when `pay` throws, it goes back. NeedsPieces once none
 * is left.
 */
export async function withPiece<T>(pieces: Pieces, host: string, pay: (piece: string) => Promise<Paid<T>>): Promise<T> {
  for (;;) {
    const list = pieces[host]
    const piece = list?.shift()
    if (piece === undefined) throw new NeedsPieces({ [host]: 1 })
    let paid: Paid<T>
    try {
      paid = await pay(piece)
    } catch (err) {
      list!.unshift(piece)
      throw err
    }
    if (paid.piece === 'kept') list!.unshift(piece)
    if (paid.piece !== 'refused') return paid.value
  }
}

/** The `forest-payment` header that pays for one knock with `piece`. */
export const knockPayment = (piece: string): string => `piece ${piece}`

/** Whether host-next refused a knock for its piece: spent before, or not one it sold. */
export const pieceRefused = (message: string | undefined): boolean => /^its piece (was spent|is not one this host sold)/.test(message ?? '')

/** One of `host`'s pieces spent into the balance of the conversation at `address` there. Throws, with the host's code, where none is taken. */
export async function fillConversation(pieces: Pieces, host: string, address: string, reach: Reach): Promise<void> {
  await withPiece(pieces, host, async (piece) => {
    const res = await (reach.fetch ?? fetch)(`${host}/credits/spend`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ conversation: address, pieces: [piece] }) })
    const said = (await res.json().catch(() => ({}))) as { error?: string; detail?: string }
    if (res.ok) return { piece: 'taken', value: undefined }
    // A piece spent before, or one this host did not sell, is never taken: the next one goes.
    if (said.error === 'spent' || said.error === 'piece') return { piece: 'refused', value: undefined }
    throw new Error(`${host} took no piece for the conversation: ${said.error ?? res.status}${said.detail ? `, ${said.detail}` : ''}`)
  })
}
