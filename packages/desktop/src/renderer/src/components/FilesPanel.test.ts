import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { Conversation, createRpcClient, type RpcConnection } from '@antumi/protocol'
import { EMPTY_FILE_TABS, fileScopeKey, openedFile, useFileTabs } from '../file-tabs'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})
// Read the live store when rendering on the server, as the other component tests do.
vi.mock('zustand', async (original) => {
  const zustand = await original<typeof import('zustand')>()
  const make = <T>(initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector?: (state: T) => unknown) => (selector ? selector(store.getState()) : store.getState()), store)
  }
  return { ...zustand, create: <T>(initializer?: StateCreator<T>) => (initializer ? make(initializer) : make) }
})

const { FilesPanel, FilesPanelNotice, filesPanelBody, recentProjectsState } = await import('./FilesPanel')
const { useCore } = await import('../core-store')
const { setLocale, t } = await import('../i18n')

const rpc = (features: string[] = []): RpcConnection => ({ ...createRpcClient(() => {}), features, close() {}, closed: new Promise(() => {}) })
const render = () => renderToStaticMarkup(createElement(FilesPanel))

type FilesPanelState = Parameters<typeof filesPanelBody>[0]
const home: FilesPanelState = {
  readable: false,
  hasScope: false,
  connected: true,
  projectFiles: true,
  recent: { status: 'loading' },
  options: 0,
  openFiles: 0
}
const body = (patch: Partial<FilesPanelState> = {}) => filesPanelBody({ ...home, ...patch })

beforeEach(() => {
  setLocale('zh-CN')
  useCore.setState(useCore.getInitialState(), true)
  useFileTabs.setState({}, true)
})

describe('what the files panel shows while recent projects load', () => {
  it('loads until the list answers, and treats only a settled empty list as empty', () => {
    expect(body()).toEqual({ kind: 'loading' })
    expect(body({ recent: { status: 'ready', projects: [] } })).toEqual({ kind: 'empty' })
    expect(body({ recent: { status: 'ready', projects: ['/repo'] }, options: 1 })).toEqual({ kind: 'pick-project' })
    // The picker only offers projects that are not filtered out, so the body follows the options.
    expect(body({ recent: { status: 'ready', projects: ['/internal'] }, options: 0 })).toEqual({ kind: 'empty' })
  })

  it('keeps a failed read as a readable failure instead of the empty invitation', () => {
    expect(body({ recent: { status: 'failed', message: 'offline' } })).toEqual({ kind: 'failed', message: 'offline' })
    expect(body({ recent: { status: 'failed', message: 'offline' } })).not.toEqual({ kind: 'empty' })
  })

  it('waits for the connection instead of claiming there is no project to show', () => {
    expect(body({ connected: false })).toEqual({ kind: 'connecting' })
    expect(body({ connected: false, recent: { status: 'ready', projects: [] } })).toEqual({ kind: 'connecting' })
    expect(body({ connected: false, recent: { status: 'failed', message: 'offline' } })).toEqual({ kind: 'connecting' })
  })

  it('keeps the editor, unsupported message and legacy empty invitation in their own states', () => {
    expect(body({ readable: true })).toEqual({ kind: 'editor' })
    expect(body({ hasScope: true })).toEqual({ kind: 'unsupported' })
    expect(body({ hasScope: true, connected: false })).toEqual({ kind: 'connecting' })
    expect(body({ projectFiles: false })).toEqual({ kind: 'empty' })
  })

  it('keeps the editor for already open files while core is away, and reconnects otherwise', () => {
    expect(body({ readable: true, connected: false })).toEqual({ kind: 'connecting' })
    expect(body({ readable: true, connected: false, openFiles: 1 })).toEqual({ kind: 'editor' })
    // A folder-picked scope is no longer readable without project-files, but its loaded file stays.
    expect(body({ readable: false, hasScope: true, connected: false, openFiles: 1 })).toEqual({ kind: 'editor' })
    // A connected core still shows the unsupported message instead of a stale editor.
    expect(body({ readable: false, hasScope: true, connected: true, openFiles: 2 })).toEqual({ kind: 'unsupported' })
  })
})

describe('which recent projects reply counts', () => {
  const connection = rpc(['project-files'])
  const reconnected = rpc(['project-files'])

  it('never treats a missing, stale or failed reply as an empty list', () => {
    expect(recentProjectsState(null, connection)).toEqual({ status: 'loading' })
    expect(recentProjectsState({ rpc: reconnected, projects: ['/repo'], error: null }, connection)).toEqual({ status: 'loading' })
    expect(recentProjectsState({ rpc: connection, projects: [], error: 'offline' }, connection)).toEqual({ status: 'failed', message: 'offline' })
    expect(recentProjectsState({ rpc: connection, projects: ['/repo'], error: null }, connection)).toEqual({ status: 'ready', projects: ['/repo'] })
    expect(recentProjectsState({ rpc: connection, projects: [], error: null }, connection)).toEqual({ status: 'ready', projects: [] })
  })
})

describe('files panel notices', () => {
  const notice = (state: FilesPanelState, onRetry: () => void = () => {}) => renderToStaticMarkup(createElement(FilesPanelNotice, { body: filesPanelBody(state), onRetry }))

  it('renders a readable failure with retry rather than the empty invitation', () => {
    const html = notice({ ...home, recent: { status: 'failed', message: 'offline' } })
    expect(html).toContain(t('SearchPalette.projectError'))
    expect(html).toContain('offline')
    expect(html).toContain(t('Common.retry'))
    expect(html).toContain('role="alert"')
    expect(html).not.toContain(t('FilesPanel.openAConversationWithAProject'))
  })

  it('renders the loading line, not the empty invitation, while the list is pending', () => {
    const html = notice(home)
    expect(html).toContain(t('GitInspector.loadingProject'))
    expect(html).toContain('role="status"')
    expect(html).not.toContain(t('FilesPanel.openAConversationWithAProject'))
  })
})

describe('the first render of the files panel', () => {
  const conversation = (id: string) => Conversation.parse({
    id, title: 'Chat', titleLocked: false, agent: 'claude',
    workspacePath: '/repo', projectPaths: ['/repo'], managedWorkspace: false, sessionId: null, createdAt: 0, updatedAt: 0
  })
  const openConversation = (id: string) => {
    const chat = conversation(id)
    useCore.setState({ conversations: { [id]: chat }, selectedConversationId: id, section: 'conversations' })
    return chat
  }
  const openFile = (conversationId: string, path: string) => {
    const scope = { conversationId, roots: ['/repo'] }
    useFileTabs.setState({ [fileScopeKey(scope)]: openedFile(EMPTY_FILE_TABS, { path, root: '/repo', relative: path.slice('/repo/'.length), kind: 'file' }, null) })
  }

  it('shows the loading line, not the empty invitation, before recent projects answer', () => {
    useCore.setState({ rpc: rpc(['project-files']), connection: 'connected' })
    const html = render()
    expect(html).toContain(t('GitInspector.loadingProject'))
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('role="status"')
    expect(html).not.toContain(t('FilesPanel.openAConversationWithAProject'))
    expect(html).not.toContain(t('FilesPanel.pickAProjectAbove'))
  })

  it('shows the connection state while core is still connecting, not the empty invitation', () => {
    useCore.setState({ rpc: null, connection: 'connecting' })
    const html = render()
    expect(html).toContain(t('PortsPanel.notConnected'))
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain(t('FilesPanel.openAConversationWithAProject'))
  })

  it('shows the empty invitation only for a connected core that cannot list projects', () => {
    useCore.setState({ rpc: rpc([]), connection: 'connected' })
    const html = render()
    expect(html).toContain(t('FilesPanel.openAConversationWithAProject'))
    expect(html).not.toContain(t('GitInspector.loadingProject'))
    expect(html).not.toContain('aria-busy="true"')
  })

  it('keeps showing the open conversation\'s files instead of a project loading line', () => {
    const conversation = Conversation.parse({
      id: '11111111-1111-4111-8111-111111111111', title: 'Chat', titleLocked: false, agent: 'claude',
      workspacePath: '/repo', projectPaths: ['/repo'], managedWorkspace: false, sessionId: null, createdAt: 0, updatedAt: 0
    })
    useCore.setState({
      rpc: rpc(['project-files', 'file-editor']), connection: 'connected',
      conversations: { [conversation.id]: conversation }, selectedConversationId: conversation.id, section: 'conversations'
    })
    const html = render()
    expect(html).not.toContain(t('GitInspector.loadingProject'))
    expect(html).not.toContain(t('FilesPanel.openAConversationWithAProject'))
    expect(html).not.toContain('aria-busy="true"')
  })

  it('says it is reconnecting instead of opening an empty editor while core is away', () => {
    openConversation('22222222-2222-4222-8222-222222222222')
    useCore.setState({ rpc: null, connection: 'connecting' })
    const html = render()
    expect(html).toContain(t('PortsPanel.notConnected'))
    expect(html).not.toContain('class="file-editor"')
    expect(html).not.toContain(t('FilesPanel.openAConversationWithAProject'))
    expect(html).toContain('aria-busy="true"')
  })

  it('keeps an open file on screen while core is away, saying it is reconnecting rather than loading', () => {
    const id = '33333333-3333-4333-8333-333333333333'
    openConversation(id)
    openFile(id, '/repo/notes.md')
    useCore.setState({ rpc: null, connection: 'connecting' })
    const html = render()
    expect(html).toContain('class="file-editor"')
    expect(html).toContain(t('PortsPanel.notConnected'))
    expect(html).toContain(t('Common.retry'))
    expect(html).not.toContain(t('FileEditor.readingFile'))
    expect(html).not.toContain(t('FileEditor.cannotReadFileCheckAccessPermissions'))
    expect(html).not.toContain('aria-busy="true"')
  })
})
