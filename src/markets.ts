// The markets, from their files as the build hands them over (build/markets.ts), through the markets'
// browser entry, which takes them as data and runs no eval: the directory, the shared lists, each
// market file, checkEntry, ask, match and read. As the app shows them: each market and role a pair,
// in the market's own words, "Tutoring tutor", no symbol between (on screen, the market in bold and
// the role muted: Named, in ui.tsx); every market with its roles, its summary and whether it is
// beta, as New profile lists them; the fields each kind of entry asks a role, in order, with the
// market's own words for them (ask); the other side of a market; and whether the directory lists a
// profile's market, since a profile in a market that is gone is forgotten by the device.

import {
  type Asked,
  type ConnectMessage,
  type DateValue,
  type Field,
  type Kind as Kinds,
  type Market,
  type Markets,
  type PlaceValue,
  type PriceValue,
  type Role,
  type Start,
  type Tap,
  type Weekday,
  CONNECT_BODY,
  HANDSHAKE,
  PEOPLE,
  TAP_BODY,
  WEEKDAYS,
  checkConnect,
  labelOf,
  loadMarkets,
  previewOf,
} from '@foundationforest/markets/browser'
import files from 'virtual:markets'

export type { Asked, DateValue, Field, Market, PlaceValue, PriceValue, Start, Weekday }
export { WEEKDAYS }
/** People's label, `people`: one word, in no market, where a person connects with the people they know (people-connect.ts) and their trust is proved (trust.ts). Never a market's label, so never `listed`: the device keeps it out of its profiles. */
export { PEOPLE }
/** A handshake, the markets' own: two taps, one each way between two market profiles that dealt, each a message whose body is TAP_BODY alone; a review or a report carries one under HANDSHAKE (handshakes.ts). */
export { HANDSHAKE, TAP_BODY, type Tap }
/** A connect message, the markets' own: from one People profile to another, its body CONNECT_BODY with a name or a name proof if wanted, checked by checkConnect as far as needs no signature (people-connect.ts). */
export { CONNECT_BODY, checkConnect, type ConnectMessage }

/** The kinds of entry the app writes and shows: the markets' own, but a connection, which People holds and the app has no screen for. */
export type Kind = Exclude<Kinds, 'connection'>
/** The listing fields that matter first, as the pieces page's market file says: the markets' own. */
export { previewOf }

export const markets = loadMarkets(files)

/** The kinds of entry, each at `<kind>/<id>` in a profile's folder: listings, then reviews, vouches and reports. */
export const KINDS: Kind[] = ['listing', 'review', 'vouch', 'report']

/** One market and role: the label a profile of it has, and how the app names it. `offers` when the role's listings are offers; `listings`, its role's, none for a label the directory no longer lists. */
export type Pair = { label: string; market: string; role: string; words: string; offers: boolean; listings?: Role['listings'] }

/** A market's name in words: `home-cleaning` is Home cleaning. */
export const marketWords = (name: string) => {
  const words = name.replaceAll('-', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Every market and role in the directory, in its order. */
export const pairs: Pair[] = markets.directory.markets.flatMap((m) =>
  m.roles.map((r) => ({ label: `${m.name}/${r.role}`, market: m.name, role: r.role, words: `${marketWords(m.name)} ${r.role}`, offers: r.listings === 'offers', listings: r.listings })),
)

/** A role as a title says it, its hyphens as spaces and a capital first: Player, Developer. */
export const roleWords = (role: string) => {
  const words = role.replaceAll('-', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * A market as New profile lists it: its name, its words (its whole name, as its tile shows it), its
 * roles, and whether it is beta (the pieces page's Status), else live; and its summary, the one line
 * its file gives for where someone picks a market, for its page.
 */
export type MarketRoles = { market: string; words: string; summary: string; roles: Pair[]; beta: boolean }

/** The markets in a directory, in its order, each with every role: live and beta alike. */
export const listOf = (directory: Markets['directory']): MarketRoles[] =>
  directory.markets.map((m) => ({
    market: m.name,
    words: marketWords(m.name),
    summary: m.summary,
    roles: pairs.filter((p) => p.market === m.name),
    beta: m.status === 'beta',
  }))

/** Every market in the directory, in its order, each with every role. */
export const marketList: MarketRoles[] = listOf(markets.directory)

/** Whether the directory lists the market of a profile of `label`. One it no longer lists (a test profile from the old markets) is forgotten by the device and shown nowhere: the device keeps no profile but in a listed market. */
export const listed = (label: string) => !!markets.market(pairOf(label).market)

/** The pair a label names; one the directory no longer lists is named from the label itself. */
export function pairOf(label: string): Pair {
  const found = pairs.find((p) => p.label === label)
  if (found) return found
  const [market = label, role = ''] = label.split('/')
  return { label, market, role, words: role ? `${marketWords(market)} ${role}` : marketWords(market), offers: false }
}

/**
 * The role on the other side of `role` in `market`: the other role where it has two or more (any
 * other), the same role where it has one (a match of two players). Undefined when the market or the
 * role is not in the directory.
 */
export function otherSide(market: string, role: string): string[] {
  const roles = markets.market(market)?.roles.map((r) => r.role) ?? []
  if (!roles.includes(role)) return []
  return roles.length === 1 ? roles : roles.filter((r) => r !== role)
}

/** A role's listing, in its market's word for it: an offer or a request. */
export const LISTING_WORDS = { offers: 'Offer', requests: 'Request' } as const

/** A listing's word for a profile of `label`: its role's, or Listing for a role the directory no longer lists. */
const listingWord = (label: string) => {
  const { listings } = pairOf(label)
  return listings ? LISTING_WORDS[listings] : 'Listing'
}

/** A role's listings in its word, `n` of them: 3 offers, 1 request. */
export const listingCount = (n: number, label: string) => `${n} ${listingWord(label).toLowerCase()}${n === 1 ? '' : 's'}`

/** A role's listings as a heading, in its word: Your offers, Your requests. */
export const yourListings = (label: string) => `Your ${listingWord(label).toLowerCase()}s`

/** A kind's name on screen, for a profile of `label`. */
export function kindWords(kind: Kind, label: string): string {
  if (kind === 'listing') return listingWord(label)
  return kind.charAt(0).toUpperCase() + kind.slice(1)
}

/**
 * The fields a `kind` entry by a `role` profile asks in `market`, in the order a form asks them, each
 * with its piece, its rules and the market's words for it (the markets' `ask`): a listing's, its
 * market's fields for its role and contact, which every listing may hold; a review's, the shared
 * ones and the market's own, those for the role of the profile it is about (`aboutRole`), all of
 * them while that is not known; a vouch's and a report's, the shared ones.
 */
export const askOf = (market: string, role: string, kind: Kind = 'listing', aboutRole?: string): Asked[] => markets.ask(market, role, kind, aboutRole)

/** A choice's value as it reads, by the field's own words for it, else its shared list's, else in words: `xl` is XL, `es` Spanish. */
export const choiceWords = (field: Field, value: string, first = true) => labelOf(field, value, markets.lists, first)

/** The person's profiles in the order the app lists them: those whose role offers first, then by their words. */
export const offersFirst = <P extends { label: string }>(list: P[]): Array<P & { pair: Pair }> =>
  list.map((p) => ({ ...p, pair: pairOf(p.label) })).sort((a, b) => Number(b.pair.offers) - Number(a.pair.offers) || a.pair.words.localeCompare(b.pair.words))
