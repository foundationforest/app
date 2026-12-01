// Posting, against services' own host (world.ts): every kind at <kind>/<id>, a random id, checked
// before the unlock against its market (the markets' browser entry, which answers as the Node entry
// does) and, for a review, a vouch or a report, against its subject's profile entry at the host,
// and found again when written about the same person once more;
// paid from the profile's folder, topped up from the wallet; edited at its own path; deleted. A
// listing's photos: named in its files, then each sent to the host, paid the same way; a price one
// amount in its currency, per hour only where its field is hourly; a date one day, a weekly repeat or
// a span, holding no spots; a place a point and a radius, never an area alone. And a listing
// an older market shaped: not fitting, so not listed, and posted again with what still fits.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'

import { createHash, randomBytes } from 'node:crypto'

import type { Body } from '@foundationforest/folders'
import { mainKey } from '@foundationforest/keys'

import { loadMarkets } from '../markets/build/dist/index.js'
import * as device from '../src/device.ts'
import { PHOTO_TYPE, newPhotos, sendPhotos, withFiles } from '../src/flows/photos.ts'
import { walletKey } from '../src/flows/profiles.ts'
import { addressIn, check, newPath, post, readEntries, subjectOf, unpost, writtenAbout } from '../src/flows/entries.ts'
import { fits, fitting } from '../src/form.ts'
import { valuesOf } from '@foundationforest/markets/browser'

import { type Field, askOf, markets } from '../src/markets.ts'
import { Said } from '../src/words.ts'
import { fieldWith, isFor, lessons as findLessons, oneRole, opening, priceOf, sides, twoSides } from './directory.ts'
import { type World, freshDevice, verifiedWith, world } from './world.ts'

let w: World
beforeAll(async () => void (w = await world()))
afterAll(() => w?.close())
beforeEach(() => {
  freshDevice()
  w.decideAll('approved')
})

/** A field's label, as its market asks it of a role: what a refusal names. */
const labelIn = (market: string, role: string, name: string) => askOf(market, role).find((f) => f.name === name)!.label

/** The first of a role's fields that `fits`, waiting on nothing, as [name, field]. */
const fieldOf = (market: { listing: Record<string, Field> }, role: string, fits: (f: Field, name: string) => boolean) =>
  Object.entries(market.listing).find(([n, f]) => isFor(f, role) && !f.when && fits(f, n))

/** Lessons, as a tutor posts them (directory.ts): the description, a price per hour, the first of a long list, and a contact. */
const lessons = (() => {
  const found = findLessons(markets)
  const lesson: Body = { description: 'Maths for secondary school, one hour online.', [found.price]: { amount: '30', currency: 'USD', per: 'hour' }, [found.choice]: [valuesOf(found.market.listing[found.choice]!, markets.lists)[0]!], contact: 'ada@example.com' }
  return { ...found, lesson }
})()
const MATHS = lessons.lesson
const TUTOR = lessons.offer.label
const STUDENT = lessons.request.label
const NAME = lessons.market.name
/** A tutor's price refused, by the label its market gives it. */
const PRICE = `${labelIn(lessons.market.name, lessons.offer.role, lessons.price)} doesn't fit.`

/** Another market with two sides. */
const elsewhere = twoSides(markets, (m) => m.name !== NAME)

/** A role whose listings hold photos, waiting on nothing, a price for the whole deal, never per hour, and a place, with the answers it waits on: things sold, as a seller posts them. */
const shop = (() => {
  for (const side of sides(markets)) {
    const { market, role } = side
    const photos = fieldOf(market, role, (f) => f.piece === 'photo' && f.several === true)
    const place = Object.entries(market.listing).find(([, f]) => isFor(f, role) && f.piece === 'place')
    const price = priceOf(market)
    if (photos && place && price && !price.field.hourly) return { ...side, photos: photos[0], place: place[0], price: price.name, open: opening(market, place[1]) }
  }
  throw new Error('No market in the directory has a role with photos, a price never per hour, and a place')
})()

/** Why `check` refused, as the line the screen shows. */
const refusal = async (p: Promise<unknown>) => {
  const err = await p.then(() => null, (e: unknown) => e)
  if (!(err instanceof Said)) throw new Error(`not refused in words: ${String(err)}`)
  return [err.message, err.red]
}

describe('a listing', () => {
  test('checked before the unlock, posted at a random id and paid from its folder; edited at its path; deleted', async () => {
    const p = await verifiedWith(w, TUTOR)
    const me = p.profiles[0]!
    await check(w, me, 'listing', MATHS, [me])
    expect(loadMarkets().checkEntry(NAME, lessons.offer.role, 'listing', MATHS), 'the Node entry agrees').toBeNull()
    const key = await mainKey(p.seed, me.label)
    const before = await w.balance(key)
    const path = await post(w, p.seed, me, 'listing', MATHS)
    expect(path).toMatch(/^listing\/[0-9a-f]{32}$/)
    expect(await w.balance(key), "paid from the profile's folder").toBeLessThan(before)
    const [posted] = await readEntries(w, me.address)
    expect([posted?.path, posted?.kind, posted?.body, posted?.key]).toEqual([path, 'listing', MATHS, undefined])

    const edited = { ...MATHS, description: 'Maths and physics, one hour online.' }
    expect(await post(w, p.seed, me, 'listing', edited, path)).toBe(path)
    const after = await readEntries(w, me.address)
    expect(after.map((x) => [x.path, x.body.description])).toEqual([[path, edited.description]])
    expect(after[0]!.time).toBeGreaterThan(posted!.time)

    const kept = await w.balance(key)
    await unpost(w, p.seed, me, path)
    expect(await readEntries(w, me.address)).toEqual([])
    expect(await w.balance(key), 'a delete is free').toBe(kept)
  })

  test('before the unlock: a field that does not fit, in red, by its name; a listing with nothing in it, quiet; no field demanded', async () => {
    // A role, a many choice its listings hold, and a field kept for another role's listings: a link or a date.
    const theirs = fieldWith(markets, "a link or a date kept for another role's listings", (f, _, side) => (f.piece === 'link' || f.piece === 'date') && f.roles !== undefined && priceOf(side.market) !== undefined && side.market.roles.some((r) => !f.roles!.includes(r.role)))
    const price = priceOf(theirs.market)!.name
    const role = theirs.market.roles.find((r) => !theirs.field.roles!.includes(r.role))!.role
    const [many, manyField] = fieldOf(theirs.market, role, (f) => f.piece === 'choice' && f.several === true)!
    const p = await verifiedWith(w, `${theirs.market.name}/${role}`)
    const me = p.profiles[0]!
    const value = theirs.field.piece === 'link' ? 'https://ada.example' : { on: '2027-06-05' }
    expect(await refusal(check(w, me, 'listing', { description: 'A leak.', [price]: { amount: 'thirty', currency: 'USD' } }, [me]))).toEqual([`${labelIn(theirs.market.name, role, price)} doesn't fit.`, true])
    expect(await refusal(check(w, me, 'listing', { description: 'A leak.', [theirs.name]: theirs.field.several ? [value] : value }, [me])), "a field for the other role's listings").toEqual([`${labelIn(theirs.market.name, theirs.role, theirs.name)} doesn't fit.`, true])
    expect(await refusal(check(w, me, 'listing', {}, [me]))).toEqual(['Add something first.', false])
    await check(w, me, 'listing', { [many]: [valuesOf(manyField, markets.lists)[0]!] }, [me])
    expect(theirs.market.listing.colour, 'a field no market has').toBeUndefined()
    expect(await refusal(check(w, me, 'listing', { description: 'A leak.', colour: 'red' }, [me])), 'a field the market does not have').toEqual(["Colour doesn't fit.", true])
  })

  test('a write refused for its price: one more credit from the wallet, and written again', async () => {
    const pricey = await world({ entryPerKb: '0.5' })
    try {
      const p = await verifiedWith(pricey, TUTOR)
      const me = p.profiles[0]!
      const path = await post(pricey, p.seed, me, 'listing', { ...MATHS, description: 'Maths. '.repeat(400) })
      expect((await readEntries(pricey, me.address)).map((x) => x.path)).toEqual([path])
    } finally {
      await pricey.close()
    }
  })

  test("an old listing, as the app wrote it before the markets moved: it doesn't fit, so the index lists it no more; what still fits, posted again at its path, does", async () => {
    const p = await verifiedWith(w, TUTOR)
    const me = p.profiles[0]!
    const today = MATHS
    const old = { ...today, [lessons.place]: { online: true } }
    // An older app's check let it through; post writes what it is given.
    const path = await post(w, p.seed, me, 'listing', old)
    expect(await refusal(check(w, me, 'listing', old, [me]))).toEqual([`${labelIn(NAME, lessons.offer.role, lessons.place)} doesn't fit.`, true])
    const [read] = await readEntries(w, me.address)
    expect(fits(NAME, lessons.offer.role, read!.body)).toBe(false)
    const kept = fitting(NAME, lessons.offer.role, read!.body)
    expect(kept).toEqual(today)
    const updated = { ...kept, [lessons.mode]: [lessons.online] }
    await check(w, me, 'listing', updated, [me])
    expect(await post(w, p.seed, me, 'listing', updated, path)).toBe(path)
    const now = await readEntries(w, me.address)
    expect(now.map((x) => [x.path, fits(NAME, lessons.offer.role, x.body)])).toEqual([[path, true]])
  })
})

describe('a review or a report', () => {
  test("about someone on the other side of the same market, never the profile itself nor another of the person's own; a review naming their listing; no vouch, which the markets take only in a personal profile", async () => {
    const tutor = await verifiedWith(w, TUTOR)
    const offer = await post(w, tutor.seed, tutor.profiles[0]!, 'listing', MATHS)
    const student = await verifiedWith(w, STUDENT, TUTOR, elsewhere.request.label)
    const [me, myTutor, myBuyer] = student.profiles as [device.Profile, device.Profile, device.Profile]
    const other = await verifiedWith(w, STUDENT, elsewhere.offer.label)
    const mine = student.profiles

    const review = (subject: string) => check(w, me, 'review', { subject, score: '9', text: 'Clear and patient.' }, mine)
    expect(await refusal(check(w, me, 'review', { score: '9' }, mine))).toEqual(['Add their address.', false])
    expect(await refusal(review('not an address'))).toEqual(["That isn't a profile's address.", true])
    expect(await refusal(review(me.address)), 'never the profile itself, which the index never counts').toEqual(["That's this profile.", true])
    expect(await refusal(review(myTutor.address)), "never one of the person's own other profiles, before the unlock").toEqual(["That's one of your profiles.", true])
    expect(await refusal(check(w, me, 'report', { subject: myTutor.address }, mine))).toEqual(["That's one of your profiles.", true])
    expect(await refusal(check(w, me, 'vouch', { subject: tutor.profiles[0]!.address }, mine)), 'the markets take a vouch only in a personal profile').toEqual(['A vouch comes only from a personal profile.', true])
    expect(await refusal(subjectOf(w, me, myBuyer.address, mine)), 'their own in another market too').toEqual(["That's one of your profiles.", true])
    expect(await refusal(review(other.profiles[1]!.address))).toEqual(["This profile isn't in this market.", true])
    expect(await refusal(review(other.profiles[0]!.address))).toEqual(["This profile isn't on the other side of this market.", true])
    expect(await refusal(check(w, me, 'review', { subject: tutor.profiles[0]!.address, score: '11' }, mine))).toEqual(["Score doesn't fit.", true])

    const body = { subject: addressIn(`https://app.forest.foundation/message?to=${tutor.profiles[0]!.address}`), score: '9', text: 'Clear and patient.', listing: `${tutor.profiles[0]!.address}/${offer}` }
    expect(body.subject, 'an older Share link gives its address').toBe(tutor.profiles[0]!.address)
    const page = `https://index.forest.foundation/profiles/${tutor.profiles[0]!.address}`
    expect([addressIn(page), addressIn(` ${page}.json `)], "and so does a profile's page on the index, as Share hands it out, or its JSON twin").toEqual([tutor.profiles[0]!.address, tutor.profiles[0]!.address])
    expect(addressIn(`https://index.forest.foundation/markets/${NAME}`), 'any other page is no address').toBe(`https://index.forest.foundation/markets/${NAME}`)
    await check(w, me, 'review', body, mine)
    const path = await post(w, student.seed, me, 'review', body)
    expect(path).toMatch(/^review\/[0-9a-f]{32}$/)
    const said = { subject: body.subject, text: 'Fake.' }
    await check(w, me, 'report', said, mine)
    expect(await post(w, student.seed, me, 'report', said)).toMatch(/^report\/[0-9a-f]{32}$/)
    expect((await readEntries(w, me.address)).map((x) => x.kind).sort()).toEqual(['report', 'review'])
    // Written again about the same person, one goes where that kind was: the index counts one. A
    // review naming a listing, as an older app wrote it, is another one at the index, so it is left be.
    const report = (await readEntries(w, me.address)).find((e) => e.kind === 'report')!
    expect(await writtenAbout(w, me, 'report', body.subject), 'the report, in its place').toBe(report.path)
    expect(await writtenAbout(w, me, 'review', body.subject), 'the review names a listing').toBeUndefined()
    expect(await writtenAbout(w, me, 'report', other.profiles[0]!.address), 'about no one else').toBeUndefined()
  })

  test("a market with one role: a review is about another of that role, and a field its market doesn't ask doesn't fit", async () => {
    const one = oneRole(markets)
    const a = await verifiedWith(w, one.label)
    const b = await verifiedWith(w, one.label)
    await check(w, b.profiles[0]!, 'review', { subject: a.profiles[0]!.address, score: '8', text: 'On time.' }, b.profiles)
    // A field a market asked once, or any other it doesn't ask, doesn't fit, by its name in words.
    expect(await refusal(check(w, b.profiles[0]!, 'review', { subject: a.profiles[0]!.address, score: '8', speed: 'fast' }, b.profiles))).toEqual(["Speed doesn't fit.", true])
    expect(markets.checkEntry(one.market.name, one.role, 'review', { subject: 'x', speed: 'fast' }, one.role)).toBe(loadMarkets().checkEntry(one.market.name, one.role, 'review', { subject: 'x', speed: 'fast' }, one.role))
  })
})

/** A photo's bytes, as the device's redraw gives them: a JPEG, here stand-in bytes of `size`. */
const photo = (size: number) => new Uint8Array(randomBytes(size))
const shaOf = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')

describe('photos', () => {
  test('a listing with two photos: named in its files, written, then each sent to the host, which serves it to anyone; never per hour; a place a point and a radius and no name, never an area alone', async () => {
    const p = await verifiedWith(w, shop.label)
    const me = p.profiles[0]!
    const [a, b] = [photo(20_000), photo(30_000)]
    const picked = new Map([
      [shaOf(a), a],
      [shaOf(b), b],
    ])
    const given: Body = { description: 'A wool coat, worn twice.', [shop.price]: { amount: '40', currency: 'EUR' }, ...shop.open, [shop.place]: { lat: '40.409', lon: '-3.701', radiusKm: 2 }, [shop.photos]: [shaOf(a), shaOf(b)] }
    const body = withFiles(given, [shop.photos], picked)
    expect(body.files).toEqual([
      { sha256: shaOf(a), type: PHOTO_TYPE, size: 20_000 },
      { sha256: shaOf(b), type: PHOTO_TYPE, size: 30_000 },
    ])
    await check(w, me, 'listing', body, [me])
    const place = `${labelIn(shop.market.name, shop.role, shop.place)} doesn't fit.`
    expect(await refusal(check(w, me, 'listing', { ...body, [shop.price]: { amount: '40', currency: 'EUR', per: 'hour' } }, [me])), 'a coat is never per hour').toEqual([`${labelIn(shop.market.name, shop.role, shop.price)} doesn't fit.`, true])
    expect(await refusal(check(w, me, 'listing', { ...body, [shop.place]: { area: 'Lavapiés, Madrid' } }, [me])), 'an area alone').toEqual([place, true])
    expect(await refusal(check(w, me, 'listing', { ...body, [shop.place]: { lat: '40.409', lon: '-3.701', radiusKm: 2, area: 'Lavapiés, Madrid' } }, [me])), 'a place has no name').toEqual([place, true])
    expect(await refusal(check(w, me, 'listing', { ...body, [shop.place]: { online: true } }, [me])), 'online is never a place').toEqual([place, true])
    expect(await refusal(check(w, me, 'listing', { ...body, [shop.place]: [{ lat: '40.409', lon: '-3.701', radiusKm: 2 }] }, [me])), 'one place a listing').toEqual([place, true])
    const path = await post(w, p.seed, me, 'listing', body, undefined, newPhotos(body, picked))
    for (const bytes of [a, b]) {
      const res = await fetch(`${w.host}/v1/files/${shaOf(bytes)}`)
      expect([res.status, res.headers.get('content-type')]).toEqual([200, PHOTO_TYPE])
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes)
    }

    // An edit that keeps one photo: its name kept, nothing new to send.
    const kept = withFiles({ ...body, [shop.photos]: [shaOf(b)] }, [shop.photos], new Map())
    expect(kept.files).toEqual([{ sha256: shaOf(b), type: PHOTO_TYPE, size: 30_000 }])
    expect(newPhotos(kept, picked)).toEqual([b])
    await post(w, p.seed, me, 'listing', kept, path)
    expect((await readEntries(w, me.address)).map((x) => [x.path, x.body[shop.photos]])).toEqual([[path, [shaOf(b)]]])
    expect(withFiles({ description: 'No photos.', [shop.photos]: [] }, [shop.photos], new Map()), 'none: no field and no files').toEqual({ description: 'No photos.' })
  })

  test('a price: one amount in its currency, per hour where its field is hourly, or for the whole deal; a list, a count or a note, as before the markets moved, red', async () => {
    const p = await verifiedWith(w, TUTOR)
    const me = p.profiles[0]!
    const priced = (price: unknown) => ({ ...MATHS, [lessons.price]: price }) as Body
    await check(w, me, 'listing', priced({ amount: '30', currency: 'USD', per: 'hour' }), [me])
    await check(w, me, 'listing', priced({ amount: '300', currency: 'EUR' }), [me])
    await check(w, me, 'listing', priced({ amount: '18.50', currency: 'MXN' }), [me])
    const older: Array<[unknown, string]> = [
      [[{ amount: '30', currency: 'USD', per: 'hour' }], 'a list of one'],
      [{ amount: '30', currency: 'USD', per: 'day' }, 'per anything but an hour'],
      [{ amount: '25', currency: 'USD', per: 'hour', count: '0.75' }, 'a count'],
      [{ amount: '30', currency: 'USD', note: 'at least 2 hours' }, 'a note'],
      [{ amount: '30', currency: 'usd' }, 'a currency not a code'],
    ]
    for (const [price, why] of older) expect(await refusal(check(w, me, 'listing', priced(price), [me])), why).toEqual([PRICE, true])
  })

  test('days that end before they start, and a range from more to less: each refused before the unlock in its own line, by the label its market gives; in order, and open at either end, they fit', async () => {
    const span = fieldWith(markets, 'a date of several, waiting on nothing', (f) => f.piece === 'date' && f.several === true && !f.when)
    const range = fieldWith(markets, 'a number', (f) => f.piece === 'number')
    const s = (await verifiedWith(w, span.label)).profiles[0]!
    const at = (value: Body[string]): Body => ({ [span.name]: value })
    const spanLabel = labelIn(span.market.name, span.role, span.name)
    expect(await refusal(check(w, s, 'listing', at([{ from: '2027-06-02', to: '2027-06-01' }]), [s]))).toEqual([`${spanLabel} ends before it starts.`, true])
    await check(w, s, 'listing', at([{ from: '2027-06-01', to: '2027-06-02' }]), [s])
    await check(w, s, 'listing', at([{ every: ['friday'], start: '22:00', end: '02:00', zone: 'Europe/Lisbon' }]), [s])
    expect(await refusal(check(w, s, 'listing', at([{ every: ['friday'], start: '22:00' }]), [s])), 'hours name their zone').toEqual([`${spanLabel} doesn't fit.`, true])
    expect(await refusal(check(w, s, 'listing', at([{ on: '2027-06-05', start: '10:00', zone: 'Europe/Lisbon', spots: '3' }]), [s])), 'a date holds no spots').toEqual([`${spanLabel} doesn't fit.`, true])
    expect(await refusal(check(w, s, 'listing', at([{ to: '2027-06-05' }]), [s])), 'a span holds both its days').toEqual([`${spanLabel} doesn't fit.`, true])
    await check(w, s, 'listing', at([{ on: '2027-06-05' }, { every: ['saturday', 'sunday'], from: '2027-06-05', to: '2027-08-22', start: '10:00', zone: 'Europe/Lisbon' }]), [s])
    const r = (await verifiedWith(w, range.label)).profiles[0]!
    const of = (value: Body[string]): Body => ({ ...opening(range.market, range.field), [range.name]: range.field.several ? [value] : value })
    const rangeLabel = labelIn(range.market.name, range.role, range.name)
    expect(await refusal(check(w, r, 'listing', of({ from: '11', to: '9' }), [r]))).toEqual([`${rangeLabel}: From is more than To.`, true])
    for (const fine of [{ from: '9', to: '11' }, { from: '18' }, { to: '11' }, '10'] as Body[string][]) await check(w, r, 'listing', of(fine), [r])
    expect(await refusal(check(w, r, 'listing', of({}), [r])), 'a range with neither end').toEqual([`${rangeLabel} doesn't fit.`, true])
  })

  test('a photo refused for its price: one more credit from the wallet, and sent; posted again at its path after a photo failed, still one listing', async () => {
    const pricey = await world({ filePerKb: '0.01' })
    try {
      const p = await verifiedWith(pricey, shop.label)
      const me = p.profiles[0]!
      const big = photo(150_000)
      const picked = new Map([[shaOf(big), big]])
      const body = withFiles({ description: 'A coat.', [shop.photos]: [shaOf(big)] }, [shop.photos], picked)
      const path = newPath('listing')
      const stray = photo(1_000)
      await expect(post(pricey, p.seed, me, 'listing', body, path, [stray]), 'bytes no entry names').rejects.toThrow()
      const wallet = await walletKey(p.seed)
      const before = await pricey.balance(wallet)
      expect(await post(pricey, p.seed, me, 'listing', body, path, newPhotos(body, picked))).toBe(path)
      expect(await pricey.balance(wallet), 'the wallet topped the profile up for the photo').toBeLessThan(before - 0.9)
      expect((await fetch(`${pricey.host}/v1/files/${shaOf(big)}`)).status).toBe(200)
      expect((await readEntries(pricey, me.address)).map((x) => x.path), 'one listing').toEqual([path])
      await sendPhotos(pricey.host, me.address, (await walletKey(p.seed)), [big])
    } finally {
      await pricey.close()
    }
  })
})
