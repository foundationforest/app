// Photos as bytes, for the tests in Node and in the browser harness: a JPEG of an exact size, the
// size the hosts charge by, laid out as a JPEG is, its coded data random; a PNG of a few chunks; and
// the blocks a camera or an editor puts beside the picture: Exif with where the photo was taken, XMP,
// a comment, a PNG's text. Nothing here decodes a picture: these are what the inside's photo check
// reads (inside/photo-details.ts), not pictures to look at.

const encode = (text: string) => new TextEncoder().encode(text)

/** Random bytes with no 0xFF among them, so none is read as a JPEG marker. */
function coded(size: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size)
  for (let i = 0; i < size; i += 65_536) crypto.getRandomValues(bytes.subarray(i, i + 65_536))
  return bytes.map((b) => (b === 0xff ? 0xfe : b))
}

/** A JPEG block: its marker, its length and `data`. */
export function block(marker: number, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const length = data.length + 2
  return new Uint8Array([0xff, marker, length >> 8, length & 255, ...data])
}

/** A JPEG of exactly `size` bytes, at least 32: its start, JFIF, one scan of random coded data and its end. Nothing beside the picture. */
export function jpegOf(size: number): Uint8Array<ArrayBuffer> {
  if (size < 32) throw new Error('A JPEG here is at least 32 bytes.')
  const jfif = block(0xe0, new Uint8Array([...encode('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]))
  const scan = block(0xda, new Uint8Array([1, 1, 0, 0, 0x3f, 0]))
  return new Uint8Array([0xff, 0xd8, ...jfif, ...scan, ...coded(size - 32), 0xff, 0xd9])
}

/** `jpeg` with `blocks` after its start, as a camera puts them. */
export function withBlocks(jpeg: Uint8Array, ...blocks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  return new Uint8Array([...jpeg.subarray(0, 2), ...blocks.flatMap((b) => [...b]), ...jpeg.subarray(2)])
}

/** Text standing in for where a photo was taken, after its Exif, so a test can look for it in the bytes. */
export const PLACE = 'forest-test-place 40.4168 -3.7038'

/**
 * Exif's TIFF bytes, big-endian: a first directory pointing to a GPS one, which holds a latitude,
 * 40° 25' N, then PLACE.
 */
function tiffWithPlace(): Uint8Array<ArrayBuffer> {
  const u16 = (n: number) => [n >> 8, n & 255]
  const u32 = (n: number) => [...u16(n >>> 16), ...u16(n & 0xffff)]
  const entry = (tag: number, type: number, count: number, value: number[]) => [...u16(tag), ...u16(type), ...u32(count), ...value]
  const first = [...u16(1), ...entry(0x8825, 4, 1, u32(26)), ...u32(0)]
  const gps = [...u16(2), ...entry(0x0001, 2, 2, [0x4e, 0, 0, 0]), ...entry(0x0002, 5, 3, u32(56)), ...u32(0)]
  const latitude = [...u32(40), ...u32(1), ...u32(25), ...u32(1), ...u32(0), ...u32(1)]
  return new Uint8Array([0x4d, 0x4d, 0, 42, ...u32(8), ...first, ...gps, ...latitude, ...encode(PLACE)])
}

/** An APP1 block of Exif with where the photo was taken, as a phone's camera writes one. */
export const exifWithPlace = () => block(0xe1, new Uint8Array([...encode('Exif\0\0'), ...tiffWithPlace()]))
/** An APP1 block of Exif with no GPS directory. */
export const exifAlone = () => block(0xe1, new Uint8Array([...encode('Exif\0\0'), 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0]))
/** An APP1 block of XMP. */
export const xmp = () => block(0xe1, encode('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/"/>'))
/** A comment block. */
export const comment = () => block(0xfe, encode('taken at home'))

/** A PNG chunk: its length, type and `data`, its CRC left at zero (the check reads none). */
export function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const n = data.length
  return new Uint8Array([n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255, ...encode(type), ...data, 0, 0, 0, 0])
}

/** A PNG: its start, a header, `chunks`, random pixel data and its end. */
export function pngOf(...chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const header = chunk('IHDR', new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]))
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...header, ...chunks.flatMap((c) => [...c]), ...chunk('IDAT', coded(64)), ...chunk('IEND', new Uint8Array())])
}

/** A PNG text chunk of `type`, tEXt, zTXt or iTXt, with `keyword`. */
export const pngText = (type: string, keyword: string) => chunk(type, encode(`${keyword}\0${type === 'iTXt' ? '\0\0\0\0' : ''}somewhere`))
