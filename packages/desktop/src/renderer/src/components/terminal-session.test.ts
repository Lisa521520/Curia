import { describe, expect, it, vi } from 'vitest'
import { createRpcClient, type RpcConnection } from '@antumi/protocol'
import { t } from '../i18n'
import { attachTerminalSession, type TerminalReplayProgress } from './terminal-session'

type Sent = { id: number; method: string; params: Record<string, unknown> }

function mockRpc() {
  const sent: Sent[] = []
  const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
  const rpc: RpcConnection = { ...client, features: [], close() {}, closed: new Promise(() => {}) }
  return { rpc, sent }
}

function collector() {
  const chunks: string[] = []
  return { chunks, term: { write: (data: string) => { chunks.push(data) } } }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
const call = (sent: Sent[], method: string): Sent => {
  const found = sent.find((frame) => frame.method === method)
  if (!found) throw new Error(`no ${method} call was sent`)
  return found
}
const reply = (rpc: RpcConnection, request: Sent, result: unknown) => {
  rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }))
}
const data = (rpc: RpcConnection, sessionId: string, offset: number, text: string) => {
  rpc.receive(JSON.stringify({ jsonrpc: '2.0', method: 'sessions.data', params: { sessionId, data: text, offset } }))
}

describe('attaching a session to a retained terminal', () => {
  it('replays the full buffer on the first attach and only the unseen tail after a reconnect', async () => {
    const { rpc: first, sent: firstSent } = mockRpc()
    const firstTerm = collector()
    const progress: TerminalReplayProgress = { offset: 0 }
    const sendSize = vi.fn()
    const stopFirst = attachTerminalSession({ rpc: first, term: firstTerm.term, sessionId: 'session-1', sendSize, fromOffset: progress.offset, progress })
    const firstAttach = call(firstSent, 'sessions.attach')
    expect(firstAttach.params).toEqual({ sessionId: 'session-1', fromOffset: 0 })
    reply(first, firstAttach, { buffer: 'hello\n', bufferStart: 0, endOffset: 6, exited: false })
    await flush()
    expect(firstTerm.chunks).toEqual(['hello\n'])
    expect(progress.offset).toBe(6)
    expect(sendSize).toHaveBeenCalledTimes(1)

    data(first, 'session-1', 6, 'world')
    expect(firstTerm.chunks).toEqual(['hello\n', 'world'])
    expect(progress.offset).toBe(11)
    stopFirst()
    expect(call(firstSent, 'sessions.detach').params).toEqual({ sessionId: 'session-1' })

    // Core is back on a new connection while the surface still shows what was rendered before.
    const { rpc: second, sent: secondSent } = mockRpc()
    const secondTerm = collector()
    const stopSecond = attachTerminalSession({ rpc: second, term: secondTerm.term, sessionId: 'session-1', sendSize, fromOffset: progress.offset, progress })
    const secondAttach = call(secondSent, 'sessions.attach')
    expect(secondAttach.params).toEqual({ sessionId: 'session-1', fromOffset: 11 })
    reply(second, secondAttach, { buffer: '!', bufferStart: 11, endOffset: 12, exited: false })
    await flush()
    // Only output after the last rendered offset is written; the retained scrollback is not replayed.
    expect(secondTerm.chunks).toEqual(['!'])
    expect(progress.offset).toBe(12)
    expect(sendSize).toHaveBeenCalledTimes(2)
    stopSecond()
  })

  it('does not write replayed output twice when live events overlap the attach snapshot', async () => {
    const { rpc, sent } = mockRpc()
    const { term, chunks } = collector()
    const progress: TerminalReplayProgress = { offset: 100 }
    const stop = attachTerminalSession({ rpc, term, sessionId: 'session-1', sendSize: () => {}, fromOffset: progress.offset, progress })
    const attach = call(sent, 'sessions.attach')
    // A live event from inside the snapshot arrives before the attach reply.
    data(rpc, 'session-1', 102, 'c')
    reply(rpc, attach, { buffer: 'abc', bufferStart: 100, endOffset: 103, exited: false })
    await flush()
    expect(chunks).toEqual(['abc'])
    expect(progress.offset).toBe(103)

    data(rpc, 'session-1', 103, 'd')
    expect(chunks).toEqual(['abc', 'd'])
    expect(progress.offset).toBe(104)
    stop()
  })

  it('resumes after a truncated buffer at the server bufferStart without duplicating retained output', async () => {
    const { rpc, sent } = mockRpc()
    const { term, chunks } = collector()
    // The surface last rendered through offset 200; while core was away the daemon kept writing and
    // its bounded buffer now starts at 700. Offsets 200..700 are gone; 700.. is new and written once.
    const progress: TerminalReplayProgress = { offset: 200 }
    const stop = attachTerminalSession({ rpc, term, sessionId: 'session-1', sendSize: () => {}, fromOffset: progress.offset, progress })
    const attach = call(sent, 'sessions.attach')
    expect(attach.params).toEqual({ sessionId: 'session-1', fromOffset: 200 })
    reply(rpc, attach, { buffer: 'new', bufferStart: 700, endOffset: 703, exited: false })
    await flush()
    expect(chunks).toEqual(['new'])
    expect(progress.offset).toBe(703)

    data(rpc, 'session-1', 703, '!')
    expect(chunks).toEqual(['new', '!'])
    expect(progress.offset).toBe(704)
    stop()
  })

  it('writes the ended note without resizing once the session has exited', async () => {
    const { rpc, sent } = mockRpc()
    const { term, chunks } = collector()
    const sendSize = vi.fn()
    const stop = attachTerminalSession({ rpc, term, sessionId: 'session-1', sendSize, fromOffset: 0 })
    reply(rpc, call(sent, 'sessions.attach'), { buffer: 'done', bufferStart: 0, endOffset: 4, exited: true })
    await flush()
    expect(chunks).toEqual(['done', t('SessionTerminal.2mSessionEnded0m')])
    expect(sendSize).not.toHaveBeenCalled()
    stop()
  })

  it('reports the end once when an exited terminal reattaches to a retained surface', async () => {
    const { rpc, sent } = mockRpc()
    const { term, chunks } = collector()
    const progress: TerminalReplayProgress = { offset: 0 }
    const stop = attachTerminalSession({ rpc, term, sessionId: 'session-1', sendSize: () => {}, fromOffset: progress.offset, progress })
    reply(rpc, call(sent, 'sessions.attach'), { buffer: 'done', bufferStart: 0, endOffset: 4, exited: true })
    await flush()
    expect(chunks).toEqual(['done', t('SessionTerminal.2mSessionEnded0m')])
    expect(progress).toEqual({ offset: 4, ended: true })
    stop()

    const { rpc: next, sent: nextSent } = mockRpc()
    const stopNext = attachTerminalSession({ rpc: next, term, sessionId: 'session-1', sendSize: () => {}, fromOffset: progress.offset, progress })
    reply(next, call(nextSent, 'sessions.attach'), { buffer: '', bufferStart: 4, endOffset: 4, exited: true })
    await flush()
    expect(chunks).toEqual(['done', t('SessionTerminal.2mSessionEnded0m')])
    stopNext()
  })
})
