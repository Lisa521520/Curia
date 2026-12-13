import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { ATTACHMENT_CHUNK_BYTES, createRpcClient, type RpcConnection } from '@antumi/protocol'
import { ConversationExportProgress } from './components/ConversationExportProgress'
import { useConfirmDialog } from './confirm-dialog'
import { exportConversation, useExportProgress } from './conversation-export'
import { useCore } from './core-store'

// Read the live client state instead of Zustand's initial server snapshot.
vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const id = '11111111-1111-4111-8111-111111111111'
const transferId = '22222222-2222-4222-8222-222222222222'
const chunk = 'A'.repeat(ATTACHMENT_CHUNK_BYTES)
const progress = () => renderToStaticMarkup(createElement(ConversationExportProgress))

function connect(selection = false) {
  const sent: { id: number; method: string; params: unknown }[] = []
  const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
  const features = selection ? ['conversation-export-v1', 'conversation-export-selection'] : ['conversation-export-v1']
  const rpc: RpcConnection = { ...client, features, close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, connection: 'connected' })
  let answered = 0
  async function reply(method: string, result: unknown) {
    const request = sent[answered++]
    expect(request?.method).toBe('conversations.' + method)
    const response = result instanceof Error ? { error: { code: -32000, message: result.message } } : { result }
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: request?.id, ...response }))
    await vi.advanceTimersByTimeAsync(0)
    return request?.params
  }
  const link = { href: '', download: '', click: vi.fn(), remove: vi.fn() }
  vi.stubGlobal('document', { createElement: () => link, body: { appendChild: vi.fn() } })
  const save = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:export')
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  return { sent, reply, link, save, revoke }
}

beforeEach(() => {
  vi.useFakeTimers()
  useCore.setState(useCore.getInitialState(), true)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('conversation export', () => {
  it('waits for selection, shows verified progress, and saves all chunks in order', async () => {
    const { reply, link, save, revoke } = connect(true)
    const key = 'a'.repeat(64)
    const done = exportConversation(id, 'branch')
    await reply('exportList', [{ key, label: 'file', kind: 'attachment' }])
    await vi.advanceTimersByTimeAsync(1000)
    expect(progress()).toBe('')
    useConfirmDialog.getState().asking?.answer(true, false, [key])
    await vi.advanceTimersByTimeAsync(500)
    expect(useConfirmDialog.getState().asking).toBeNull()
    expect(progress()).toContain('正在准备导出包')
    expect(progress()).toContain('取消导出')
    const size = chunk.length + 3
    expect(await reply('exportBegin', { transferId, size })).toEqual({ id, scope: 'branch', selection: [key] })
    expect(progress()).toContain('正在下载导出包')
    expect(await reply('exportRead', { data: btoa(chunk) })).toEqual({ transferId, offset: 0, length: chunk.length })
    expect(progress()).toContain('99%')
    expect(useExportProgress.getState()).toMatchObject({ received: chunk.length, size })
    expect(await reply('exportRead', { data: btoa('end') })).toEqual({ transferId, offset: chunk.length, length: 3 })
    expect(progress()).toContain('100%')
    expect(await reply('exportFinish', { ok: true })).toEqual({ transferId })
    await done
    expect(progress()).toBe('')
    expect(save).toHaveBeenCalledOnce()
    const blob = save.mock.calls[0]?.[0]
    if (!(blob instanceof Blob)) throw new Error('missing archive')
    expect(blob.type).toBe('application/zip')
    expect(await blob.text()).toBe(chunk + 'end')
    expect(link.download).toBe('Curia-' + id + '-branch.zip')
    expect(link.click).toHaveBeenCalledOnce()
    expect(link.remove).toHaveBeenCalledOnce()
    expect(revoke).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(revoke).toHaveBeenCalledWith('blob:export')
  })

  it('does not flash progress on a short export with the legacy confirmation', async () => {
    const { reply, link } = connect()
    const done = exportConversation(id)
    useConfirmDialog.getState().asking?.answer(true)
    await vi.advanceTimersByTimeAsync(100)
    expect(await reply('exportBegin', { transferId, size: 1 })).toEqual({ id, scope: 'full' })
    expect(progress()).toBe('')
    await reply('exportRead', { data: btoa('a') })
    await reply('exportFinish', { ok: true })
    await done
    await vi.advanceTimersByTimeAsync(1000)
    expect(progress()).toBe('')
    expect(link.download).toBe('Curia-' + id + '.zip')
    expect(link.click).toHaveBeenCalledOnce()
  })

  it('cancels preparation without losing the late transfer or admitting a duplicate request', async () => {
    const { sent, reply, save } = connect()
    const done = exportConversation(id)
    useConfirmDialog.getState().asking?.answer(true)
    await vi.advanceTimersByTimeAsync(500)
    await exportConversation(id, 'branch')
    useExportProgress.getState().cancel?.()
    expect(progress()).toContain('正在等待打包结束')
    expect(progress()).not.toContain('<button')
    await exportConversation('33333333-3333-4333-8333-333333333333')
    expect(useConfirmDialog.getState().asking).toBeNull()
    await reply('exportBegin', { transferId, size: 1 })
    expect(await reply('exportFinish', { ok: true })).toEqual({ transferId })
    await done
    expect(sent).toHaveLength(2)
    expect(save).not.toHaveBeenCalled()
    expect(progress()).toBe('')
    expect(useCore.getState().error).toBeNull()
    const retry = exportConversation(id)
    expect(useConfirmDialog.getState().asking).not.toBeNull()
    useConfirmDialog.getState().asking?.answer(false)
    await retry
    expect(sent).toHaveLength(2)
  })

  it.each(['read', 'finish'])('stops before saving when canceled during %s', async (phase) => {
    const { sent, reply, save } = connect()
    const done = exportConversation(id)
    useConfirmDialog.getState().asking?.answer(true)
    await vi.advanceTimersByTimeAsync(0)
    await reply('exportBegin', { transferId, size: phase === 'read' ? chunk.length * 2 + 1 : chunk.length })
    await reply('exportRead', { data: btoa(chunk) })
    await vi.advanceTimersByTimeAsync(500)
    useExportProgress.getState().cancel?.()
    expect(progress()).toContain('正在取消导出')
    if (phase === 'read') await reply('exportRead', { data: btoa(chunk) })
    expect(await reply('exportFinish', { ok: true })).toEqual({ transferId })
    await done
    expect(sent).toHaveLength(phase === 'read' ? 4 : 3)
    expect(save).not.toHaveBeenCalled()
    expect(progress()).toBe('')
    expect(useCore.getState().error).toBeNull()
  })

  it.each(['begin', 'read', 'short'])('reports %s failure and releases any acquired transfer', async (phase) => {
    const { sent, reply, save } = connect()
    const done = exportConversation(id)
    useConfirmDialog.getState().asking?.answer(true)
    await vi.advanceTimersByTimeAsync(500)
    if (phase === 'begin') await reply('exportBegin', new Error('failed'))
    else {
      await reply('exportBegin', { transferId, size: 2 })
      await reply('exportRead', phase === 'read' ? new Error('failed') : { data: btoa('x') })
      expect(await reply('exportFinish', { ok: true })).toEqual({ transferId })
    }
    await done
    expect(sent).toHaveLength(phase === 'begin' ? 1 : 3)
    expect(save).not.toHaveBeenCalled()
    expect(progress()).toBe('')
    expect(useCore.getState().error).toBe(phase === 'short' ? 'conversation-export-incomplete' : 'failed')
  })
})
