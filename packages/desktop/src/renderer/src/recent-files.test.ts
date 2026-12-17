// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRpcClient, RpcRequest, type ResolvedFile, type RpcConnection } from '@antumi/protocol'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { useCore } from './core-store'
import { openRecentFile, openResolvedFile, showResolvedFile } from './file-actions'
import { closedFile, fileScopeKey, updateFileTabs, useFileTabs } from './file-tabs'
import { promoteOpenedFile, recordOpenedFile, useRecentFiles, type RecentFile } from './recent-files'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Windows', platform: 'Win32' })
})
vi.mock('zustand', async (original) => {
  const actual = await original<typeof import('zustand')>()
  return { ...actual, create: <T>() => (initializer: StateCreator<T>) => {
    const store = actual.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const CONVERSATION = 'c1ff8300-e90e-460a-a647-a9f7ac5f26aa'
const FIRST = { conversationId: CONVERSATION, roots: ['/work/tree'] }
const OTHER = { conversationId: null, roots: ['/work/other'] }
const file: ResolvedFile = { path: '/work/tree/notes.csv', root: '/work/tree', relative: 'notes.csv', kind: 'file' }
const other: ResolvedFile = { path: '/work/other/notes.csv', root: '/work/other', relative: 'notes.csv', kind: 'file' }

function connect() {
  const sent: ReturnType<typeof RpcRequest.parse>[] = []
  const client = createRpcClient((frame) => sent.push(RpcRequest.parse(JSON.parse(frame))))
  const rpc: RpcConnection = { ...client, features: ['file-preview'], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ connection: 'connected', rpc })
  const reply = (result: ResolvedFile | null) => client.receive(JSON.stringify({ jsonrpc: '2.0', id: sent.at(-1)?.id, result }))
  return { rpc, sent, reply }
}

function visible(): readonly RecentFile[] {
  let files: readonly RecentFile[] = []
  function ReadRecentFiles() { files = useRecentFiles(); return null }
  renderToStaticMarkup(createElement(ReadRecentFiles))
  return files
}

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  useFileTabs.setState({}, true)
})
afterEach(() => { vi.restoreAllMocks(); delete window.antumi })

describe('recent opened files', () => {
  it('remembers open actions in last-used order across scopes without loading contents or guessing from menus', () => {
    const { sent } = connect()
    expect(visible()).toEqual([])
    showResolvedFile(FIRST, file, null)
    showResolvedFile(OTHER, other, null)
    updateFileTabs(fileScopeKey(FIRST), (tabs) => closedFile(tabs, file.path))
    expect(visible().map(entry => entry.path)).toEqual([other.path, file.path])
    expect(visible().at(-1)).toMatchObject({ scope: FIRST, root: file.root, relative: file.relative })
    expect(useFileTabs.getState()[fileScopeKey(FIRST)]?.tabs).toEqual([])
    showResolvedFile(FIRST, file, 2)
    expect(visible().map(entry => entry.path)).toEqual([file.path, other.path])
    expect(sent).toHaveLength(0)
  })

  it('limits history, skips directories, and promotes existing tabs without adding an older window tab', () => {
    connect()
    for (let i = 0; i < 35; i++) recordOpenedFile(FIRST, { ...file, path: '/work/tree/file-' + i })
    recordOpenedFile(FIRST, { ...file, kind: 'directory' })
    promoteOpenedFile(FIRST, file)
    expect(visible()).toHaveLength(30)
    expect(visible()[0]?.path).toBe('/work/tree/file-34')
    promoteOpenedFile(FIRST, { ...file, path: '/work/tree/file-5' })
    expect(visible()[0]?.path).toBe('/work/tree/file-5')
  })

  it('checks the original scope only when reopening a file and uses the refreshed resolved record', async () => {
    const { sent, reply } = connect()
    recordOpenedFile(FIRST, file)
    showResolvedFile(OTHER, other, null)
    const opened = openRecentFile(visible()[1]!)
    expect(sent).toMatchObject([{ method: 'files.resolve', params: { conversationId: CONVERSATION, path: file.path } }])
    const refreshed = { ...file, relative: 'current/notes.csv' }
    reply(refreshed)
    await expect(opened).resolves.toBe(true)
    expect(visible()[0]).toMatchObject(refreshed)
    expect(useFileTabs.getState()[fileScopeKey(FIRST)]?.tabs[0]?.file).toEqual(refreshed)
  })

  it.each(['missing', 'now a directory'] as const)('removes a file that is %s and keeps it closed', async (caseName) => {
    const { reply } = connect()
    recordOpenedFile(FIRST, file)
    const opening = openRecentFile(visible()[0]!)
    reply(caseName === 'missing' ? null : { ...file, kind: 'directory' })
    await expect(opening).resolves.toBe(false)
    expect(visible()).toEqual([])
    expect(useCore.getState().error).toContain(file.path)
    expect(useFileTabs.getState()).toEqual({})
  })

  it('clears past backend paths and discards an old connection result that arrives later', async () => {
    const old = connect()
    recordOpenedFile(FIRST, file)
    const entry = visible()[0]!
    const opening = openRecentFile(entry)
    const next = connect()
    expect(visible()).toEqual([])
    old.reply(file)
    await expect(opening).resolves.toBe(false)
    await expect(openRecentFile(entry)).resolves.toBe(false)
    expect(next.sent).toHaveLength(0)
    expect(useFileTabs.getState()).toEqual({})
    useCore.setState({ rpc: old.rpc })
    expect(visible()).toEqual([])
  })

  it('only remembers a system-opened file after the open succeeds', async () => {
    const { sent } = connect()
    const openFile = vi.fn().mockResolvedValueOnce('Opening failed').mockResolvedValueOnce('')
    Object.assign(window, { antumi: { openFile } })
    await openResolvedFile(file, FIRST)
    expect(visible()).toEqual([])
    await openResolvedFile(file, FIRST)
    expect(visible()[0]).toMatchObject({ path: file.path, scope: FIRST })
    expect(sent).toHaveLength(0)
  })
})
