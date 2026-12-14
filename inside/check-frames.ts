// The payment page and a check's page in a frame of the app's own page, so the person never leaves
// it, and how each frame ends. A frame ends by its own page's message, from that page's origin and
// that frame alone, never from anywhere else; or, where it cannot carry on, at the door: the same
// page opened on its own, which sends the person back by the return address, as with no frame. See
// README.md, The checks.
//
// - The payment page, the verifier's `GET /id/pay` (its README, The payment), says one thing,
//   `payment_done`, once the person has paid, and nothing before. So its frame counts as answering
//   once Stripe's form, a frame of its own, is inside it: a page may read how many frames a frame of
//   any origin holds (`length`).
// - A check's page, Didit's (Didit's docs, InContext iframe), says `{ type: 'didit:<event>', data }`.
//   Any of them answers. `didit:completed` ends the frame as done, whatever status it gives: Didit's
//   own last screen says the person is verified before the verifier has judged, so it is never waited
//   on, and the app never says it. `didit:cancelled` and `didit:close_request` end it as left. Didit
//   documents no message for a camera refused, so the camera is read from the app's own
//   permissions, where the browser keeps a refusal made inside its frame.

import { PAYMENT_DONE } from '../verifier/codes.ts'
import type { Offer } from './checks.ts'

/** What a frame of a check's page lets it use: the camera, the microphone, full screen, media that plays by itself and protected media, as Didit's own example frames it. */
export const CHECK_FRAME_ALLOW = 'camera; microphone; fullscreen; autoplay; encrypted-media'

/** What the payment page's frame lets it use: the Payment Request API, for Apple Pay and Google Pay (the verifier's README, The payment). */
export const PAY_FRAME_ALLOW = 'payment'

/** How long a frame has to answer before the person goes by the door: time for Stripe's or Didit's page to load on a slow phone's network. */
export const ANSWERS_WITHIN_MS = 20_000

/** How a frame ended: its page said the person is through; the person left it; or it cannot carry on, so the person goes to its page by the door. */
export type FrameEnd = 'done' | 'left' | 'door'

/** A frame as the app's page sees it, as an iframe element: its window, once it has one. */
export type Frame = { readonly contentWindow: unknown }

/** A message as the app's page gets it. */
type Message = { readonly origin: string; readonly source: unknown; readonly data: unknown }

/** A permission's state as the browser answers it, and its changes. */
type Permission = {
  readonly state: string
  addEventListener(type: 'change', listener: () => void): void
  removeEventListener(type: 'change', listener: () => void): void
}

/** The app's own window: where its frames' messages arrive, and its permissions. */
export type Around = {
  addEventListener(type: 'message', listener: (event: Message) => void): void
  removeEventListener(type: 'message', listener: (event: Message) => void): void
  readonly navigator?: { readonly permissions?: { query(descriptor: { name: string }): Promise<Permission> } }
}

/** What watching a frame takes: the app's window, this page's own unless given; the time the frame has to answer; and a signal that ends the watch as `left`, as the screens' own way out does. */
export type Watch = { around?: Around; within?: number; signal?: AbortSignal }

/** What one message from the frame's page says: it ends the frame, it only answers, or it says nothing this watch reads. */
type Said = FrameEnd | 'answers' | undefined

/**
 * The frame watched till it ends. Only a message from `origin` and from the frame's own window
 * counts. With no answer within the time, it ends at the door; where `stripeInside`, a frame inside
 * it by then is an answer; where `camera`, a camera the app's origin is refused ends it at the door
 * too.
 */
function watchFrame(frame: Frame, origin: string, how: Watch, read: (data: unknown) => Said, also: { stripeInside?: boolean; camera?: boolean }): Promise<FrameEnd> {
  const around = how.around ?? (globalThis as unknown as Around)
  return new Promise((resolve) => {
    const stops: (() => void)[] = []
    let over = false
    let answered = false
    const end = (as: FrameEnd) => {
      if (over) return
      over = true
      for (const stop of stops) stop()
      resolve(as)
    }

    const heard = (event: Message) => {
      if (event.origin !== origin || event.source === null || event.source !== frame.contentWindow) return
      const said = read(event.data)
      if (said === undefined) return
      answered = true
      if (said !== 'answers') end(said)
    }
    around.addEventListener('message', heard)
    stops.push(() => around.removeEventListener('message', heard))

    // Looked at once, when the time is up: by then the frame has answered, or holds Stripe's form.
    const stripeIn = () => Number((frame.contentWindow as { length?: unknown } | null)?.length) > 0
    const timer = setTimeout(() => answered || (also.stripeInside && stripeIn()) || end('door'), how.within ?? ANSWERS_WITHIN_MS)
    stops.push(() => clearTimeout(timer))

    if (also.camera) {
      // A browser that does not say (Firefox, for the camera): the screens' own way to the door is the way out.
      around.navigator?.permissions?.query({ name: 'camera' }).then(
        (camera) => {
          if (over) return
          const look = () => void (camera.state === 'denied' && end('door'))
          camera.addEventListener('change', look)
          stops.push(() => camera.removeEventListener('change', look))
          look()
        },
        () => undefined,
      )
    }

    if (how.signal) {
      const leave = () => end('left')
      if (how.signal.aborted) return leave()
      how.signal.addEventListener('abort', leave)
      stops.push(() => how.signal!.removeEventListener('abort', leave))
    }
  })
}

/**
 * The verifier's payment page, framed at the address `payInFrame` answered, watched till it ends:
 * `done` once `payment_done` comes from the verifier's origin and that frame, and from nowhere else;
 * then `beginIdCheck` opens the check. At `door`, the person pays on Stripe's own page instead
 * (`dropIdCheck`, then `payForIdCheck`).
 */
export function watchPayment(offer: Offer, frame: Frame, how: Watch = {}): Promise<FrameEnd> {
  return watchFrame(frame, new URL(offer.address).origin, how, (data) => (data === PAYMENT_DONE ? 'done' : undefined), { stripeInside: true })
}

/**
 * A check's page, framed at the page a step answered with `frame: true`, watched till it ends:
 * `done` once its page says the person is through, from its own origin and that frame; then
 * `continueChecks` finishes it. At `left`, the check stays under way; at `door`, the person goes to
 * the same page on its own, and comes back by the return address.
 */
export function watchCheck(page: string, frame: Frame, how: Watch = {}): Promise<FrameEnd> {
  return watchFrame(
    frame,
    new URL(page).origin,
    how,
    (data) => {
      const type = (data as { type?: unknown } | null)?.type
      if (typeof type !== 'string' || !type.startsWith('didit:')) return undefined
      if (type === 'didit:completed') return 'done'
      if (type === 'didit:cancelled' || type === 'didit:close_request') return 'left'
      return 'answers'
    },
    { camera: true },
  )
}
