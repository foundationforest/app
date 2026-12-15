// The notify service, the Forest Foundation's, for the tests: services at the commit in SERVICES,
// fetched by ./services.sh, run in this process on loopback as its own tests run it, with its own
// stand-in for Resend and a clock the tests set (services/notify/test/world.ts). It is named
// https://notify.test, the origin its push addresses' endpoints start with, and a host started with
// `pushes` (test/host.ts) has that name in its push hosts and reaches it on loopback, so a host's
// pings land here. Imported by path from there, a path made at run time, so the type-check reads none
// of services/.

import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const at = (path: string) => new URL(`../services/notify/${path}`, import.meta.url)
if (!existsSync(at('src/notify.ts'))) throw new Error('notify is not here: run ./services.sh first')

type Sent = { to: string; subject: string; text: string; headers: Record<string, string> }
type Resend = { sent: Sent[]; contacts: Map<string, Record<string, unknown>>; url: string; start(): Promise<void>; close(): Promise<void> }
type Service = { listen(): Promise<string>; tick(): Promise<void>; idle(): Promise<void>; close(): Promise<void> }
const { Notify } = (await import(at('src/notify.ts').href)) as { Notify: new (options: object) => Service }
const { FakeResend } = (await import(at('test/world.ts').href)) as { FakeResend: new () => Resend }

/** The name a host pings it by, and its origin there. */
export const NOTIFY_NAME = 'notify.test'
export const NOTIFY_ORIGIN = `https://${NOTIFY_NAME}`
/** The time zone the tests give: Monterrey, UTC-6 all year. */
export const ZONE = 'America/Monterrey'
const HOUR = 3_600_000
const DAY = 24 * HOUR

/** 2026-12-14 at 04:00 in Monterrey, before the morning. */
const NIGHT = Date.UTC(2026, 11, 14, 10, 0)

export type NotifyRun = Awaited<ReturnType<typeof startNotify>>

/**
 * Notify on loopback: where the app reaches it (`url`); what a host is started with so it pings it
 * (`pushes`); the morning round run at the next 09:00 in Monterrey; the button of the newest link to
 * an email pressed; the morning emails sent to an email; a ping as a host sends one; the pings that
 * landed for a push address, and waiting for the next; and stopping it.
 */
export async function startNotify({ waitlist = false }: { waitlist?: boolean } = {}) {
  const resend = new FakeResend()
  await resend.start()
  const dir = mkdtempSync(join(tmpdir(), 'forest-app-notify-'))
  const clock = { now: NIGHT }
  const notify = new Notify({
    dataDir: dir,
    publicUrl: NOTIFY_ORIGIN,
    appUrl: 'https://app.forest.test',
    resendKey: 're_test',
    from: 'Forest <notifications@forest.foundation>',
    sendHour: 8,
    maxConfirmsADay: 1000,
    seenQuietSeconds: 20,
    maxWaitlistADay: 1000,
    ...(waitlist && { waitlistSegment: 'seg_waitlist' }),
    resendUrl: resend.url,
    now: () => clock.now,
    log: () => {},
  })
  const url = await notify.listen()

  // A host's pings: to https://notify.test, sent on to where it listens, each counted once answered.
  const pings: Array<{ address: string; status: number }> = []
  const waiting: Array<() => void> = []
  const pushFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const u = new URL(input instanceof Request ? input.url : String(input))
    if (u.origin !== NOTIFY_ORIGIN) throw new TypeError(`${u.origin} is not the notify service`)
    const res = await fetch(`${url}${u.pathname}`, init)
    pings.push({ address: u.pathname.slice('/p/'.length), status: res.status })
    for (const w of waiting.splice(0)) w()
    return res
  }) as typeof fetch

  /** Messages to an email: its confirmation messages, or its morning emails. */
  const to = (email: string, confirm: boolean) => resend.sent.filter((s) => s.to === email.toLowerCase() && s.subject.startsWith('Confirm') === confirm)

  return {
    url,
    clock,
    resend,
    pushes: { hosts: [NOTIFY_NAME], fetch: pushFetch },
    pings,
    /** Every ask's message sent, every request's work done. */
    idle: () => notify.idle(),
    /** The clock moved to the next 09:00 in Monterrey (15:00 UTC), and the morning round run. */
    async morning() {
      const nine = Math.floor(clock.now / DAY) * DAY + 15 * HOUR
      clock.now = nine > clock.now ? nine : nine + DAY
      await notify.tick()
      await notify.idle()
    },
    /** The confirmation messages sent to an email. */
    confirmations: (email: string) => to(email, true),
    /** The morning emails sent to an email. */
    news: (email: string) => to(email, false),
    /** The button on the newest confirm link to `email` pressed: whether its page says it is confirmed. */
    async press(email: string): Promise<number> {
      await notify.idle()
      const m = to(email, true).at(-1)
      if (!m) throw new Error(`no confirmation message to ${email}`)
      const link = new URL(/https:\/\/notify\.test\/v1\/confirm\?code=[A-Za-z0-9_-]+/.exec(m.text)![0])
      const res = await fetch(`${url}${link.pathname}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `code=${link.searchParams.get('code')}` })
      await res.body?.cancel()
      return res.status
    },
    /** A ping to a push address, as a host sends it: its status. */
    async ping(address: string): Promise<number> {
      const res = await pushFetch(`${NOTIFY_ORIGIN}/p/${address}`, { method: 'POST', headers: { ttl: '86400', urgency: 'high', topic: 'forest' }, redirect: 'error' })
      await res.body?.cancel()
      return res.status
    },
    /** The pings that landed for a push address. */
    pingsTo: (address: string) => pings.filter((p) => p.address === address),
    /**
     * Once `count` pings have landed for a push address, within `ms`: a host pings a folder at most once
     * every 10 seconds, and once more at their end if news came within them.
     */
    async pinged(address: string, count: number, ms = 15_000): Promise<void> {
      const until = Date.now() + ms
      const landed = () => pings.filter((p) => p.address === address).length
      while (landed() < count) {
        if (Date.now() > until) throw new Error(`${landed()} pings landed for this address, not ${count}`)
        await new Promise<void>((done) => {
          const timer = setTimeout(done, 200)
          waiting.push(() => (clearTimeout(timer), done()))
        })
      }
    },
    async stop() {
      await notify.close()
      await resend.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
