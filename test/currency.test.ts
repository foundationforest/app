// A price's currency (currency.ts): every currency Intl knows, by its code and its English name, the
// one this device used last first; and the one a new price opens on: the last used, else the device's
// region's, from its languages, else US dollars. And the device keeping the last one (device.ts).

import { expect, test } from 'vitest'

import { allCurrencies, currencyList, currencyName, deviceCurrency, openingCurrency, regionCurrency, regionOf } from '../src/currency.ts'
import * as device from '../src/device.ts'
import { freshDevice } from './world.ts'

test("a region's currency, from its code; a language's region, or the one it most likely means", () => {
  expect(['ES', 'MX', 'US', 'GB', 'JP', 'AR', 'BG', 'PR', 'CW', 'ch'].map(regionCurrency)).toEqual(['EUR', 'MXN', 'USD', 'GBP', 'JPY', 'ARS', 'EUR', 'USD', 'XCG', 'CHF'])
  expect([regionCurrency('ZZ'), regionCurrency(undefined)]).toEqual([undefined, undefined])
  expect([regionOf('es-MX'), regionOf('es'), regionOf('pt'), regionOf('en-GB'), regionOf('not a tag')]).toEqual(['MX', 'ES', 'BR', 'GB', undefined])
  expect(deviceCurrency(['es-MX', 'en-US'])).toBe('MXN')
  expect(deviceCurrency(['de'])).toBe('EUR')
  expect(deviceCurrency([])).toBeUndefined()
})

test("every region the table names prices in a currency Intl knows", () => {
  const known = new Set(allCurrencies())
  const regions = 'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ')
  for (const region of regions) {
    const currency = regionCurrency(region)
    expect(currency, region).toBeDefined()
    expect(known.has(currency!), `${region}: ${currency}`).toBe(true)
  }
})

test('the list: every currency Intl knows, A to Z, by its code and its name, the last used first', () => {
  const all = allCurrencies()
  expect(all.length).toBeGreaterThan(100)
  expect(all).toEqual([...all].sort())
  expect(all).toEqual(expect.arrayContaining(['EUR', 'USD', 'MXN', 'JPY']))
  expect(currencyName('EUR')).toBe('Euro')
  expect(currencyList('MXN')[0]).toBe('MXN')
  expect(currencyList('MXN').filter((c) => c === 'MXN')).toHaveLength(1)
  expect(currencyList()).toEqual(all)
})

test('a new price opens on the currency this device used last, else its region\'s, else US dollars; the device keeps the last until it is forgotten', () => {
  freshDevice()
  expect(openingCurrency(device.lastCurrency(), ['es-ES'])).toBe('EUR')
  expect(openingCurrency(undefined, [])).toBe('USD')
  device.keepCurrency('MXN')
  expect(device.lastCurrency()).toBe('MXN')
  expect(openingCurrency(device.lastCurrency(), ['es-ES'])).toBe('MXN')
  device.forget()
  expect(device.lastCurrency()).toBeUndefined()
})
