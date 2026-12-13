// The caller's pieces: which one goes next, and dropping one no host will take. Pieces are the credits
// part's to make; the caller passes them in, by host, since a piece spends only at the host that sold
// it. Paying with one is the host's own client's (host/client.ts): `spendInto` a balance, and
// `knockPayment` beside a knock.
//
// The lists given are the caller's, and change in place: a piece leaves its list when a host took
// what it paid for, or refused it as a piece (spent before, or not one it sold), which no host will
// take again; then the next one is tried. Any other way a step ends, an error among them, its piece
// stays in the list.

/** Pieces by host origin, each in base64url, as the host sells them: one spends only where it was sold. */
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

/**
 * `step` given copies of the kept lists, by host, to spend from as the functions that take pieces
 * do. When it ends, however it ends, `takeOut` gets the pieces that left them, by host, those a host
 * took or refused, and nothing when none did: the keeper takes out only those, from what it keeps by
 * then, so what another step kept meanwhile stays.
 */
export async function spending<T>(kept: Pieces, step: (pieces: Pieces) => Promise<T>, takeOut: (taken: Pieces) => Promise<unknown>): Promise<T> {
  const pieces: Pieces = Object.fromEntries(Object.entries(kept).map(([host, list]) => [host, [...list]]))
  try {
    return await step(pieces)
  } finally {
    const taken = Object.entries(kept)
      .map(([host, list]) => {
        const left = new Set(pieces[host] ?? [])
        return [host, list.filter((p) => !left.has(p))] as const
      })
      .filter(([, out]) => out.length)
    if (taken.length) await takeOut(Object.fromEntries(taken))
  }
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
