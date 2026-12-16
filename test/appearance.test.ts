// The appearance kept on a device (inside/appearance.ts): one read, one write, and the device's own
// way wherever nothing usable is kept.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { APPEARANCE_AT, type Shelf, keepAppearance, readAppearance } from '../inside/appearance.ts'

const shelf = (): Shelf & { kept: Map<string, string> } => {
  const kept = new Map<string, string>()
  return { kept, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) }
}

test('the device’s own way until a choice is kept, then the choice; choosing the device’s own keeps nothing', () => {
  const s = shelf()
  assert.equal(readAppearance(s), 'device')
  keepAppearance('night', s)
  assert.equal(readAppearance(s), 'night')
  assert.equal(s.kept.get(APPEARANCE_AT), 'night')
  keepAppearance('paper', s)
  assert.equal(readAppearance(s), 'paper')
  keepAppearance('device', s)
  assert.equal(readAppearance(s), 'device')
  assert.equal(s.kept.size, 0)
})

test('what is kept but is no choice, storage that throws, and no storage all read as the device’s own', () => {
  const s = shelf()
  s.kept.set(APPEARANCE_AT, 'dark')
  assert.equal(readAppearance(s), 'device')
  const throwing: Shelf = { getItem: () => { throw new Error('blocked') }, setItem: () => {}, removeItem: () => {} }
  assert.equal(readAppearance(throwing), 'device')
  assert.equal(readAppearance(undefined), 'device')
})

test('keeping something that is no choice, or with no storage, throws and keeps nothing', () => {
  const s = shelf()
  assert.throws(() => keepAppearance('dark' as never, s))
  assert.equal(s.kept.size, 0)
  assert.throws(() => keepAppearance('night', undefined))
})

test('the page’s first script sets the kept choice before the first paint, by the same name, and nothing else', async () => {
  const { readFile } = await import('node:fs/promises')
  const { runInNewContext } = await import('node:vm')
  const script = await readFile(new URL('../test-page/public/appearance.js', import.meta.url), 'utf8')
  const run = (kept: string | null, broken = false) => {
    const root = { dataset: {} as Record<string, string> }
    const localStorage = { getItem: (k: string) => (broken ? (() => { throw new Error('blocked') })() : k === APPEARANCE_AT ? kept : null) }
    runInNewContext(script, { localStorage, document: { documentElement: root } })
    return root.dataset.mode
  }
  assert.equal(run('night'), 'night')
  assert.equal(run('paper'), 'paper')
  assert.equal(run(null), undefined)
  assert.equal(run('dark'), undefined)
  assert.equal(run('night', true), undefined)
})
