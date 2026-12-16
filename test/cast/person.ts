// A test person brought in, as the story's strangers are and as the app does it, each step skipped
// where it is already done, so a second run finishes what is missing and doubles nothing: the face
// check at the test verifier, under the person's id as their face's name, its gift redeemed, the
// Profiles folder started and the signature kept there; the stock bought from the gift; each market
// profile started with its verification proof in its start; the profiles listed in the Profiles
// folder; and the person's listings, each checked against its shape and written at the path its id
// fixes, only where it is not there yet.

import * as keys from '@foundationforest/keys'

import { AlreadyStarted, NotStarted, finishFaceCheck, keepSignatures, keptSignatures, openFaceCheck, readListings, redeemGift, refillStock, startFolder, startMarketProfile, writeListing, writeStarted } from '../../inside/index.ts'
import { shapes } from '../../inside/markets.ts'
import type { Live } from './live.ts'
import { type Person, written } from './recipe.ts'

/** What bringing a person in did, for the log. */
export type Brought = { checked: boolean; started: string[]; listed: number }

/** `person` brought in at the live host: see the head of this file. */
export async function bringIn(live: Live, person: Person): Promise<Brought> {
  const { host } = live
  const offer = live.offer!
  const seed = await live.seedOf(person.id)
  const keeper = live.keeperOf(person.id)
  const brought: Brought = { checked: false, started: [], listed: 0 }

  if (!(await keptSignatures(seed, [host])).some((k) => k.signature.key === offer.face.key)) {
    const { check } = await openFaceCheck(seed, offer)
    live.verifier!.face(check.sessionId, person.id)
    const done = await finishFaceCheck(seed, offer, check)
    if (!done.gift) throw new Error('The face check gave no gift of credits.')
    await redeemGift(seed, done.gift as { host: string; ticket: string; salt: string }, [host])
    await startFolder(await keys.mainKey(seed, ''), '', { hosts: [host] }).catch((err: unknown) => {
      if (!(err instanceof AlreadyStarted)) throw err
    })
    await keepSignatures(seed, offer, [done.signature], [host])
    brought.checked = true
  }
  await refillStock(seed, keeper, host)

  for (const label of person.labels) {
    // A started folder is read, not started again: a start proves before it finds the folder there.
    const have = await readListings(seed, label, [host]).catch((err: unknown) => {
      if (err instanceof NotStarted) return null
      throw err
    })
    if (!have) {
      const started = await startMarketProfile(seed, keeper, label, [host], live.proving)
      if (started.owed !== null || !started.proofs.includes(offer.face.key)) throw new Error(`${label} started without its proof: ${started.owed}`)
      brought.started.push(label)
    }
    const there = new Set((have?.listings ?? []).map((l) => l.id))
    for (const listing of person.listings.filter((l) => l.label === label && !there.has(l.id))) {
      const { body, files, names } = written(listing)
      const wrong = shapes.checkEntry(label, 'listing', body, names)
      if (wrong) throw new Error(`${person.id}'s listing does not fit ${label}: ${wrong}`)
      await writeListing(seed, keeper, label, listing.id, { body, files }, [host])
      brought.listed++
    }
  }
  await writeStarted(seed, person.labels.map((label) => ({ label, hosts: [host] })), [host])
  return brought
}
