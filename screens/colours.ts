// Each market's colour, and which side of it a profile shows. The shapes name no colours, so the app
// keeps the map: eight colours, one a market, from the design system's palette (look/tokens.css),
// for the eight markets the test network shows (flows/profiles.ts, SHOWN_MARKETS). A profile that
// offers is drawn deep with cream text, one that looks is drawn light with green text; a market whose
// roles all look (Language exchange's partner) is drawn deep, as the boards draw it.

import { PEOPLE, markets } from './flows/profiles.ts'

const COLOURS: { readonly [market: string]: string } = {
  tutoring: 'red',
  'home-repair': 'orange',
  'stays-work': 'gold',
  'sports-coaching': 'teal',
  tours: 'blue',
  'software-development': 'indigo',
  'goods-selling': 'purple',
  'language-exchange': 'pink',
}

const ALL = ['red', 'orange', 'gold', 'teal', 'blue', 'indigo', 'purple', 'pink']

/** The class that gives a market its colour: a market the map lacks gets one of the eight from its name, the same each time. */
export function colourOf(market: string): string {
  const known = COLOURS[market]
  if (known) return `m-${known}`
  let h = 0
  for (const c of market) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return `m-${ALL[h % ALL.length]}`
}

/** Whether `role` of `market` is drawn deep: it offers, or no role of its market does. */
export function isDeep(market: string, role: string): boolean {
  const m = markets.find((x) => x.name === market)
  if (!m) return true
  return (m.roles.find((r) => r.role === role)?.offers ?? false) || !m.roles.some((r) => r.offers)
}

/** The classes a profile is drawn with, by its label: its market's colour and its side. People has no market: it is drawn as a tile. */
export function paintOf(label: string): string {
  if (label === PEOPLE) return 'people'
  const [market = label, role = ''] = label.split('/')
  return `${colourOf(market)} ${isDeep(market, role) ? 'deep' : 'light'}`
}
