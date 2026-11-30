// A price's currency, as the form offers it: every currency this browser's Intl knows, by its code
// and its name in English (EUR, Euro), the one this device used last first; and which it opens on:
// the one this device used last (device.ts), else the currency of the device's own region, from the
// region its language names (es-MX is Mexico, MXN; es alone, Spain, EUR), else US dollars. Intl
// names no region's currency, so the table below does: each region by its ISO 3166 code, under the
// ISO 4217 currency it prices in.

/** Each currency, by its code, and the regions that price in it. */
const BY_CURRENCY: Record<string, string> = {
  EUR: 'AD AT AX BE BG BL CY DE EE ES FI FR GF GP GR HR IE IT LT LU LV MC ME MF MQ MT NL PM PT RE SI SK SM TF VA XK YT',
  USD: 'AS BQ EC FM GU IO MH MP PA PR PW SV TC TL UM US VG VI',
  XOF: 'BF BJ CI GW ML NE SN TG',
  XAF: 'CF CG CM GA GQ TD',
  XCD: 'AG AI DM GD KN LC MS VC',
  XPF: 'NC PF WF',
  XCG: 'CW SX',
  AUD: 'AU CC CX HM KI NF NR TV',
  NZD: 'CK NU NZ PN TK',
  GBP: 'GB GG GS IM JE',
  CHF: 'CH LI',
  NOK: 'BV NO SJ',
  DKK: 'DK FO GL',
  MAD: 'EH MA',
  ILS: 'IL PS',
  ZAR: 'ZA',
}

/** The regions that price in a currency of their own, each as `<region><currency>`. */
const ONE_EACH =
  'AEAED AFAFN ALALL AMAMD AOAOA ARARS AWAWG AZAZN BABAM BBBBD BDBDT BHBHD BIBIF BMBMD BNBND BOBOB BRBRL BSBSD BTBTN BWBWP BYBYN BZBZD ' +
  'CACAD CDCDF CLCLP CNCNY COCOP CRCRC CUCUP CVCVE CZCZK DJDJF DODOP DZDZD EGEGP ERERN ETETB FJFJD FKFKP GEGEL GHGHS GIGIP GMGMD GNGNF ' +
  'GTGTQ GYGYD HKHKD HNHNL HTHTG HUHUF IDIDR ININR IQIQD IRIRR ISISK JMJMD JOJOD JPJPY KEKES KGKGS KHKHR KMKMF KPKPW KRKRW KWKWD KYKYD ' +
  'KZKZT LALAK LBLBP LKLKR LRLRD LSLSL LYLYD MDMDL MGMGA MKMKD MMMMK MNMNT MOMOP MRMRU MUMUR MVMVR MWMWK MXMXN MYMYR MZMZN NANAD NGNGN ' +
  'NINIO NPNPR OMOMR PEPEN PGPGK PHPHP PKPKR PLPLN PYPYG QAQAR RORON RSRSD RURUB RWRWF SASAR SBSBD SCSCR SDSDG SESEK SGSGD SHSHP SLSLE ' +
  'SOSOS SRSRD SSSSP STSTN SYSYP SZSZL THTHB TJTJS TMTMT TNTND TOTOP TRTRY TTTTD TWTWD TZTZS UAUAH UGUGX UYUYU UZUZS VEVES VNVND VUVUV ' +
  'WSWST YEYER ZMZMW ZWZWG'

/** Each region's currency, by the region's code. */
const REGIONS: ReadonlyMap<string, string> = new Map([
  ...Object.entries(BY_CURRENCY).flatMap(([currency, regions]) => regions.split(' ').map((region) => [region, currency] as const)),
  ...ONE_EACH.split(' ').map((pair) => [pair.slice(0, 2), pair.slice(2)] as const),
])

/** What a price opens on when nothing else says. */
const FALLBACK = 'USD'

/** The currency a region prices in, by its ISO 3166 code; undefined for one the table doesn't hold. */
export const regionCurrency = (region: string | undefined): string | undefined => (region ? REGIONS.get(region.toUpperCase()) : undefined)

/** The region a language tag names, or the one it most likely means: es-MX is MX, es alone ES; undefined for none. */
export function regionOf(language: string): string | undefined {
  try {
    return new Intl.Locale(language).maximize().region
  } catch {
    return undefined
  }
}

/** The currency of the device's own region, from the first of its languages that names one, else undefined. */
export function deviceCurrency(languages: readonly string[] = globalThis.navigator?.languages ?? []): string | undefined {
  for (const language of languages) {
    const currency = regionCurrency(regionOf(language))
    if (currency) return currency
  }
  return undefined
}

/** Every currency this browser's Intl knows, by its code, A to Z. */
export function allCurrencies(): string[] {
  try {
    return [...Intl.supportedValuesOf('currency')].sort()
  } catch {
    return [...new Set([FALLBACK, ...REGIONS.values()])].sort()
  }
}

const names = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'currency' })
  } catch {
    return undefined
  }
})()

/** A currency's name in English, Euro for EUR; its code where Intl has none. */
export const currencyName = (code: string): string => names?.of(code) ?? code

/** The currencies as the form lists them: `last`, the one this device used last, first, then every other, A to Z. */
export const currencyList = (last?: string): string[] => {
  const all = allCurrencies()
  return last ? [last, ...all.filter((c) => c !== last)] : all
}

/** The currency a new price opens on: the one this device used last, else its region's, else US dollars. */
export const openingCurrency = (last: string | undefined, languages?: readonly string[]): string => last ?? deviceCurrency(languages) ?? FALLBACK
