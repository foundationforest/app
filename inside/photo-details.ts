// What a photo carries beside its picture, read from its bytes: a JPEG's segments and a PNG's chunks,
// each kept where it is part of the picture and named where it is not: Exif, with where the photo was
// taken where its GPS directory is there, XMP, IPTC, a comment, a PNG's text, any other block, and
// bytes after the picture's end. `photoWrong` says why a photo cannot go in a public listing, for
// the listing write to refuse it (listings.ts); `withoutDetails` leaves the picture alone, for
// readyPhoto (photos.ts). It runs in Node and in a browser. See README.md, Listings.

/** The types a listing's photo is: the two the hosts take that a browser draws. */
export const PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png']

/** A run of the bytes: kept, as part of the picture, or what it carries beside it, named. */
type Part = { from: number; to: number; detail: string | null }

const ascii = (b: Uint8Array, from: number, length: number) => String.fromCharCode(...b.subarray(from, from + length))
const startsWith = (b: Uint8Array, text: string) => b.length >= text.length && ascii(b, 0, text.length) === text

/** Whether an Exif block's TIFF bytes point to a GPS directory from their first one: tag 0x8825. */
function hasGps(tiff: Uint8Array): boolean {
  if (tiff.length < 8) return false
  const big = tiff[0] === 0x4d
  const u16 = (at: number) => (big ? (tiff[at]! << 8) | tiff[at + 1]! : tiff[at]! | (tiff[at + 1]! << 8))
  const u32 = (at: number) => (big ? u16(at) * 65_536 + u16(at + 2) : u16(at) + u16(at + 2) * 65_536)
  const first = u32(4)
  if (first + 2 > tiff.length) return false
  for (let i = 0, at = first + 2; i < u16(first) && at + 12 <= tiff.length; i++, at += 12) if (u16(at) === 0x8825) return true
  return false
}

const exif = (tiff: Uint8Array) => (hasGps(tiff) ? 'Exif, with where it was taken' : 'Exif')

/** What a JPEG block with marker `m` carries beside the picture, or null where it is part of it: JFIF, an ICC colour profile and Adobe's colour mark are. */
function jpegDetail(m: number, data: Uint8Array): string | null {
  if (m === 0xfe) return 'a comment'
  if (m < 0xe0 || m > 0xef) return null
  if (m === 0xe0 && startsWith(data, 'JFIF\0')) return null
  if (m === 0xe2 && startsWith(data, 'ICC_PROFILE\0')) return null
  if (m === 0xee && startsWith(data, 'Adobe')) return null
  if (m === 0xe1 && startsWith(data, 'Exif\0\0')) return exif(data.subarray(6))
  if (m === 0xe1 && startsWith(data, 'http://ns.adobe.com/')) return 'XMP'
  if (m === 0xed && startsWith(data, 'Photoshop 3.0\0')) return 'IPTC'
  return `an APP${m - 0xe0} block`
}

/** A JPEG's parts, from its start to its end and anything after, or null where the bytes are not one. */
function jpegParts(b: Uint8Array): Part[] | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null
  const parts: Part[] = [{ from: 0, to: 2, detail: null }]
  let at = 2
  for (;;) {
    if (b[at] !== 0xff) return null
    let m = at + 1
    while (b[m] === 0xff) m++
    const marker = b[m]
    if (marker === undefined) return null
    if (marker === 0xd9) {
      parts.push({ from: at, to: m + 1, detail: null })
      if (m + 1 < b.length) parts.push({ from: m + 1, to: b.length, detail: 'bytes after the picture' })
      return parts
    }
    if (marker === 0x00 || marker === 0xd8) return null
    // A restart marker, or TEM, stands alone.
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      parts.push({ from: at, to: m + 1, detail: null })
      at = m + 1
      continue
    }
    if (m + 3 > b.length) return null
    const length = (b[m + 1]! << 8) | b[m + 2]!
    let to = m + 1 + length
    if (length < 2 || to > b.length) return null
    const detail = jpegDetail(marker, b.subarray(m + 3, to))
    // A scan's coded data runs on to the next marker: 0xFF followed by neither 0x00 nor a restart.
    if (marker === 0xda) while (to < b.length && !(b[to] === 0xff && b[to + 1] !== 0x00 && !(b[to + 1]! >= 0xd0 && b[to + 1]! <= 0xd7))) to++
    parts.push({ from: at, to, detail })
    at = to
  }
}

/** The chunks a PNG's picture is made of: its pixels, colours, transparency, size and frames. */
const PNG_PICTURE = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'iCCP', 'sBIT', 'sRGB', 'cICP', 'mDCv', 'cLLI', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT'])
const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** What a PNG chunk of `type` carries beside the picture, or null where it is part of it. */
function pngDetail(type: string, data: Uint8Array): string | null {
  if (PNG_PICTURE.has(type)) return null
  if (type === 'eXIf') return exif(data)
  if (type === 'iTXt' && startsWith(data, 'XML:com.adobe.xmp\0')) return 'XMP'
  if (type === 'tEXt' || type === 'zTXt' || type === 'iTXt') return `text (${type})`
  return `a ${type} chunk`
}

/** A PNG's parts, from its start to its end and anything after, or null where the bytes are not one. A chunk's CRC is not checked. */
function pngParts(b: Uint8Array): Part[] | null {
  if (!PNG_START.every((v, i) => b[i] === v)) return null
  const parts: Part[] = [{ from: 0, to: 8, detail: null }]
  for (let at = 8; at + 12 <= b.length; ) {
    const length = ((b[at]! << 24) >>> 0) + (b[at + 1]! << 16) + (b[at + 2]! << 8) + b[at + 3]!
    const type = ascii(b, at + 4, 4)
    const to = at + 12 + length
    if (!/^[A-Za-z]{4}$/.test(type) || to > b.length) return null
    // An unknown chunk the picture needs (its first letter a capital) is no PNG this reads.
    if (/^[A-Z]/.test(type) && !PNG_PICTURE.has(type)) return null
    parts.push({ from: at, to, detail: pngDetail(type, b.subarray(at + 8, at + 8 + length)) })
    if (type === 'IEND') {
      if (to < b.length) parts.push({ from: to, to: b.length, detail: 'bytes after the picture' })
      return parts
    }
    at = to
  }
  return null
}

/** `bytes`, given as `type`, in parts; or why they are no photo a listing takes. */
function partsOf(bytes: Uint8Array, type: string): Part[] | string {
  if (!PHOTO_TYPES.includes(type)) return `it is ${type || 'of no type'}, and a listing’s photo is a JPEG or a PNG`
  const parts = type === 'image/jpeg' ? jpegParts(bytes) : pngParts(bytes)
  return parts ?? `its bytes are not the ${type === 'image/jpeg' ? 'JPEG' : 'PNG'} its type says`
}

/**
 * Why `bytes`, given as `type`, cannot go as a photo in a public listing, or null: not a JPEG or a
 * PNG, bytes that are not the one their type says, or more than the picture, every kind named once,
 * such as "it still carries more than the picture: Exif, with where it was taken, XMP".
 */
export function photoWrong(bytes: Uint8Array, type: string): string | null {
  const parts = partsOf(bytes, type)
  if (typeof parts === 'string') return parts
  const details = [...new Set(parts.flatMap((p) => (p.detail ? [p.detail] : [])))]
  return details.length ? `it still carries more than the picture: ${details.join(', ')}` : null
}

/** `bytes` with only the picture left, as `type`: the same bytes where nothing else was there. Bytes that are not a JPEG or a PNG are a programmer's mistake. */
export function withoutDetails(bytes: Uint8Array, type: string): Uint8Array {
  const parts = partsOf(bytes, type)
  if (typeof parts === 'string') throw new Error(`This photo cannot be read: ${parts}.`)
  if (parts.every((p) => p.detail === null)) return bytes
  const kept = parts.filter((p) => p.detail === null)
  const out = new Uint8Array(kept.reduce((n, p) => n + p.to - p.from, 0))
  let at = 0
  for (const p of kept) {
    out.set(bytes.subarray(p.from, p.to), at)
    at += p.to - p.from
  }
  return out
}
