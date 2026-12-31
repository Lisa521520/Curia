import { describe, expect, it } from 'vitest'
import { gifBytes, jpegBytes, pngBytes, webpBytes } from './image-fixtures'
import { ImageError, inspectImage } from './image-file'

const includes = (bytes: Uint8Array, needle: string) => Buffer.from(bytes).includes(Buffer.from(needle, 'latin1'))

describe('inspectImage', () => {
  it('reads format and size from the header of each accepted format', () => {
    expect(inspectImage(pngBytes(640, 480))).toMatchObject({ format: 'png', width: 640, height: 480 })
    expect(inspectImage(jpegBytes(1920, 1080))).toMatchObject({ format: 'jpg', width: 1920, height: 1080 })
    expect(inspectImage(gifBytes(32, 16))).toMatchObject({ format: 'gif', width: 32, height: 16 })
    expect(inspectImage(webpBytes(800, 600))).toMatchObject({ format: 'webp', width: 800, height: 600 })
  })

  it('drops text chunks and EXIF, keeping the rest byte for byte', () => {
    const png = pngBytes(10, 10, [{ type: 'tEXt', data: 'Author\u0000me' }, { type: 'eXIf', data: 'GPS 31.2N' }])
    const cleanPng = inspectImage(png).bytes
    expect(includes(cleanPng, 'GPS')).toBe(false)
    expect(Buffer.from(cleanPng)).toEqual(Buffer.from(pngBytes(10, 10)))

    const jpeg = inspectImage(jpegBytes(10, 10, { exif: 'GPS 31.2N' })).bytes
    expect(includes(jpeg, 'GPS')).toBe(false)
    expect(Buffer.from(jpeg)).toEqual(Buffer.from(jpegBytes(10, 10)))
  })

  it('drops GIF comments and XMP, keeping image, control and loop extensions byte for byte', () => {
    const base = gifBytes(32, 16, { loop: 0 })
    const tagged = gifBytes(32, 16, {
      loop: 0,
      comment: `GPS 31.2N ${'x'.repeat(300)}`,
      xmp: '<?xpacket begin=""?><x:xmpmeta>GPS 31.2N</x:xmpmeta><?xpacket end="w"?>'
    })
    expect(includes(tagged, 'GPS')).toBe(true)
    expect(includes(tagged, 'XMP DataXMP')).toBe(true)
    const facts = inspectImage(tagged)
    expect(facts).toMatchObject({ format: 'gif', width: 32, height: 16 })
    expect(includes(facts.bytes, 'GPS')).toBe(false)
    expect(includes(facts.bytes, 'XMP')).toBe(false)
    expect(Buffer.from(facts.bytes)).toEqual(Buffer.from(base))
    expect(includes(facts.bytes, 'NETSCAPE2.0')).toBe(true)
    expect(includes(facts.bytes, 'GIF89a')).toBe(true)
    // Metadata-free bytes pass through unchanged, and cleaned bytes stay clean when read again.
    expect(Buffer.from(inspectImage(base).bytes)).toEqual(Buffer.from(base))
    expect(Buffer.from(inspectImage(facts.bytes).bytes)).toEqual(Buffer.from(facts.bytes))
  })

  it('drops WebP EXIF and XMP chunks, clears their VP8X flags and rewrites the RIFF length', () => {
    const base = webpBytes(640, 480, { alpha: true, icc: 'ICC profile' })
    const tagged = webpBytes(640, 480, {
      alpha: true,
      icc: 'ICC profile',
      exif: 'Exif\u0000\u0000GPS 31.2N home',
      xmp: '<x:xmpmeta>GPS 31.2N</x:xmpmeta>'
    })
    expect(includes(tagged, 'GPS')).toBe(true)
    expect(tagged[20]).toBe(0x3c)
    const facts = inspectImage(tagged)
    expect(facts).toMatchObject({ format: 'webp', width: 640, height: 480 })
    expect(includes(facts.bytes, 'GPS')).toBe(false)
    expect(includes(facts.bytes, 'Exif')).toBe(false)
    expect(includes(facts.bytes, 'xmpmeta')).toBe(false)
    expect(includes(facts.bytes, 'ICCP')).toBe(true)
    expect(includes(facts.bytes, 'ALPH')).toBe(true)
    expect(Buffer.from(facts.bytes)).toEqual(Buffer.from(base))
    // ICC and alpha are still advertised; EXIF and XMP are not.
    expect(facts.bytes[20]).toBe(0x30)
    expect(Buffer.from(facts.bytes).readUInt32LE(4)).toBe(facts.bytes.byteLength - 8)
    expect(Buffer.from(inspectImage(base).bytes)).toEqual(Buffer.from(base))
    expect(Buffer.from(inspectImage(facts.bytes).bytes)).toEqual(Buffer.from(facts.bytes))
  })

  it('strips metadata from simple, lossless and animated WebP without touching their frames', () => {
    const plain = webpBytes(16, 12, { simple: true })
    const tagged = webpBytes(16, 12, { simple: true, exif: 'GPS 31.2N', xmp: '<x:xmpmeta>GPS 31.2N</x:xmpmeta>' })
    expect(inspectImage(tagged)).toMatchObject({ format: 'webp', width: 16, height: 12 })
    expect(Buffer.from(inspectImage(tagged).bytes)).toEqual(Buffer.from(plain))

    const lossless = webpBytes(7, 5, { lossless: true })
    const losslessTagged = webpBytes(7, 5, { lossless: true, xmp: '<x:xmpmeta>GPS 31.2N</x:xmpmeta>' })
    const losslessFacts = inspectImage(losslessTagged)
    expect(losslessFacts).toMatchObject({ format: 'webp', width: 7, height: 5 })
    expect(includes(losslessFacts.bytes, 'GPS')).toBe(false)
    expect(Buffer.from(losslessFacts.bytes)).toEqual(Buffer.from(lossless))

    const animated = webpBytes(64, 64, { animation: true })
    const animatedTagged = webpBytes(64, 64, { animation: true, exif: 'Exif\u0000\u0000GPS 31.2N', xmp: '<x:xmpmeta>GPS 31.2N</x:xmpmeta>' })
    expect(includes(animatedTagged, 'ANMF')).toBe(true)
    const animatedFacts = inspectImage(animatedTagged)
    expect(animatedFacts).toMatchObject({ format: 'webp', width: 64, height: 64 })
    expect(Buffer.from(animatedFacts.bytes)).toEqual(Buffer.from(animated))
    expect(includes(animatedFacts.bytes, 'ANIM')).toBe(true)
    expect(includes(animatedFacts.bytes, 'ANMF')).toBe(true)
    expect(includes(animatedFacts.bytes, 'GPS')).toBe(false)
    // Animation flag stays; EXIF and XMP flags are gone.
    expect(animatedFacts.bytes[20]).toBe(0x02)
  })

  it('refuses what is not one of the four formats, including SVG and a renamed text file', () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
    expect(() => inspectImage(svg)).toThrow(ImageError)
    expect(() => inspectImage(Buffer.from('not really a png'))).toThrow(/only PNG/)
    expect(() => inspectImage(pngBytes(10, 10).subarray(0, 30))).toThrow(/not a readable/)
    expect(() => inspectImage(gifBytes(10, 10).subarray(0, 15))).toThrow(/not a readable/)
    expect(() => inspectImage(webpBytes(10, 10).subarray(0, 25))).toThrow(/not a readable/)
  })

  it('refuses dimensions no screenshot has, before anything decodes them', () => {
    expect(() => inspectImage(pngBytes(20_000, 10))).toThrow(expect.objectContaining({ problem: 'too-many-pixels' }))
    expect(() => inspectImage(pngBytes(8_000, 8_000))).toThrow(expect.objectContaining({ problem: 'too-many-pixels' }))
    expect(() => inspectImage(pngBytes(0, 10))).toThrow(ImageError)
  })
})
