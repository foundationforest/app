// How an index failed to give what was asked: it did not answer, or not as an index does
// (IndexNotAnswered), or it refused what was asked, in its own words (IndexRefused). Kept apart from
// what reads its lists (index-lists.ts), so code that only reads a profile from an index, as the
// connector does, loads none of the lists' code.

/** The index did not answer, or not as an index does: why. */
export class IndexNotAnswered extends Error {
  constructor(why: string) {
    super(`The index did not answer: ${why}.`)
    this.name = 'IndexNotAnswered'
  }
}

/** The index refused what was asked, as a cursor it does not take: in its own words. */
export class IndexRefused extends Error {
  readonly why: string
  constructor(why: string) {
    super(`The index refused this: ${why}.`)
    this.name = 'IndexRefused'
    this.why = why
  }
}
