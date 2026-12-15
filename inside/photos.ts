// A photo a person picked, made ready to send in a listing, in a browser: drawn again, its long side
// at most LONG_SIDE pixels, as a JPEG at QUALITY. A phone's photo of 2 MB or more comes out at a few
// hundred KB, so it costs a few pieces instead of about fifteen (README.md, Credits). Drawing it
// again drops everything the file held beside the picture, the place it was taken among it, and
// turns a WebP, which the host does not take, into a JPEG, which it does; whatever the browser's own
// JPEG holds beside the picture is then taken out (withoutDetails), so the listing write, which
// refuses a photo that carries any (listings.ts), takes it. A transparent part is drawn white.

import type { FileGiven } from './folders.ts'
import { withoutDetails } from './photo-details.ts'

/** The most pixels a photo's long side keeps: enough for any phone's screen. */
export const LONG_SIDE = 1600

/** The JPEG quality a photo is drawn at, from 0 to 1. */
export const QUALITY = 0.82

/** `picked`, any picture the browser reads, as bytes ready to send: drawn again smaller as a JPEG, with nothing else of the file kept. Only a browser draws: in Node it throws. */
export async function readyPhoto(picked: Blob): Promise<FileGiven> {
  if (typeof createImageBitmap !== 'function') throw new Error('A photo is made ready in a browser, which draws it.')
  const bitmap = await createImageBitmap(picked, { imageOrientation: 'from-image' })
  const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(width, height) : Object.assign(document.createElement('canvas'), { width, height })
  const draw = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null
  if (!draw) throw new Error('This browser cannot draw a photo.')
  draw.fillStyle = '#ffffff'
  draw.fillRect(0, 0, width, height)
  draw.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const blob =
    'convertToBlob' in canvas
      ? await canvas.convertToBlob({ type: 'image/jpeg', quality: QUALITY })
      : await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', QUALITY))
  if (!blob) throw new Error('This browser could not make the photo smaller.')
  // The browser's own JPEG may hold more than the picture, as Exif: taken out, so what goes is the picture alone.
  return { bytes: withoutDetails(new Uint8Array(await blob.arrayBuffer()), 'image/jpeg'), type: 'image/jpeg' }
}
