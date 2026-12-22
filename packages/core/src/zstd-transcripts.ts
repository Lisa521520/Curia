import { createReadStream } from 'node:fs'
import { createZstdDecompress, zstdDecompressSync } from 'node:zlib'
import { StringDecoder } from 'node:string_decoder'

const MAX_FRAME = 128 * 1024 * 1024
// Frames up to this decompressed size take the synchronous fast path; larger ones stream so no
// decompressed frame is ever held whole in memory.
const SMALL_FRAME_OUTPUT = 8 * 1024 * 1024
const DELIVERY_CHUNK = 256 * 1024

// Node stops at the first Zstandard frame; DSH appends an independent frame per batch.
function frameLength(buffer: Buffer): number | null {
  if (buffer.length < 5) return null
  const magic = buffer.readUInt32LE(0)
  if (magic >= 0x184d2a50 && magic <= 0x184d2a5f) {
    if (buffer.length < 8) return null
    const length = 8 + buffer.readUInt32LE(4)
    if (length > MAX_FRAME) throw new Error('Zstandard frame exceeds import limit')
    return buffer.length >= length ? length : null
  }
  if (magic !== 0xfd2fb528) throw new Error('invalid Zstandard frame')
  const descriptor = buffer[4]!
  if (descriptor & 8) throw new Error('unsupported Zstandard frame')
  const sizeFlag = descriptor >> 6
  const single = Boolean(descriptor & 32)
  const dictionarySize = [0, 1, 2, 4][descriptor & 3]!
  const contentSize = sizeFlag === 0 ? single ? 1 : 0 : 1 << sizeFlag
  let offset = 5 + (single ? 0 : 1) + dictionarySize + contentSize
  while (offset + 3 <= buffer.length) {
    const header = buffer.readUIntLE(offset, 3)
    const type = (header >> 1) & 3
    if (type === 3) throw new Error('invalid Zstandard block')
    offset += 3 + (type === 1 ? 1 : header >> 3)
    if (offset > MAX_FRAME) throw new Error('Zstandard frame exceeds import limit')
    if (header & 1) {
      offset += descriptor & 4 ? 4 : 0
      return offset <= buffer.length ? offset : null
    }
  }
  return null
}

export async function readZstdLines(file: string, take: (line: string) => boolean, limit: number): Promise<void> {
  const input = createReadStream(file)
  let pending: Buffer = Buffer.alloc(0)
  const decoder = new StringDecoder('utf8')
  let tail = ''
  let read = 0
  try {
    for await (const chunk of input) {
      pending = Buffer.concat([pending, chunk])
      if (pending.length > MAX_FRAME) throw new Error('Zstandard frame exceeds import limit')
      let length: number | null
      while ((length = frameLength(pending)) !== null) {
        const decoded = zstdDecompressSync(pending.subarray(0, length), { maxOutputLength: MAX_FRAME })
        pending = pending.subarray(length)
        const lines = (tail + decoder.write(decoded)).split('\n')
        tail = lines.pop() ?? ''
        for (const line of lines) {
          read += Buffer.byteLength(line) + 1
          if (read > limit || !take(line.replace(/\r$/, ''))) return
        }
      }
    }
    if (pending.length) throw new Error('truncated Zstandard frame')
    tail += decoder.end()
    if (tail && read + Buffer.byteLength(tail) <= limit) take(tail)
  } finally { input.destroy() }
}

export interface ZstdTail {
  /** Byte offset just past the last committed frame; equal to `fromOffset` when nothing committed. */
  offset: number
  /** Decoded text of the committed frames. It is empty or ends with a newline. */
  text: string
  /** A trailing incomplete frame follows the committed text and was left unconsumed. */
  torn: boolean
}

export interface ZstdFramesResult {
  /** Byte offset just past the last complete frame read. */
  offset: number
  /** A trailing incomplete frame follows the complete frames and was left unread. */
  torn: boolean
}

/** Read one compressed frame and deliver its decoded bytes in chunks; the last call names the frame's end. */
async function deliverZstdFrame(frame: Buffer, frameEnd: number, sink: (chunk: Buffer, frameEnd: number | null) => void | Promise<void>): Promise<void> {
  let decoded: Buffer | null = null
  try {
    decoded = zstdDecompressSync(frame, { maxOutputLength: SMALL_FRAME_OUTPUT })
  } catch {
    decoded = null
  }
  if (decoded !== null) {
    for (let at = 0; at < decoded.length; at += DELIVERY_CHUNK) {
      await sink(decoded.subarray(at, Math.min(decoded.length, at + DELIVERY_CHUNK)), null)
    }
    await sink(Buffer.alloc(0), frameEnd)
    return
  }
  const decompressor = createZstdDecompress()
  let complete = false
  try {
    decompressor.end(frame)
    for await (const chunk of decompressor) {
      if (chunk.length > 0) await sink(chunk, null)
    }
    complete = true
  } finally {
    if (!complete) decompressor.destroy()
  }
  await sink(Buffer.alloc(0), frameEnd)
}

/**
 * Stream complete Zstandard frames from a byte offset. Each frame's decoded bytes are delivered in
 * chunks; a final call with a non-null `frameEnd` marks the frame's end. Small frames use a
 * synchronous fast path, while frames whose output passes `SMALL_FRAME_OUTPUT` stream through
 * `createZstdDecompress` with no output cap, so a frame larger than `MAX_FRAME` still works. The
 * compressed-input guard remains `MAX_FRAME`. A trailing incomplete frame is not delivered; it is
 * reported as `torn` and left for a later call. Bytes, not text, are delivered so a character split
 * across frames or chunks stays intact for the caller.
 */
export async function readZstdFrames(file: string, fromOffset: number, sink: (chunk: Buffer, frameEnd: number | null) => void | Promise<void>): Promise<ZstdFramesResult> {
  const input = createReadStream(file, { start: fromOffset })
  let pending: Buffer = Buffer.alloc(0)
  let offset = fromOffset
  try {
    for await (const chunk of input) {
      pending = Buffer.concat([pending, chunk])
      if (pending.length > MAX_FRAME) throw new Error('Zstandard frame exceeds import limit')
      let length: number | null
      while ((length = frameLength(pending)) !== null) {
        const frame = pending.subarray(0, length)
        pending = pending.subarray(length)
        offset += length
        await deliverZstdFrame(frame, offset, sink)
      }
    }
    return { offset, torn: pending.length > 0 }
  } finally { input.destroy() }
}

/**
 * Collect a tail as text: only bytes up to a newline-ending frame boundary are committed, and a
 * frame ending mid-line or an incomplete trailing frame stays for the next call. `maxBytes` bounds
 * the committed bytes; exceeding it throws instead of truncating. (The stats reader folds chunks
 * directly through readZstdFrames instead of collecting text.)
 */
export async function readZstdTail(file: string, fromOffset: number, maxBytes = Number.POSITIVE_INFINITY): Promise<ZstdTail> {
  let pending: Buffer = Buffer.alloc(0)
  let committedText = ''
  let committedBytes = 0
  let committedOffset = fromOffset
  const result = await readZstdFrames(file, fromOffset, (chunk, frameEnd) => {
    if (chunk.length > 0) {
      pending = pending.length === 0 ? chunk : Buffer.concat([pending, chunk])
      if (committedBytes + pending.length > maxBytes) throw new Error('DeepSeek Harness session log exceeds read limit')
    }
    if (frameEnd === null) return
    // A newline is a whole byte, so text ending in one can never be cut inside a character.
    if (pending.length > 0 && pending[pending.length - 1] === 0x0a) {
      committedText += pending.toString('utf8')
      committedBytes += pending.length
      committedOffset = frameEnd
      pending = Buffer.alloc(0)
    }
  })
  return { offset: committedOffset, text: committedText, torn: result.torn }
}
