// A photo made smaller on the device before it is posted: drawn again, its long side at most
// LONG_SIDE pixels, as a JPEG at QUALITY. A phone's photo of 2 MB or more comes out at a few hundred
// KB, so it costs a few pieces instead of about fifteen (README.md, Credits). Drawing it again also
// drops everything the file held beside the picture, the place it was taken among it, and turns a
// WebP, which the host does not take, into a JPEG, which it does. A transparent part is drawn white.

import type { FileGiven } from '../../inside/index.ts'

/** The most pixels a photo's long side keeps: enough for any phone's screen. */
export const LONG_SIDE = 1600

/** The JPEG quality a photo is drawn at, from 0 to 1. */
export const QUALITY = 0.82

/** `photo`, any picture the browser reads, drawn again smaller as a JPEG, nothing else of the file kept. */
export async function smallerPhoto(photo: Blob): Promise<FileGiven> {
  const bitmap = await createImageBitmap(photo, { imageOrientation: 'from-image' })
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
  return { bytes: new Uint8Array(await blob.arrayBuffer()), type: 'image/jpeg' }
}
