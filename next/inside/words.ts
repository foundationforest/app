// The 24 words: the seed's 32 bytes in BIP39's English words, with no PBKDF2 step after them (the
// standards' keys/, The seed). The running app writes the same words for the same seed, so words a
// person wrote down there open the same profiles here. What gives the words back their seed holds
// it as an unlock does (hold.ts).

import { WORD_COUNT, exportWords, importWords } from '@foundationforest/keys'

export { WORD_COUNT }

/** The seed as its 24 words, in order. */
export const wordsOf = (seed: Uint8Array): string[] => exportWords(seed).split(' ')

/** The seed the 24 words spell: case and spacing forgiven, a wrong word or order refused. */
export const seedOfWords = (text: string): Uint8Array => importWords(text)
