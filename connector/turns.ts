// Calls of one connection take turns, whole: a call on a row waits for the one before it on that row
// to end, whatever it came to. So two calls at once never act on the same old state of the row, and a
// mark one moved is never written back older by the other. Calls of different connections do not wait
// for each other. One process holds the table, so turns kept in its memory are all there are.

/** Each row's last call queued, ended or not. */
const last = new Map<string, Promise<unknown>>()

/** `call` in its turn on the row `id`: after every call on that row queued before it. */
export function inTurnOf<T>(id: string, call: () => Promise<T>): Promise<T> {
  const turn = (last.get(id) ?? Promise.resolve()).then(call, call)
  const ended = turn.then(
    () => undefined,
    () => undefined,
  )
  last.set(id, ended)
  // Forgotten once ended, unless another call queued after it.
  void ended.then(() => {
    if (last.get(id) === ended) last.delete(id)
  })
  return turn
}
