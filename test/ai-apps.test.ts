// Which AI apps are connected, as Connect your AI and Your AI read the device's list
// (screens/flows/ai-apps.ts): the words setup shows once one connects, and which of the two named
// ways Your AI still offers.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { connectedTo, connectedWords } from '../screens/flows/ai-apps.ts'

const app = (name: string, ending = false) => ({ id: name, name, profiles: 1, ending })

test('none connected, or the list never read: no words, and both named ways offered', () => {
  for (const ai of [null, []]) {
    assert.equal(connectedWords(ai), null)
    assert.equal(connectedTo(ai, 'Claude'), false)
    assert.equal(connectedTo(ai, 'ChatGPT'), false)
  }
})

test('Claude connected: "Claude is connected", and only ChatGPT still offered; its name read whole, so Claude Code is not Claude', () => {
  const ai = [app('Claude')]
  assert.equal(connectedWords(ai), 'Claude is connected')
  assert.equal(connectedTo(ai, 'Claude'), true)
  assert.equal(connectedTo(ai, 'ChatGPT'), false)
  assert.equal(connectedTo([app('Claude Code')], 'Claude'), false)
})

test('two or three connected: one line naming each once; one ending counts as none', () => {
  assert.equal(connectedWords([app('Claude'), app('ChatGPT')]), 'Claude and ChatGPT are connected')
  assert.equal(connectedWords([app('Claude'), app('ChatGPT'), app('Claude'), app('Stand-in AI')]), 'Claude, ChatGPT and Stand-in AI are connected')
  assert.equal(connectedWords([app('Claude', true)]), null)
  assert.equal(connectedTo([app('ChatGPT', true)], 'ChatGPT'), false)
})
