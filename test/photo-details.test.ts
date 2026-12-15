// What a photo carries beside its picture (inside/photo-details.ts): a clean JPEG and PNG pass as they
// are; Exif with where it was taken, Exif without, XMP, IPTC, a comment, another block, a PNG's text,
// its Exif and bytes after the picture are each named, and taken out with the picture left byte for
// byte; a type that is no JPEG or PNG, and bytes that are not what their type says, are refused.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { photoWrong, withoutDetails } from '../inside/photo-details.ts'
import { block, chunk, comment, exifAlone, exifWithPlace, jpegOf, pngOf, pngText, withBlocks, xmp } from './photo-bytes.ts'

const MORE = 'it still carries more than the picture: '

test('a clean JPEG and a clean PNG pass, and are left as they are', () => {
  const jpeg = jpegOf(5_000)
  assert.equal(jpeg.length, 5_000)
  const colour = block(0xe2, new TextEncoder().encode('ICC_PROFILE\0\x01\x01profile'))
  const png = pngOf(chunk('sRGB', new Uint8Array([0])), chunk('pHYs', new Uint8Array(9)))
  for (const [bytes, type] of [[jpeg, 'image/jpeg'], [withBlocks(jpeg, colour), 'image/jpeg'], [png, 'image/png']] as const) {
    assert.equal(photoWrong(bytes, type), null)
    assert.equal(withoutDetails(bytes, type), bytes, 'the same bytes, not a copy')
  }
})

test('each kind of thing beside the picture is named once, and taken out with the picture left byte for byte', () => {
  const jpeg = jpegOf(5_000)
  const cases: [Uint8Array, string, string][] = [
    [withBlocks(jpeg, exifWithPlace()), 'image/jpeg', 'Exif, with where it was taken'],
    [withBlocks(jpeg, exifAlone()), 'image/jpeg', 'Exif'],
    [withBlocks(jpeg, xmp(), comment(), xmp()), 'image/jpeg', 'XMP, a comment'],
    [withBlocks(jpeg, block(0xed, new TextEncoder().encode('Photoshop 3.0\0iptc'))), 'image/jpeg', 'IPTC'],
    [withBlocks(jpeg, block(0xe2, new TextEncoder().encode('MPF\0'))), 'image/jpeg', 'an APP2 block'],
    [new Uint8Array([...jpeg, ...jpegOf(40)]), 'image/jpeg', 'bytes after the picture'],
    [pngOf(pngText('tEXt', 'Comment'), pngText('zTXt', 'Location')), 'image/png', 'text (tEXt), text (zTXt)'],
    [pngOf(pngText('iTXt', 'XML:com.adobe.xmp')), 'image/png', 'XMP'],
    [pngOf(chunk('eXIf', exifWithPlace().subarray(10))), 'image/png', 'Exif, with where it was taken'],
    [pngOf(chunk('tIME', new Uint8Array(7))), 'image/png', 'a tIME chunk'],
  ]
  for (const [bytes, type, named] of cases) {
    assert.equal(photoWrong(bytes, type), MORE + named, named)
    const left = withoutDetails(bytes, type)
    assert.equal(photoWrong(left, type), null, `${named}: taken out`)
    if (type === 'image/jpeg') assert.deepEqual(left, jpeg, `${named}: the picture left, byte for byte`)
  }
  const text = pngText('tEXt', 'Comment')
  const png = pngOf(text)
  assert.deepEqual(withoutDetails(png, 'image/png'), new Uint8Array([...png.subarray(0, 33), ...png.subarray(33 + text.length)]), 'a PNG’s other chunks, as they were')
})

test('a type that is no JPEG or PNG, and bytes that are not what their type says, are refused', () => {
  const jpeg = jpegOf(100)
  assert.equal(photoWrong(jpeg, 'image/webp'), 'it is image/webp, and a listing’s photo is a JPEG or a PNG')
  assert.equal(photoWrong(jpeg, 'video/mp4'), 'it is video/mp4, and a listing’s photo is a JPEG or a PNG')
  assert.equal(photoWrong(jpeg, ''), 'it is of no type, and a listing’s photo is a JPEG or a PNG')
  assert.equal(photoWrong(jpeg, 'image/png'), 'its bytes are not the PNG its type says')
  assert.equal(photoWrong(pngOf(), 'image/jpeg'), 'its bytes are not the JPEG its type says')
  assert.equal(photoWrong(jpeg.subarray(0, 60), 'image/jpeg'), 'its bytes are not the JPEG its type says', 'cut short: no end')
  assert.equal(photoWrong(new Uint8Array([1, 2, 3]), 'image/jpeg'), 'its bytes are not the JPEG its type says')
  const png = pngOf()
  assert.equal(photoWrong(png.subarray(0, png.length - 12), 'image/png'), 'its bytes are not the PNG its type says', 'cut short: no IEND')
  assert.throws(() => withoutDetails(jpeg, 'image/webp'), /^Error: This photo cannot be read: it is image\/webp/)
})
