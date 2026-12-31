// What core accepts as an image, decided from the bytes alone: the extension and the MIME
// type a client or tracker claims are never trusted. Only the container structure is read;
// nothing is decoded, and every format is rewritten without the metadata that can carry a
// location, a device or free text.

export type ImageFormat = 'png' | 'jpg' | 'gif' | 'webp'

export const IMAGE_MIME: Record<ImageFormat, 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp'> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp'
}

export type ImageFacts = {
  format: ImageFormat
  width: number
  height: number
  // The bytes to keep: metadata that can carry a location or a device (EXIF, text chunks) removed.
  bytes: Uint8Array
}

export type ImageProblem = 'not-image' | 'too-many-pixels'

export class ImageError extends Error {
  constructor(
    readonly problem: ImageProblem,
    message: string
  ) {
    super(message)
    this.name = 'ImageError'
  }
}

// Far beyond any screenshot, and small enough that decoding one cannot exhaust a client.
const MAX_PIXELS = 40_000_000
const MAX_SIDE = 16_384

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
// Text and EXIF chunks; everything else, including colour profiles, stays.
const PNG_METADATA = new Set(['tEXt', 'iTXt', 'zTXt', 'eXIf'])
// APP1 is EXIF and XMP, APP13 Photoshop's IPTC block, COM a free-form comment.
const JPEG_METADATA = new Set([0xe1, 0xed, 0xfe])
// EXIF and XMP chunks; ICC profiles, alpha, animation and image data stay.
const WEBP_METADATA = new Set(['EXIF', 'XMP '])
const WEBP_FLAG_EXIF = 0x08
const WEBP_FLAG_XMP = 0x04
// The XMP Application Extension in GIF does not use sub-blocks: this fixed trailer ends it.
const GIF_XMP_TRAILER = [0x01, 0xff, 0xfe, 0xfd, 0xfc, 0xfb, 0xfa, 0xf9, 0xf8, 0xf7, 0xf6, 0xf5, 0xf4, 0xf3, 0xf2, 0xf1, 0xf0, 0x00]
const GIF_XMP_APP_ID = 'XMP DataXMP'

const startsWith = (bytes: Uint8Array, prefix: readonly number[], at = 0) =>
  prefix.every((value, index) => bytes[at + index] === value)
const ascii = (bytes: Uint8Array, from: number, length: number) =>
  String.fromCharCode(...bytes.subarray(from, from + length))
const uint32 = (bytes: Uint8Array, at: number) =>
  ((bytes[at] ?? 0) * 2 ** 24) + (((bytes[at + 1] ?? 0) << 16) | ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0))
const uint16 = (bytes: Uint8Array, at: number) => ((bytes[at] ?? 0) << 8) | (bytes[at + 1] ?? 0)
const uint16le = (bytes: Uint8Array, at: number) => (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8)
const uint24le = (bytes: Uint8Array, at: number) => uint16le(bytes, at) | ((bytes[at + 2] ?? 0) << 16)
const uint32le = (bytes: Uint8Array, at: number) =>
  (bytes[at] ?? 0) + (bytes[at + 1] ?? 0) * 2 ** 8 + (bytes[at + 2] ?? 0) * 2 ** 16 + (bytes[at + 3] ?? 0) * 2 ** 24
const setUint32le = (bytes: Uint8Array, at: number, value: number) => {
  bytes[at] = value & 0xff
  bytes[at + 1] = (value >>> 8) & 0xff
  bytes[at + 2] = (value >>> 16) & 0xff
  bytes[at + 3] = (value >>> 24) & 0xff
}

const unreadable = (what: string) => new ImageError('not-image', `not a readable ${what}`)

function findBytes(bytes: Uint8Array, needle: readonly number[], from: number): number {
  for (let at = from; at + needle.length <= bytes.byteLength; at += 1) {
    if (startsWith(bytes, needle, at)) return at
  }
  return -1
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.byteLength
  }
  return out
}

function png(bytes: Uint8Array): ImageFacts {
  if (ascii(bytes, 12, 4) !== 'IHDR') {
    throw unreadable('PNG')
  }
  const width = uint32(bytes, 16)
  const height = uint32(bytes, 20)
  const kept: Uint8Array[] = [bytes.subarray(0, 8)]
  let at = 8
  let ended = false
  while (at + 12 <= bytes.byteLength) {
    const length = uint32(bytes, at)
    const type = ascii(bytes, at + 4, 4)
    const end = at + 12 + length
    if (end > bytes.byteLength) {
      throw unreadable('PNG')
    }
    if (!PNG_METADATA.has(type)) {
      kept.push(bytes.subarray(at, end))
    }
    at = end
    if (type === 'IEND') {
      ended = true
      break
    }
  }
  if (!ended) {
    throw unreadable('PNG')
  }
  return { format: 'png', width, height, bytes: concat(kept) }
}

// Start-of-frame markers carry the size; the others (DHT C4, JPG C8, DAC CC) share the range.
const isStartOfFrame = (marker: number) => marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)

function jpeg(bytes: Uint8Array): ImageFacts {
  const kept: Uint8Array[] = [bytes.subarray(0, 2)]
  let at = 2
  let width = 0
  let height = 0
  while (at + 4 <= bytes.byteLength) {
    if (bytes[at] !== 0xff) {
      throw unreadable('JPEG')
    }
    const marker = bytes[at + 1] ?? 0
    // A fill byte before a marker; the marker itself comes next.
    if (marker === 0xff) {
      at += 1
      continue
    }
    // Markers without a length (RSTn, TEM) carry no segment.
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      kept.push(bytes.subarray(at, at + 2))
      at += 2
      continue
    }
    const end = at + 2 + uint16(bytes, at + 2)
    if (end > bytes.byteLength) {
      throw unreadable('JPEG')
    }
    if (isStartOfFrame(marker)) {
      height = uint16(bytes, at + 5)
      width = uint16(bytes, at + 7)
    }
    if (marker === 0xda) {
      // Start of scan: the entropy-coded data runs to the end; keep it as it is.
      kept.push(bytes.subarray(at))
      break
    }
    if (!JPEG_METADATA.has(marker)) {
      kept.push(bytes.subarray(at, end))
    }
    at = end
  }
  if (width === 0 || height === 0) {
    throw unreadable('JPEG')
  }
  return { format: 'jpg', width, height, bytes: concat(kept) }
}

// The offset just past a GIF data sub-block chain, including its zero-length terminator.
function skipGifSubBlocks(bytes: Uint8Array, at: number): number {
  while (at < bytes.byteLength) {
    const size = bytes[at] ?? 0
    at += 1 + size
    if (at > bytes.byteLength) throw unreadable('GIF')
    if (size === 0) return at
  }
  throw unreadable('GIF')
}

function skipGifXmp(bytes: Uint8Array, at: number): number {
  // The packet runs raw until the magic trailer, which some writers pad with zero bytes.
  const found = findBytes(bytes, GIF_XMP_TRAILER, at)
  if (found >= 0) {
    let end = found + GIF_XMP_TRAILER.length
    while (bytes[end] === 0) end += 1
    return end
  }
  // A producer may still have framed the packet as ordinary sub-blocks; accept that layout.
  return skipGifSubBlocks(bytes, at)
}

function gif(bytes: Uint8Array): ImageFacts {
  if (bytes.byteLength < 13) throw unreadable('GIF')
  const width = uint16le(bytes, 6)
  const height = uint16le(bytes, 8)
  const screen = bytes[10] ?? 0
  let at = 13
  if (screen & 0x80) {
    at += 3 * (1 << ((screen & 0x07) + 1))
    if (at > bytes.byteLength) throw unreadable('GIF')
  }
  const kept: Uint8Array[] = [bytes.subarray(0, at)]
  let ended = false
  while (at < bytes.byteLength) {
    const marker = bytes[at] ?? 0
    if (marker === 0x3b) {
      kept.push(bytes.subarray(at, at + 1))
      ended = true
      break
    }
    if (marker === 0x2c) {
      // Image descriptor: 10 fixed bytes, an optional local colour table, one LZW code-size
      // byte, then the image's data sub-blocks.
      if (at + 10 > bytes.byteLength) throw unreadable('GIF')
      const local = bytes[at + 9] ?? 0
      let next = at + 10
      if (local & 0x80) next += 3 * (1 << ((local & 0x07) + 1))
      if (next + 1 > bytes.byteLength) throw unreadable('GIF')
      next = skipGifSubBlocks(bytes, next + 1)
      kept.push(bytes.subarray(at, next))
      at = next
      continue
    }
    if (marker === 0x21) {
      if (at + 2 > bytes.byteLength) throw unreadable('GIF')
      const label = bytes[at + 1] ?? 0
      let next: number
      if (label === 0xfe) {
        // Comment Extension: free-form text that can hold anything.
        next = skipGifSubBlocks(bytes, at + 2)
      } else if (label === 0xff) {
        // Application Extension: an 11-byte identifier then data. XMP goes; loop counts and
        // other animation data stay.
        const size = bytes[at + 2] ?? 0
        if (size !== 11 || at + 14 > bytes.byteLength) throw unreadable('GIF')
        if (ascii(bytes, at + 3, 11) === GIF_XMP_APP_ID) {
          next = skipGifXmp(bytes, at + 14)
        } else {
          next = skipGifSubBlocks(bytes, at + 2)
          kept.push(bytes.subarray(at, next))
        }
      } else {
        next = skipGifSubBlocks(bytes, at + 2)
        kept.push(bytes.subarray(at, next))
      }
      at = next
      continue
    }
    throw unreadable('GIF')
  }
  if (!ended) throw unreadable('GIF')
  return { format: 'gif', width, height, bytes: concat(kept) }
}

type WebPChunk = { fourcc: string; start: number; size: number; data: number }

function webpChunks(bytes: Uint8Array): WebPChunk[] {
  const chunks: WebPChunk[] = []
  let at = 12
  while (at + 8 <= bytes.byteLength) {
    const fourcc = ascii(bytes, at, 4)
    const size = uint32le(bytes, at + 4)
    const data = at + 8
    const end = data + size
    if (end > bytes.byteLength) throw unreadable('WebP')
    chunks.push({ fourcc, start: at, size, data })
    // Chunks are padded to an even length; the last one may omit that byte.
    at = Math.min(end + (size & 1), bytes.byteLength)
  }
  if (chunks.length === 0) throw unreadable('WebP')
  return chunks
}

function webp(bytes: Uint8Array): ImageFacts {
  if (bytes.byteLength < 12) throw unreadable('WebP')
  const chunks = webpChunks(bytes)
  const first = chunks[0]
  if (!first) throw unreadable('WebP')
  let width: number
  let height: number
  if (first.fourcc === 'VP8X') {
    if (first.size < 10) throw unreadable('WebP')
    width = 1 + uint24le(bytes, first.data + 4)
    height = 1 + uint24le(bytes, first.data + 7)
  } else if (first.fourcc === 'VP8 ') {
    if (first.size < 10 || !startsWith(bytes, [0x9d, 0x01, 0x2a], first.data + 3)) throw unreadable('WebP')
    width = uint16le(bytes, first.data + 6) & 0x3fff
    height = uint16le(bytes, first.data + 8) & 0x3fff
  } else if (first.fourcc === 'VP8L') {
    if (first.size < 5 || bytes[first.data] !== 0x2f) throw unreadable('WebP')
    const b1 = bytes[first.data + 1] ?? 0
    const b2 = bytes[first.data + 2] ?? 0
    const b3 = bytes[first.data + 3] ?? 0
    const b4 = bytes[first.data + 4] ?? 0
    width = 1 + (((b2 & 0x3f) << 8) | b1)
    height = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6))
  } else {
    throw unreadable('WebP')
  }
  const kept: Uint8Array[] = [bytes.subarray(0, 12)]
  let riff = 4
  for (const chunk of chunks) {
    if (WEBP_METADATA.has(chunk.fourcc)) continue
    let data = bytes.subarray(chunk.start, chunk.data + chunk.size)
    // The extended header advertises EXIF and XMP; clear those flags with the chunks gone.
    if (chunk.fourcc === 'VP8X') {
      const flags = (data[8] ?? 0) & ~(WEBP_FLAG_EXIF | WEBP_FLAG_XMP)
      if (flags !== data[8]) {
        const copy = data.slice()
        copy[8] = flags
        data = copy
      }
    }
    kept.push(data)
    riff += 8 + chunk.size
    if (chunk.size & 1) {
      kept.push(new Uint8Array(1))
      riff += 1
    }
  }
  const out = concat(kept)
  setUint32le(out, 4, riff)
  return { format: 'webp', width, height, bytes: out }
}

export function inspectImage(bytes: Uint8Array): ImageFacts {
  let facts: ImageFacts
  if (startsWith(bytes, PNG_SIGNATURE)) {
    facts = png(bytes)
  } else if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    facts = jpeg(bytes)
  } else if (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a') {
    facts = gif(bytes)
  } else if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    facts = webp(bytes)
  } else {
    throw new ImageError('not-image', 'only PNG, JPEG, GIF and WebP images are accepted')
  }
  if (facts.width < 1 || facts.height < 1) {
    throw unreadable(facts.format)
  }
  if (facts.width > MAX_SIDE || facts.height > MAX_SIDE || facts.width * facts.height > MAX_PIXELS) {
    throw new ImageError('too-many-pixels', `${facts.width}×${facts.height} is larger than an image may be`)
  }
  return facts
}
