// A page in one of the test page's frames, the way the screens can take a check or a payment without
// leaving the app's page: shown, watched till it ends (inside/check-frames.ts), then emptied and
// hidden. The page's own steps say what each end means.

import type { FrameEnd } from '../inside/index.ts'
import { $ } from './steps.ts'

/** `page` in the frame `id`, allowed `allow`, watched by `watch` till it ends; the frame emptied after. */
export async function inFrame(id: string, page: string, allow: string, watch: (frame: HTMLIFrameElement) => Promise<FrameEnd>): Promise<FrameEnd> {
  const frame = $<HTMLIFrameElement>(id)
  // Before its page loads: what a frame may use is fixed as it navigates.
  frame.allow = allow
  frame.src = page
  frame.hidden = false
  try {
    return await watch(frame)
  } finally {
    frame.hidden = true
    frame.src = 'about:blank'
  }
}
