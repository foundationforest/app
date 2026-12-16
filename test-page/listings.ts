// The test page's listings, at the hosts in hosts.ts: a market profile picked by its label, from the
// shapes the app holds; the fields its market asks of that role, drawn as plain inputs in the order
// the format's ask gives them and with its own words, each with when it applies where the format's
// when says; and a listing posted, changed, listed and
// removed in that profile's folder, paid as the inside pays it (inside/README.md, Listings). Bare: a choice
// is a select, a photo a file input, posted as picked, so one that carries more than its picture is
// the listing write's to refuse (PhotoRefused), a text, a link and a number what is typed, and a
// price, a place, a date or a list of texts typed as JSON; an input left empty leaves its field out.

import { mainKey } from '@foundationforest/keys'

import { creditsText } from '../host/client.ts'
import { type AskedField, type FileGiven, type Keeper, type Listing, balanceOf, fileOf, listingFields, listingFile, marketLabels, newListingId, readListings, removeListing, writeListing } from '../inside/index.ts'
import { keeperOf } from './credits.ts'
import type { Seeds } from './first-run.ts'
import { HOSTS } from './hosts.ts'
import { $, type Steps, button } from './steps.ts'

const HOST = HOSTS[0]!
const credits = (millionths: number) => `${creditsText(millionths)} credits`

/** The types typed as JSON, as a list of texts is: what is typed goes as it is where it is not JSON, for the format's check to say why. */
const AS_JSON = new Set(['price', 'place', 'date'])

/** Words joined as a list is read: a, b or c. */
const listed = (words: string[], word: string) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} ${word} ${words.at(-1)}` : words.join(''))

/** When `field` applies, from the format's when, in its own labels: only when Subjects includes Languages. Null when it always does. */
function whenOf(field: AskedField, fields: AskedField[]): string | null {
  const when = Object.entries(field.when ?? {})
  if (!when.length) return null
  const each = when.map(([name, values]) => {
    const other = fields.find((f) => f.name === name)
    const words = values.map((value) => other?.choices?.find((c) => c.value === value)?.label ?? value)
    return `${other?.label ?? name} ${other?.several ? 'includes' : 'is'} ${listed(words, 'or')}`
  })
  return `only when ${listed(each, 'and')}`
}

const inputOf = (name: string) => document.querySelector<HTMLInputElement | HTMLSelectElement>(`#listing-fields [data-name="${name}"]`)!

/** The fields `label`'s market asks of its role, each a plain input under the format's question and when it applies, its `takes` as the placeholder. */
function draw(label: string): AskedField[] {
  const fields = listingFields(label)
  const at = $('listing-fields')
  at.replaceChildren()
  for (const field of fields) {
    const id = `listing-field-${field.name}`
    const words = document.createElement('label')
    words.htmlFor = id
    words.textContent = field.question
    let input: HTMLInputElement | HTMLSelectElement
    if (field.type === 'choice') {
      input = document.createElement('select')
      input.multiple = field.several === true
      if (!input.multiple) input.append(new Option('', ''))
      for (const choice of field.choices ?? []) input.append(new Option(choice.label, choice.value))
    } else {
      input = document.createElement('input')
      input.autocomplete = 'off'
      if (field.type === 'photo') {
        input.type = 'file'
        input.accept = 'image/*'
        input.multiple = field.several === true
      } else {
        input.placeholder = field.takes
        input.spellcheck = false
      }
    }
    input.id = id
    input.dataset.name = field.name
    at.append(words)
    const applies = whenOf(field, fields)
    if (applies) {
      const line = document.createElement('small')
      line.id = `listing-when-${field.name}`
      line.className = 'when'
      line.textContent = applies
      at.append(line)
    }
    at.append(input)
  }
  return fields
}

/** What the inputs hold, as a listing: each field filled, by its name, and the files its photos name, in order. */
async function answers(fields: AskedField[]): Promise<Listing & { files: FileGiven[] }> {
  const body: Listing['body'] = {}
  const files: FileGiven[] = []
  for (const field of fields) {
    const input = inputOf(field.name)
    if (input instanceof HTMLSelectElement) {
      const picked = [...input.selectedOptions].map((o) => o.value).filter((v) => v !== '')
      if (picked.length) body[field.name] = input.multiple ? picked : picked[0]
    } else if (field.type === 'photo') {
      const given = await Promise.all([...(input.files ?? [])].map(async (f) => ({ bytes: new Uint8Array(await f.arrayBuffer()), type: f.type })))
      if (!given.length) continue
      files.push(...given)
      // A photo's name is the SHA-256 of its bytes; a type the hosts refuse, or a photo that carries more than its picture, is the inside's to refuse.
      const shas = given.map((f) => {
        try {
          return fileOf(f.bytes, f.type).sha256
        } catch {
          return ''
        }
      })
      body[field.name] = field.several === true ? shas : shas[0]
    } else if (input.value !== '') {
      body[field.name] = field.several === true || AS_JSON.has(field.type) ? parsed(input.value) : input.value
    }
  }
  return { body, files }
}

/** What is typed, as JSON where it is JSON, else as it is. */
function parsed(text: string): Listing['body'][string] {
  try {
    return JSON.parse(text) as Listing['body'][string]
  } catch {
    return text
  }
}

/** The Listings section's buttons. */
export function listingsPart({ current, withSeed }: Seeds): void {
  const labels = $<HTMLSelectElement>('listing-label')
  for (const label of marketLabels()) labels.append(new Option(label, label))
  let fields = draw(labels.value)
  labels.addEventListener('change', () => {
    fields = draw(labels.value)
  })

  const withKeeper = (action: (seed: Uint8Array, keeper: Keeper) => Promise<void>) => withSeed(current(), async (seed) => action(seed, await keeperOf(seed)))
  const step = (id: string, action: (steps: Steps) => Promise<void>) => button(id, `${id}-out`, action)
  const idInput = () => $<HTMLInputElement>('listing-id')

  step('listing-post', (steps) =>
    withKeeper(async (seed, keeper) => {
      const label = labels.value
      const listing = await answers(fields)
      // The id is kept in its input before the first try, so posting again writes the same listing.
      if (idInput().value === '') idInput().value = newListingId()
      const id = idInput().value
      const written = await steps.time(`write listing/${id} in ${label}, funded where the host asks`, () => writeListing(seed, keeper, label, id, listing, HOSTS))
      steps.say(`listing id: ${id}`)
      steps.say(`written at: listing/${id}, with ${listing.files.length} file${listing.files.length === 1 ? '' : 's'}`)
      const funded = written.funded[HOST]
      steps.say(`funded with: ${funded === undefined ? 'nothing' : credits(funded)}`)
      const balance = await steps.time('read its balance', async () => balanceOf(await mainKey(seed, label), HOST))
      steps.say(`its balance at ${HOST}: ${credits(balance)}`)
    }),
  )

  step('listing-list', (steps) =>
    withSeed(current(), async (seed) => {
      const label = labels.value
      const read = await steps.time(`read ${label}'s listings`, () => readListings(seed, label, HOSTS))
      steps.say(`listings: ${read.listings.length}`)
      for (const listing of read.listings) {
        steps.say(`${listing.id}, ${new Date(listing.time).toISOString()}: ${listing.why === null ? 'fits' : `does not fit: ${listing.why}`}`)
        steps.say(`  ${JSON.stringify(listing.body)}`)
        for (const file of listing.files) {
          const got = await steps.time(`  read the file ${file.sha256.slice(0, 12)}…`, () => listingFile(read.hosts, file.sha256))
          steps.say(`  ${got === null ? 'no host serves it' : `${got.bytes.length} bytes, ${got.type}, from ${got.host}, its hash checked`}`)
        }
      }
      for (const failed of read.failed) steps.say(`not read: ${failed.host}`)
    }),
  )

  step('listing-remove', (steps) =>
    withKeeper(async (seed, keeper) => {
      const label = labels.value
      const id = idInput().value
      const removed = await steps.time(`remove listing/${id} from ${label}`, () => removeListing(seed, keeper, label, id, HOSTS))
      steps.say(`removed: listing/${id}${removed.entries.length ? '' : ', which was not there: nothing sent'}`)
      const funded = removed.funded[HOST]
      steps.say(`funded with: ${funded === undefined ? 'nothing' : credits(funded)}`)
    }),
  )
}
