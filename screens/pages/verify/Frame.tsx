// A check's page, or the payment page, framed in the app's page (inside/check-frames.ts): a Close at
// the top left, the page under it, and for a check, "Secured by Didit" and the way to the same page
// on its own, for a camera that does not work here. The inside says how a frame ended: done, left
// (Close, or the page's own way out), or the door (no answer in time, the camera refused).

import { useEffect, useRef } from 'react'

import { CHECK_FRAME_ALLOW, type FrameEnd, type Offer, PAY_FRAME_ALLOW, watchCheck, watchPayment } from '../../../inside/index.ts'
import { Icon } from '../../icons.tsx'

type Watcher = (frame: HTMLIFrameElement, signal: AbortSignal) => Promise<FrameEnd>

function Framed({ src, allow, bar, title, watch, onEnd, foot }: { src: string; allow: string; bar: string; title: string; watch: Watcher; onEnd: (end: FrameEnd) => void; foot?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const leave = useRef<() => void>(() => undefined)
  const ended = useRef(onEnd)
  ended.current = onEnd
  useEffect(() => {
    const stop = new AbortController()
    let live = true
    leave.current = () => stop.abort()
    void watch(frame.current!, stop.signal).then((end) => live && ended.current(end))
    return () => {
      live = false
      stop.abort()
    }
  }, [src, watch])
  return (
    <main className="frame-screen">
      <div className="frame-bar">
        <button type="button" className="close-x" aria-label="Close" onClick={() => leave.current()}>
          <Icon name="x" size={21} />
        </button>
        <span aria-hidden="true">{bar}</span>
      </div>
      <iframe ref={frame} src={src} allow={allow} title={title} />
      {foot && (
        <div className="frame-foot">
          <span className="small-print">Secured by Didit</span>
          <button type="button" className="text-link small" onClick={() => ended.current('door')}>
            Camera not working? Open the check in its own page
          </button>
        </div>
      )}
    </main>
  )
}

/** A check's page in a frame: `bar` names it over the frame. */
export function CheckFrame({ page, bar, title, onEnd }: { page: string; bar: string; title: string; onEnd: (end: FrameEnd) => void }) {
  const watch = useRef<Watcher>((frame, signal) => watchCheck(page, frame, { signal }))
  return <Framed src={page} allow={CHECK_FRAME_ALLOW} bar={bar} title={title} watch={watch.current} onEnd={onEnd} foot />
}

/** The verifier's payment page in a frame. */
export function PayFrame({ url, offer, onEnd }: { url: string; offer: Offer; onEnd: (end: FrameEnd) => void }) {
  const watch = useRef<Watcher>((frame, signal) => watchPayment(offer, frame, { signal }))
  return <Framed src={url} allow={PAY_FRAME_ALLOW} bar="Pay" title="Pay for the ID check" watch={watch.current} onEnd={onEnd} />
}
