// The AI app's code handed back once it is connected (screens/flows/hand-back.ts): its own address
// opened in a new tab and this tab home, so no tab is left on a blank page; where the browser opens
// no new tab, the address in this tab, as before, so the AI app's sign-in still finishes.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { handBack } from '../screens/flows/hand-back.ts'

const BACK = 'https://claude.ai/api/mcp/auth_callback?code=c0de&state=s7a7e'

test('a new tab opened: the AI app\'s address, with its code whole, opens there, and this tab goes home', () => {
  const did: string[] = []
  const how = handBack(BACK, { open: (url) => (did.push(`open ${url}`), {}), assign: (url) => did.push(`assign ${url}`), home: () => did.push('home') })
  assert.equal(how, 'new tab')
  assert.deepEqual(did, [`open ${BACK}`, 'home'])
})

test('no new tab (a pop-up blocker answers null, or throws): the address opens in this tab, and nothing goes home', () => {
  for (const open of [() => null, () => undefined, () => { throw new Error('blocked') }]) {
    const did: string[] = []
    const how = handBack(BACK, { open, assign: (url) => did.push(`assign ${url}`), home: () => did.push('home') })
    assert.equal(how, 'here')
    assert.deepEqual(did, [`assign ${BACK}`])
  }
})
