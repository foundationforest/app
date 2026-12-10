// The 24 words (inside/words.ts): the standard's, so the seed 00 01 … 1f spells what the standard's
// own vectors say, and any seed comes back from its words; case and spacing are forgiven, a wrong
// word is not.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { WORD_COUNT, seedOfWords, wordsOf } from '../inside/words.ts'

const SEED = Uint8Array.from({ length: 32 }, (_, i) => i)
const WORDS = 'abandon amount liar amount expire adjust cage candy arch gather drum bullet absurd math era live bid rhythm alien crouch range attend journey unaware'

test('the seed 00 01 … 1f spells the words the standard pins', () => {
  assert.equal(WORD_COUNT, 24)
  assert.equal(wordsOf(SEED).join(' '), WORDS)
})

test('any seed comes back from its words', () => {
  for (let i = 0; i < 20; i++) {
    const seed = crypto.getRandomValues(new Uint8Array(32))
    const words = wordsOf(seed)
    assert.equal(words.length, 24)
    assert.deepEqual(seedOfWords(words.join(' ')), seed)
  }
})

test('case and spacing are forgiven; a wrong word, a missing one or a swap is not', () => {
  assert.deepEqual(seedOfWords(`  ${WORDS.toUpperCase().replaceAll(' ', '\n  ')} `), SEED)
  const words = WORDS.split(' ')
  assert.throws(() => seedOfWords(words.slice(1).join(' ')))
  assert.throws(() => seedOfWords([...words.slice(0, 23), 'zebra'].join(' ')))
  assert.throws(() => seedOfWords([words[1], words[0], ...words.slice(2)].join(' ')))
})
