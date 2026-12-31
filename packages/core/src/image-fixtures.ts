// Tiny images built byte by byte for tests. Only the parts core reads are real: signatures,
// headers, chunk and segment framing. The GIF is a decodable 1×1 frame; the other payloads
// are placeholders where only the framing matters.

const be32 = (value: number) => [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]
const be16 = (value: number) => [(value >>> 8) & 0xff, value & 0xff]
const le16 = (value: number) => [value & 0xff, (value >>> 8) & 0xff]
const le24 = (value: number) => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff]
const le32 = (value: number) => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]
const text = (value: string) => [...Buffer.from(value, 'latin1')]

function pngChunk(type: string, data: readonly number[]): number[] {
  return [...be32(data.length), ...text(type), ...data, 0, 0, 0, 0]
}

export function pngBytes(width: number, height: number, extra: readonly { type: string; data: string }[] = []): Uint8Array {
  return Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...pngChunk('IHDR', [...be32(width), ...be32(height), 8, 6, 0, 0, 0]),
    ...extra.flatMap((chunk) => pngChunk(chunk.type, text(chunk.data))),
    ...pngChunk('IDAT', [0x78, 0x9c, 0x63, 0x00, 0x00]),
    ...pngChunk('IEND', [])
  ])
}

function jpegSegment(marker: number, data: readonly number[]): number[] {
  return [0xff, marker, ...be16(data.length + 2), ...data]
}

export function jpegBytes(width: number, height: number, options: { exif?: string } = {}): Uint8Array {
  return Uint8Array.from([
    0xff, 0xd8,
    ...jpegSegment(0xe0, text('JFIF\u0000\u0001\u0001\u0000\u0000\u0001\u0000\u0001\u0000\u0000')),
    ...(options.exif ? jpegSegment(0xe1, text(`Exif\u0000\u0000${options.exif}`)) : []),
    ...jpegSegment(0xc0, [8, ...be16(height), ...be16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]),
    ...jpegSegment(0xda, [3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0]),
    0x12, 0x34, 0x56,
    0xff, 0xd9
  ])
}

// Data sub-blocks as GIF stores them: a length byte before every 255 bytes, then a terminator.
function gifSubBlocks(data: readonly number[]): number[] {
  const blocks: number[] = []
  for (let at = 0; at < data.length; at += 255) {
    const part = data.slice(at, at + 255)
    blocks.push(part.length, ...part)
  }
  return [...blocks, 0]
}

// The trailer that ends an XMP packet in a GIF Application Extension.
const GIF_XMP_TRAILER = [0x01, 0xff, 0xfe, 0xfd, 0xfc, 0xfb, 0xfa, 0xf9, 0xf8, 0xf7, 0xf6, 0xf5, 0xf4, 0xf3, 0xf2, 0xf1, 0xf0, 0x00]

// A two-colour table and a 1×1 frame keep the canvas decodable; comments, a loop count and XMP
// are the extensions a real uploader adds around it.
export function gifBytes(width: number, height: number, options: { comment?: string; xmp?: string; loop?: number } = {}): Uint8Array {
  return Uint8Array.from([
    ...text('GIF89a'), ...le16(width), ...le16(height), 0x80, 0, 0,
    0x00, 0x00, 0x00, 0xff, 0xff, 0xff,
    ...(options.loop !== undefined ? [0x21, 0xff, 0x0b, ...text('NETSCAPE2.0'), 0x03, 0x01, ...le16(options.loop), 0x00] : []),
    ...(options.comment ? [0x21, 0xfe, ...gifSubBlocks(text(options.comment))] : []),
    0x21, 0xf9, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x2c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0x02, 0x02, 0x44, 0x01, 0x00,
    ...(options.xmp ? [0x21, 0xff, 0x0b, ...text('XMP DataXMP'), ...text(options.xmp), ...GIF_XMP_TRAILER] : []),
    0x3b
  ])
}

function riffChunk(fourcc: string, data: readonly number[]): number[] {
  return [...text(fourcc), ...le32(data.length), ...data, ...(data.length & 1 ? [0] : [])]
}

// A WebP file around its chunks, with the RIFF length covering everything after it.
function webpFile(chunks: readonly number[][]): Uint8Array {
  const body = chunks.flat()
  return Uint8Array.from([...text('RIFF'), ...le32(4 + body.length), ...text('WEBP'), ...body])
}

// Extended by default: VP8X, then a (placeholder) VP8 frame. Options add the chunks a real
// encoder writes: ICC profile, alpha, EXIF, XMP, an animation, a lossless frame, or no VP8X.
export function webpBytes(
  width: number,
  height: number,
  options: { exif?: string; xmp?: string; alpha?: boolean; icc?: string; animation?: boolean; lossless?: boolean; simple?: boolean } = {}
): Uint8Array {
  const chunks: number[][] = []
  if (!options.simple) {
    const flags = (options.icc ? 0x20 : 0) | (options.alpha ? 0x10 : 0) | (options.exif ? 0x08 : 0) | (options.xmp ? 0x04 : 0) | (options.animation ? 0x02 : 0)
    chunks.push(riffChunk('VP8X', [flags, 0, 0, 0, ...le24(width - 1), ...le24(height - 1)]))
  }
  if (options.icc) chunks.push(riffChunk('ICCP', text(options.icc)))
  if (options.alpha) chunks.push(riffChunk('ALPH', [0x00, 0xff, 0xff, 0xff]))
  if (options.lossless) {
    const w = width - 1
    const h = height - 1
    chunks.push(riffChunk('VP8L', [0x2f, w & 0xff, ((w >> 8) & 0x3f) | ((h & 0x03) << 6), (h >> 2) & 0xff, (h >> 10) & 0x0f, 0x00, 0x00, 0x00]))
  } else {
    chunks.push(riffChunk('VP8 ', [0x30, 0x00, 0x00, 0x9d, 0x01, 0x2a, ...le16(width), ...le16(height), 0xaa, 0xbb, 0xcc]))
  }
  if (options.animation) {
    chunks.push(riffChunk('ANIM', [0x00, 0x00, 0x00, 0x00, 0x00, 0x00]))
    // A 1×1 frame: 16-byte header, then its own VP8 chunk.
    chunks.push(riffChunk('ANMF', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x10, 0x00, 0x00, 0x00, ...riffChunk('VP8 ', [0x30, 0x00, 0x00, 0x9d, 0x01, 0x2a, ...le16(1), ...le16(1)])]))
  }
  if (options.exif) chunks.push(riffChunk('EXIF', text(options.exif)))
  if (options.xmp) chunks.push(riffChunk('XMP ', text(options.xmp)))
  return webpFile(chunks)
}
