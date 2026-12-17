// The person's profiles: the list of started folders read with the seed, and a market profile
// started with its verification proofs, paid from the stock of pieces the Profiles folder's credits
// buy, then added to that list so every device finds it, and, where morning emails are on, given its
// push address. A profile is never created or deleted: its folder is started and closed.
// The markets and their words are the shapes' own (format/files.json).

import { type Keeper, NeedsPieces, readStarted, refillStock, startMarketProfile, writeStarted } from '../../inside/index.ts'
import { shapes } from '../../inside/markets.ts'
import { keeperOf } from '../../test-page/credits.ts'
import { mark } from '../../test-page/mark.ts'
import { SETUPS } from '../../test-page/setups.ts'
import { HOST, HOSTS } from '../config.ts'
import { Said } from '../said.ts'
import { giveAddresses } from './notify.ts'
import { change } from '../session.ts'

/** The People profile's label: no market. */
export const PEOPLE = 'people'

/** A market as the screens show it. */
export type Market = { name: string; words: string; summary: string; icon: string; roles: { role: string; label: string; offers: boolean }[] }

/** A name in words: `home-cleaning` is Home cleaning. */
export const words = (name: string) => {
  const w = name.replaceAll('-', ' ')
  return w.charAt(0).toUpperCase() + w.slice(1)
}

export const markets: Market[] = shapes.directory.markets.map((m) => ({
  name: m.name,
  words: words(m.name),
  summary: m.summary,
  icon: m.icon ?? 'tag',
  roles: m.roles.map((r) => ({ role: r.role, label: `${m.name}/${r.role}`, offers: r.listings === 'offers' })),
}))

/**
 * The markets a person can start a profile in, by name: the list setup's first profiles and New
 * profile show, in the shapes' order. The test network shows these 8 of the shapes' 12; the list
 * widens when the shapes chat says so. A profile started in another market still shows everywhere,
 * in its colour (colours.ts).
 */
export const SHOWN_MARKETS: readonly string[] = ['goods-selling', 'home-repair', 'language-exchange', 'software-development', 'sports-coaching', 'stays-work', 'tours', 'tutoring']

/** The markets a person picks from, as the screens show them. */
export const pickable: Market[] = markets.filter((m) => SHOWN_MARKETS.includes(m.name))

/** A profile's label in words and its market: `tutoring/tutor` is Tutoring, Tutor. */
export function named(label: string): { market: string; role: string; icon: string; offers: boolean } {
  if (label === PEOPLE) return { market: 'People', role: 'Your people', icon: 'people', offers: false }
  const [market = label, role = ''] = label.split('/')
  const m = markets.find((x) => x.name === market)
  return { market: words(market), role: words(role), icon: m?.icon ?? 'tag', offers: m?.roles.find((r) => r.role === role)?.offers ?? false }
}

/**
 * The profiles a person sees, of the labels started: their market profiles. People is no market, so
 * no screen lists it. What the app does with People underneath, its proof on the index's reports list
 * made and renewed (flows/trust.ts), reads the list of started folders itself, never this.
 */
export const marketLabels = (labels: readonly string[]): string[] => labels.filter((l) => l !== '' && l !== PEOPLE)

/** The market profiles started, read with the seed and remembered for the next visit. */
export async function readProfiles(seed: Uint8Array): Promise<string[]> {
  const { folders } = await readStarted(seed, HOSTS)
  const labels = marketLabels(folders.map((f) => f.label))
  change({ profiles: labels })
  return labels
}

/** The credits kept on this device for `seed`. */
export const keeper = (seed: Uint8Array): Promise<Keeper> => keeperOf(seed)

/** Start the profile `label`: the stock refilled where it can be, the folder started, then listed. */
export async function startProfile(seed: Uint8Array, label: string): Promise<string[]> {
  const k = await keeper(seed)
  try {
    await refillStock(seed, k, HOST)
  } catch {
    // A refill that fails leaves the stock as it was: the start says if it is short.
  }
  try {
    // Its verification proofs go in its start; any it could not make come with its first proof on
    // the index's lists (inside/README.md, Proofs).
    await startMarketProfile(seed, k, label, HOSTS, { setup: SETUPS.verification, mark, profiles: HOSTS })
  } catch (err) {
    if (err instanceof NeedsPieces) throw new Said('You need more credits to start this profile.')
    throw err
  }
  const { folders } = await writeStarted(seed, [{ label, hosts: [...HOSTS] }], HOSTS)
  const labels = marketLabels(folders.map((f) => f.label))
  change({ profiles: labels })
  // With morning emails on, its push address: one that fails now is given when Morning emails opens.
  await giveAddresses(seed, folders).catch(() => undefined)
  return labels
}
