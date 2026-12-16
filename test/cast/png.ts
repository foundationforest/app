// A test listing's photo: a PNG drawn by code, one plain colour with the word "test" in white, in a
// 5×7 bitmap font drawn large. Its chunks are only IHDR, IDAT and IEND, the picture and nothing
// beside it, so the listing write's photo check takes it as it is (inside/photo-details.ts). A
// colour compresses to almost nothing: a few KB.

import { crc32, deflateSync } from 'node:zlib'

const WIDTH = 480
const HEIGHT = 320
const SCALE = 12

/** The three letters of "test", 5 columns by 7 rows each. */
const GLYPHS: { [letter: string]: string[] } = {
  t: ['..#..', '..#..', '#####', '..#..', '..#..', '..#..', '...##'],
  e: ['.....', '.###.', '#...#', '#####', '#....', '#...#', '.###.'],
  s: ['.....', '.####', '#....', '.###.', '....#', '....#', '####.'],
}

/** The word's pixels, 23 columns by 7 rows: whether each is ink. */
const WORD: boolean[][] = Array.from({ length: 7 }, (_, row) =>
  [...'test'].flatMap((letter, i) => [...(i ? '.' : ''), ...GLYPHS[letter]![row]!].map((c) => c === '#')),
)

function chunk(type: string, data: Uint8Array): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'latin1')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, crc])
}

/** The PNG for a colour, `[r, g, b]` each 0 to 255: the colour, and "test" in white in its middle. */
export function testPng(colour: readonly [number, number, number]): Uint8Array {
  const left = Math.floor((WIDTH - WORD[0]!.length * SCALE) / 2)
  const top = Math.floor((HEIGHT - WORD.length * SCALE) / 2)
  const rows = Buffer.alloc(HEIGHT * (1 + WIDTH * 3))
  for (let y = 0; y < HEIGHT; y++) {
    const at = y * (1 + WIDTH * 3)
    // Each row starts with its filter byte, 0: none.
    for (let x = 0; x < WIDTH; x++) {
      const ink = WORD[Math.floor((y - top) / SCALE)]?.[Math.floor((x - left) / SCALE)] === true && y >= top && x >= left
      rows.set(ink ? [255, 255, 255] : colour, at + 1 + x * 3)
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(WIDTH, 0)
  header.writeUInt32BE(HEIGHT, 4)
  // 8 bits a sample, colour type 2 (RGB), compression 0, filter 0, no interlace.
  header.set([8, 2, 0, 0, 0], 8)
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return new Uint8Array(Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', new Uint8Array())]))
}
