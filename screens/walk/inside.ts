// THE WALK ONLY, never merged: the inside with stand-ins for the passkey, the verifier, the hosts
// and the connector, so every screen can be opened in a browser with no real passkey. vite.config.ts
// on this branch points every import of inside/index.ts from screens/ here. State lives in
// localStorage under forest/walk; `?walk=new|verified|full` at any path resets it.

/* eslint-disable */
export * from '../../inside/index.ts'
import * as real from '../../inside/index.ts'
import { AGREE, CANCEL_RIGHT, CONSENT, DELETION, FACE_CONSENT } from './texts.ts'

type Walk = { checks: string[]; profiles: string[]; listings: Record<string, any[]>; sent: Record<string, any[]>; backups: any[]; connected: boolean }
const AT = 'forest/walk'
const START: Record<string, Walk> = {
  new: { checks: [], profiles: [], listings: {}, sent: {}, backups: [], connected: false },
  verified: { checks: ['face'], profiles: [], listings: {}, sent: {}, backups: [], connected: false },
  full: {
    checks: ['face', 'id'],
    profiles: ['tutoring/tutor', 'goods-selling/seller', 'sports-coaching/student'],
    listings: {
      'tutoring/tutor': [
        { id: 'l1', body: { title: 'Maths and physics for high school', description: 'Ten years teaching. Online or at your place in San Pedro. First half hour free.', price: { amount: '25', currency: 'USD', per: 'hour' } }, files: [], time: Date.now() - 86400000, why: null },
        { id: 'l2', body: { title: 'Chess for beginners', description: 'Openings, tactics and endgames, at your pace.', price: { amount: '15', currency: 'USD', per: 'hour' } }, files: [], time: Date.now() - 3 * 86400000, why: null },
      ],
    },
    sent: {},
    backups: [{ id: 'b1', made: Date.now() - 5 * 86400000 }],
    connected: true,
  },
}

const q = new URLSearchParams(location.search).get('walk')
if (q && START[q]) {
  localStorage.setItem(AT, JSON.stringify(START[q]))
  localStorage.removeItem('forest/app')
  for (const k of Object.keys(localStorage)) if (k.startsWith('forest-test/')) localStorage.removeItem(k)
}
const w = (): Walk => JSON.parse(localStorage.getItem(AT) ?? JSON.stringify(START.new))
const save = (s: Walk) => localStorage.setItem(AT, JSON.stringify(s))
const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms))

const PASSKEY = { secret: new Uint8Array(32).fill(7), id: 'walk-passkey', kind: 'main' as const }
export async function ask(..._: any[]) {
  await wait(500)
  return { ...PASSKEY, secret: new Uint8Array(32).fill(7) }
}
export async function make(o: any = {}) {
  await wait(500)
  return { ...PASSKEY, kind: o.kind ?? 'main', id: o.kind === 'backup' ? `walk-backup-${Date.now()}` : PASSKEY.id, secret: new Uint8Array(32).fill(7) }
}
export async function unlock() {
  return new Uint8Array(32).fill(9)
}
export async function browserRefusal() {
  return null
}

const OFFER: any = {
  address: 'https://verifier.forest.foundation',
  name: 'verifier.forest.foundation',
  face: { key: 'face-key', facts: [], consent: FACE_CONSENT, deletion: DELETION },
  id: { key: 'id-key', facts: [], forSale: true, testPayments: false, price: { amount: 500, currency: 'usd' }, tries: 3, cancelRight: CANCEL_RIGHT },
  strong: { key: 'strong-key', facts: [], ways: [{ country: 'EST', wallets: ['Smart-ID', 'Mobile-ID'] }, { country: 'MEX', register: 'RENAPO' }] },
  recipe: '',
  consent: CONSENT,
  agree: AGREE,
  gift: { host: 'https://host.forest.foundation', face: 10, id: 100, strong: 100, sponsor: 'Open Forest Foundation' },
}
export async function readVerifier() {
  await wait()
  return OFFER
}
const KEY = { face: 'face-key', id: 'id-key' } as Record<string, string>
export async function keptSignatures() {
  await wait()
  return w().checks.map((c, i) => ({ path: `signature/${i}`, signature: { key: KEY[c] } }))
}
const here = (path: string) => `${location.origin}${path}`
export async function openFaceCheck() {
  await wait()
  return { check: { sessionId: 'walk', salt: '1' }, url: here('/verify') }
}
export async function finishFaceCheck() {
  await wait(800)
  return { signature: { key: 'face-key', factList: [] } }
}
export async function verifierHolds() {
  return { face: null, id: [], strong: [], faceTriesLeft: 1, deletion: null }
}
export async function keepSignatures(_s: any, _o: any, sigs: any[]) {
  await wait()
  const s = w()
  for (const sig of sigs) {
    const c = sig.key === 'face-key' ? 'face' : 'id'
    if (!s.checks.includes(c)) s.checks.push(c)
    if (c === 'id' && !s.checks.includes('face')) s.checks.unshift('face')
  }
  save(s)
  return ['signature/x']
}
export async function redeemGift() {
  return 0
}
export async function startFolder() {
  return {}
}
export async function payIdCheck() {
  await wait()
  return { check: { payment: 'walk', salt: '1' }, url: here('/verify/id') }
}
export async function openIdCheck(_o: any, check: any) {
  await wait()
  return { check: { ...check, sessionId: 'walk' }, url: here('/verify/id'), triesLeft: 2 }
}
export async function finishIdCheck() {
  await wait(800)
  return { face: null, id: { key: 'id-key', factList: [] }, strong: null }
}
export async function cancelIdCheck() {}

export async function readStarted() {
  await wait()
  return { folders: w().profiles.map((label) => ({ label, hosts: ['https://host.forest.foundation'] })), unread: [] }
}
export async function writeStarted(_s: any, list: any[]) {
  await wait()
  const s = w()
  for (const f of list) if (!s.profiles.includes(f.label)) s.profiles.push(f.label)
  save(s)
  return { folders: s.profiles.map((label) => ({ label, hosts: [] })), sent: null }
}
export async function refillStock() {
  return { bought: 0 }
}
export async function startMarketProfile() {
  await wait(700)
  return { funded: {} }
}
export async function readListings(_s: any, label: string) {
  await wait()
  return { listings: w().listings[label] ?? [], hosts: [], failed: [] }
}
export async function writeListing(_s: any, _k: any, label: string, id: string, listing: any) {
  await wait(600)
  const s = w()
  s.listings[label] = [{ id, body: listing.body, files: [], time: Date.now(), why: null }, ...(s.listings[label] ?? [])]
  save(s)
  return {}
}
export async function removeListing(_s: any, _k: any, label: string, id: string) {
  await wait()
  const s = w()
  s.listings[label] = (s.listings[label] ?? []).filter((l) => l.id !== id)
  save(s)
  return {}
}

export async function listConnections() {
  await wait()
  return {
    connections: w().connected ? [{ id: 'c1', connector: 'https://mcp.forest.foundation', name: 'Claude', profiles: [{ label: 'Tutoring tutor' }, { label: 'Goods selling seller' }], made: Date.now() - 86400000, ended: false }] : [],
    unread: [],
  }
}
export async function endConnection() {
  const s = w()
  s.connected = false
  save(s)
  return {}
}
export async function askConnector() {
  await wait()
  return { connector: 'https://mcp.forest.foundation', name: 'Claude', redirect: 'https://claude.ai/', until: Date.now() + 600000 }
}
export async function connect() {
  await wait(600)
  const s = w()
  s.connected = true
  save(s)
  return { redirect: here('/ai'), connection: {} }
}

export async function writerAt() {
  return { folder: 'me', id: 'k', key: new Uint8Array(32) }
}
export async function withStock(_s: any, _k: any, step: any) {
  return step({}, {})
}
function conversations(label: string) {
  const day = 86400000
  const base = [
    {
      knock: 'k1',
      members: ['them1', 'me'],
      profiles: new Map([['them1', { fields: { body: { label: 'tutoring/student' } } }]]),
      messages: [
        { number: 1, time: Date.now() - 2 * day, folder: 'them1', shown: { text: 'Hi! Do you teach calculus too? My son starts university in January.' } },
        { number: 2, time: Date.now() - 2 * day + 3600000, folder: 'me', shown: { text: 'Yes, I do. Tuesdays and Thursdays after 5 work best for me.' } },
        { number: 3, time: Date.now() - day, folder: 'them1', shown: { text: 'Perfect, Thursday then.' }, handshake: { holds: true, handshake: 'x', time: Date.now() - day } },
      ],
    },
    {
      knock: 'k2',
      members: ['them2', 'me'],
      profiles: new Map([['them2', { fields: { body: { label: 'tutoring/student' } } }]]),
      messages: [{ number: 1, time: Date.now() - 3 * 3600000, folder: 'them2', shown: { text: 'Hello, are you free this weekend for a chess lesson?' } }],
    },
  ]
  const sent = w().sent[label] ?? []
  base[0]!.messages.push(...sent)
  return label === 'tutoring/tutor' ? base : []
}
let current = 'tutoring/tutor'
export async function readConversations(me: any) {
  await wait()
  return { conversations: conversations(current), held: [], unopened: [], failed: [] }
}
export async function writeMessage(_me: any, _c: any, body: any) {
  const s = w()
  ;(s.sent[current] ??= []).push({ number: 10 + (s.sent[current]?.length ?? 0), time: Date.now(), folder: 'me', shown: { text: body.text } })
  save(s)
  return { number: 1, flags: [] }
}
export async function giveHandshake() {
  return { number: 1, flags: [] }
}
export async function theirName(_me: any, c: any) {
  return c.knock === 'k1' ? { name: [{ name: 'full_name', value: 'Ana López' }], key: 'id-key', verifier: 'verifier.forest.foundation' } : null
}
export function trustedOf() {
  return [{ key: 'id-key', name: 'verifier.forest.foundation', nameFacts: ['full_name'] }]
}

export async function listBackups() {
  await wait()
  return w().backups
}
export async function addBackup() {
  const s = w()
  s.backups.push({ id: `b${Date.now()}`, made: Date.now() })
  save(s)
  return {}
}
export async function removeBackup(_s: any, id: string) {
  const s = w()
  s.backups = s.backups.filter((b) => b.id !== id)
  save(s)
}
void real

// Credits: the Profiles folder holds 2 credits, the stock 15 pieces of 0.05, each profile 0.12 to start.
const CREDITS = 'forest/walk/credits'
type Cr = { spare: number; stock: number; folders: Record<string, number> }
const cr = (): Cr => JSON.parse(localStorage.getItem(CREDITS) ?? '{"spare":2000000,"stock":15,"folders":{}}')
const crSave = (c: Cr) => localStorage.setItem(CREDITS, JSON.stringify(c))
if (q && START[q]) localStorage.removeItem(CREDITS)
const keyOf = (main: any) => Array.from(main.publicKey as Uint8Array).slice(0, 8).join('.')
export async function balanceOf(main: any) {
  await wait(200)
  const c = cr()
  const profiles = keyOf(await (await import('@foundationforest/keys')).mainKey(new Uint8Array(32).fill(9), ''))
  return keyOf(main) === profiles ? c.spare : (c.folders[keyOf(main)] ?? 120000)
}
export async function stockAt() {
  return { pieces: cr().stock, refill: null, buying: 0, payments: 0 }
}
export async function forSaleAt() {
  return { unit: '1', piece: 50000, rates: { entry: 3600, item: 3600, file: 3600 }, packs: [{ credits: 5, price: { amount: 500, currency: 'usd' } }, { credits: 20, price: { amount: 1800, currency: 'usd' } }] }
}
export async function redeemPacks() {
  return {}
}
export async function fundFolder(seed: any, _k: any, label: string, counts: Record<string, number>) {
  await wait(600)
  const n = Object.values(counts)[0] ?? 0
  const c = cr()
  if (n > c.stock) throw new real.NeedsPieces({} as any)
  const key = keyOf(await (await import('@foundationforest/keys')).mainKey(seed, label))
  c.folders[key] = (c.folders[key] ?? 120000) + n * 50000
  c.stock -= n
  crSave(c)
  return { x: n * 50000 }
}
export async function payForPack() {
  await wait(400)
  return location.origin + location.pathname + '?paid=1'
}
