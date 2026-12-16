// The cast's cities: 100, by region, each with its country's currency, a rough rate to the US dollar
// for its prices, and the languages its people speak, as the shapes' `languages` list writes them.
// Rates are rounded and fixed here: a test listing's price only has to look plausible. `CITIES` takes
// one from each region in turn, so the first few of the list already spread over the world, and a
// smaller cast is still a world.

export type City = { name: string; country: string; currency: string; perUsd: number; languages: string[] }

/** By country: its currency, its rough rate per US dollar, and the languages spoken. */
const COUNTRIES: { [country: string]: [currency: string, perUsd: number, languages: string[]] } = {
  US: ['USD', 1, ['en', 'es']],
  CA: ['CAD', 1.4, ['en', 'fr']],
  MX: ['MXN', 18, ['es']],
  CO: ['COP', 4000, ['es']],
  PE: ['PEN', 3.7, ['es']],
  CL: ['CLP', 950, ['es']],
  AR: ['ARS', 1000, ['es']],
  BR: ['BRL', 5.5, ['pt']],
  GB: ['GBP', 0.8, ['en']],
  IE: ['EUR', 0.9, ['en', 'ga']],
  FR: ['EUR', 0.9, ['fr']],
  ES: ['EUR', 0.9, ['es', 'ca']],
  PT: ['EUR', 0.9, ['pt']],
  IT: ['EUR', 0.9, ['it']],
  DE: ['EUR', 0.9, ['de']],
  NL: ['EUR', 0.9, ['nl']],
  BE: ['EUR', 0.9, ['fr', 'nl']],
  CH: ['CHF', 0.9, ['de', 'fr']],
  AT: ['EUR', 0.9, ['de']],
  SE: ['SEK', 10, ['sv']],
  DK: ['DKK', 7, ['da']],
  PL: ['PLN', 4, ['pl']],
  CZ: ['CZK', 23, ['cs']],
  GR: ['EUR', 0.9, ['el']],
  TR: ['TRY', 35, ['tr']],
  NG: ['NGN', 1500, ['en', 'yo']],
  GH: ['GHS', 15, ['en', 'ak']],
  KE: ['KES', 130, ['sw', 'en']],
  ET: ['ETB', 120, ['am']],
  EG: ['EGP', 50, ['ar']],
  MA: ['MAD', 10, ['ar', 'fr']],
  ZA: ['ZAR', 18, ['en', 'zu', 'af']],
  TZ: ['TZS', 2600, ['sw']],
  UG: ['UGX', 3700, ['en', 'lg']],
  SN: ['XOF', 600, ['fr', 'wo']],
  AE: ['AED', 3.7, ['ar', 'en']],
  SA: ['SAR', 3.75, ['ar']],
  IL: ['ILS', 3.7, ['he']],
  JO: ['JOD', 0.7, ['ar']],
  IN: ['INR', 85, ['hi', 'en']],
  PK: ['PKR', 280, ['ur']],
  BD: ['BDT', 120, ['bn']],
  TH: ['THB', 35, ['th']],
  SG: ['SGD', 1.35, ['en', 'zh', 'ms']],
  MY: ['MYR', 4.5, ['ms']],
  ID: ['IDR', 16000, ['id']],
  PH: ['PHP', 58, ['tl', 'en']],
  VN: ['VND', 25000, ['vi']],
  HK: ['HKD', 7.8, ['zh', 'en']],
  TW: ['TWD', 32, ['zh']],
  KR: ['KRW', 1400, ['ko']],
  JP: ['JPY', 150, ['ja']],
  CN: ['CNY', 7.2, ['zh']],
  AU: ['AUD', 1.5, ['en']],
  NZ: ['NZD', 1.7, ['en']],
}

/** The cities by region, as the task lists them: name, then country. */
const REGIONS: [name: string, country: string][][] = [
  [
    ['New York', 'US'], ['Los Angeles', 'US'], ['Chicago', 'US'], ['Houston', 'US'], ['Phoenix', 'US'],
    ['Philadelphia', 'US'], ['San Antonio', 'US'], ['San Diego', 'US'], ['Dallas', 'US'], ['Austin', 'US'],
    ['San Jose', 'US'], ['San Francisco', 'US'], ['Seattle', 'US'], ['Denver', 'US'], ['Boston', 'US'],
    ['Washington', 'US'], ['Nashville', 'US'], ['Portland', 'US'], ['Las Vegas', 'US'], ['Detroit', 'US'],
    ['Atlanta', 'US'], ['Miami', 'US'], ['Minneapolis', 'US'], ['Charlotte', 'US'], ['Columbus', 'US'],
    ['Indianapolis', 'US'], ['Salt Lake City', 'US'], ['Kansas City', 'US'], ['New Orleans', 'US'], ['Honolulu', 'US'],
  ],
  [
    ['Toronto', 'CA'], ['Vancouver', 'CA'], ['Montreal', 'CA'], ['Mexico City', 'MX'], ['Guadalajara', 'MX'],
    ['Monterrey', 'MX'], ['Bogotá', 'CO'], ['Lima', 'PE'], ['Santiago', 'CL'], ['Buenos Aires', 'AR'],
    ['São Paulo', 'BR'], ['Rio de Janeiro', 'BR'],
  ],
  [
    ['London', 'GB'], ['Manchester', 'GB'], ['Dublin', 'IE'], ['Paris', 'FR'], ['Lyon', 'FR'], ['Madrid', 'ES'],
    ['Barcelona', 'ES'], ['Lisbon', 'PT'], ['Rome', 'IT'], ['Milan', 'IT'], ['Berlin', 'DE'], ['Munich', 'DE'],
    ['Amsterdam', 'NL'], ['Brussels', 'BE'], ['Zurich', 'CH'], ['Vienna', 'AT'], ['Stockholm', 'SE'],
    ['Copenhagen', 'DK'], ['Warsaw', 'PL'], ['Prague', 'CZ'], ['Athens', 'GR'], ['Istanbul', 'TR'],
  ],
  [
    ['Lagos', 'NG'], ['Accra', 'GH'], ['Nairobi', 'KE'], ['Addis Ababa', 'ET'], ['Cairo', 'EG'], ['Casablanca', 'MA'],
    ['Johannesburg', 'ZA'], ['Cape Town', 'ZA'], ['Dar es Salaam', 'TZ'], ['Kampala', 'UG'], ['Dakar', 'SN'],
  ],
  [['Dubai', 'AE'], ['Riyadh', 'SA'], ['Tel Aviv', 'IL'], ['Amman', 'JO']],
  [
    ['Mumbai', 'IN'], ['Delhi', 'IN'], ['Bengaluru', 'IN'], ['Karachi', 'PK'], ['Dhaka', 'BD'], ['Bangkok', 'TH'],
    ['Singapore', 'SG'], ['Kuala Lumpur', 'MY'], ['Jakarta', 'ID'], ['Manila', 'PH'], ['Ho Chi Minh City', 'VN'],
    ['Hong Kong', 'HK'], ['Taipei', 'TW'], ['Seoul', 'KR'], ['Tokyo', 'JP'], ['Osaka', 'JP'], ['Shanghai', 'CN'],
    ['Beijing', 'CN'],
  ],
  [['Sydney', 'AU'], ['Melbourne', 'AU'], ['Auckland', 'NZ']],
]

/** Every city, one from each region in turn until each region runs out. */
export const CITIES: City[] = (() => {
  const out: City[] = []
  for (let i = 0; out.length < REGIONS.flat().length; i++)
    for (const region of REGIONS) {
      const at = region[i]
      if (!at) continue
      const [currency, perUsd, languages] = COUNTRIES[at[1]]!
      out.push({ name: at[0], country: at[1], currency, perUsd, languages })
    }
  return out
})()

/** A city's part of an id: its name in plain lowercase letters, then its country, `sao-paulo-br`. */
export const cityKey = (city: City): string =>
  `${city.name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')}-${city.country.toLowerCase()}`
