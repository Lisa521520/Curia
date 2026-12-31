// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentProfile, Discussion, Task, createRpcClient, type Conversation, type RpcConnection } from '@antumi/protocol'
import { cachedChatCatalog, invalidateChatCatalog, prefetchChatCatalog } from './agent-models'
import { actionableItems } from './attention'
import {
  conversationDraftKey, reusableAgentAccount, reusableAgentProfile, openAttentionItem, openConversationDraft, selectConversation, selectTask, openOverview, openGit, setGitLocation, setGitMaximized, toggleGitPanel, toggleFilesPanel, setFilesMaximized, toggleBrowserPanel, setBrowserMaximized, hideUtilityPanel, restoreUtilityPanels, showFilesPanel, showTerminal, filesContext,
  openPluginPage, leavePluginPage, receivePlugins, refreshAttentionSummaries, setTaskStarting, openChatWhileStarting, setSettingsOpen, setWorktreesOpen, useCore, loadConversation,
  clearInspectorFile, closeConversationDraft, installAgentCli, openConversationTarget, openDiscussionDraft, switchDraftMode, showConversationChanges, showInspectorFile, showTaskChanges, selectSquad, selectDiscussion, setConversationInspectorTab, setTaskInspectorTab, activateAccount
} from './core-store'
import { conversationSurface } from './components/chat-surface'
import { PluginInfo } from '@antumi/protocol'
import { PanelContext } from '../../shared/panel-window'
import { panelContext } from './panel-window-context'

const task = Task.parse({ id: 'task', title: 'Review me', details: '', status: 'review', conversationId: 'chat', repos: [], dependsOn: [], agent: 'claude', createdAt: 0, updatedAt: 0 })
const chat: Conversation = {
  id: 'chat', title: 'Chat', titleLocked: false, agent: 'claude', workspacePath: '/project',
  projectPaths: [], managedWorkspace: false, sessionId: 'session', createdAt: 0, updatedAt: 0,
  taskId: task.id, chat: { turn: 'awaiting' }
}

beforeEach(() => useCore.setState(useCore.getInitialState(), true))

it('opens an investigation link in its repair task once ownership changes', () => {
  const id = '00000000-0000-4000-8000-000000000001'
  const repair = { ...task, sourceInvestigationConversationId: id, conversationId: null }
  const investigation = { ...chat, id, taskId: null, autoInvestigationId: id }
  useCore.setState({ tasks: { [task.id]: repair }, conversations: { [id]: investigation } })
  selectConversation(id)
  expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: id })
  useCore.setState({
    tasks: { [task.id]: { ...repair, conversationId: id } },
    conversations: { [id]: { ...investigation, taskId: task.id } }
  })
  selectConversation(id)
  expect(useCore.getState()).toMatchObject({ section: 'tasks', selectedId: task.id, view: 'chat' })
})

describe('Git panel', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps the current content visible and its checkout while navigating', () => {
    useCore.setState({ tasks: { [task.id]: task }, conversations: { chat }, worktreesOpen: true })
    openGit('/repo/worktree')
    expect(useCore.getState()).toMatchObject({ gitPanelOpen: true, gitMaximized: false, worktreesOpen: true, utilityPanelOrder: ['git'], gitLocation: { project: '/repo/worktree', workspace: '/repo/worktree' } })
    setGitLocation('/repo', '/repo/other')
    selectConversation(chat.id)
    expect(useCore.getState()).toMatchObject({ gitPanelOpen: true, selectedConversationId: chat.id })
    expect(filesContext(useCore.getState()).scope?.conversationId).toBe(chat.id)
    openOverview()
    expect(useCore.getState()).toMatchObject({ gitPanelOpen: false, section: 'conversations', utilityPanelOrder: [] })
    openGit()
    expect(useCore.getState()).toMatchObject({ gitPanelOpen: true, gitLocation: { project: '/repo', workspace: '/repo/other' } })
  })

  it('follows a project-less chat\'s managed workspace for files', () => {
    const managed: Conversation = { ...chat, id: 'managed-chat', workspacePath: '/home/.antumi-lite/sessions/x/workspace', projectPaths: [], managedWorkspace: true, taskId: null }
    useCore.setState({ conversations: { [managed.id]: managed } })
    selectConversation(managed.id)
    expect(filesContext(useCore.getState())).toMatchObject({ scope: { conversationId: managed.id, roots: [managed.workspacePath] } })
  })

  it('shares the dock, stacking limit and maximize controls with other tools', () => {
    toggleFilesPanel()
    setFilesMaximized(true)
    openGit()
    expect(useCore.getState()).toMatchObject({ utilityPanelOrder: ['files', 'git'], filesMaximized: false, gitMaximized: false })
    setGitMaximized(true)
    expect(useCore.getState().gitMaximized).toBe(true)
    toggleBrowserPanel()
    expect(useCore.getState()).toMatchObject({ utilityPanelOrder: ['git', 'browser'], filesPanelOpen: false, gitMaximized: false })
    setGitMaximized(true)
    toggleGitPanel()
    expect(useCore.getState()).toMatchObject({ gitPanelOpen: false, gitMaximized: false, browserPanelOpen: true })
  })

  it('focuses the detached window on an exact checkout instead of opening a second panel', () => {
    const focus = vi.fn().mockResolvedValue(undefined)
    const send = vi.fn()
    const close = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('window', { antumi: { focusPanelWindow: focus, sendPanelCommand: send, closePanelWindow: close } })
    useCore.setState({ panelWindows: ['git'] })
    openGit('/repo/other')
    expect(focus).toHaveBeenCalledWith('git')
    expect(send).toHaveBeenCalledWith('git', { type: 'show-git', location: { project: '/repo/other', workspace: '/repo/other' } })
    expect(useCore.getState().gitPanelOpen).toBe(false)
    toggleGitPanel()
    expect(close).toHaveBeenCalledWith('git')
  })
})

describe('dismissing a utility tool by gesture', () => {
  it('closes only the dismissed tool and lets the other take the dock', () => {
    toggleFilesPanel()
    toggleBrowserPanel()
    setFilesMaximized(true)
    hideUtilityPanel('files')
    expect(useCore.getState()).toMatchObject({
      filesPanelOpen: false, filesMaximized: false,
      browserPanelOpen: true, utilityPanelOrder: ['browser']
    })
  })

  it('reveals the stacked tool under a maximized one when the front tool is dismissed', () => {
    toggleFilesPanel()
    toggleBrowserPanel()
    setBrowserMaximized(true)
    hideUtilityPanel('browser')
    expect(useCore.getState()).toMatchObject({
      filesPanelOpen: true, browserPanelOpen: false, browserMaximized: false, utilityPanelOrder: ['files']
    })
  })

  it('restores a maximized tool beside the chat without closing it', () => {
    toggleBrowserPanel()
    setBrowserMaximized(true)
    restoreUtilityPanels()
    expect(useCore.getState()).toMatchObject({ browserPanelOpen: true, browserMaximized: false, utilityPanelOrder: ['browser'] })
  })
})

describe('revealing a tool behind a maximized one', () => {
  it('brings a covered tool forward from its toolbar toggle instead of hiding it', () => {
    toggleFilesPanel()
    toggleBrowserPanel()
    setBrowserMaximized(true)
    toggleFilesPanel()
    expect(useCore.getState()).toMatchObject({
      filesPanelOpen: true, browserPanelOpen: true,
      filesMaximized: false, browserMaximized: false, utilityPanelOrder: ['files', 'browser']
    })
  })

  it('brings a covered tool forward from an explicit show', () => {
    toggleFilesPanel()
    toggleBrowserPanel()
    setBrowserMaximized(true)
    showFilesPanel()
    expect(useCore.getState()).toMatchObject({
      filesPanelOpen: true, browserPanelOpen: true,
      filesMaximized: false, browserMaximized: false, utilityPanelOrder: ['files', 'browser']
    })
    // A terminal stacked under a maximized files tool is revealed the same way.
    useCore.setState({
      filesPanelOpen: true, terminalPanelOpen: true, utilityPanelOrder: ['files', 'terminal'],
      browserPanelOpen: false, browserMaximized: false, filesMaximized: true
    })
    showTerminal('t1')
    expect(useCore.getState()).toMatchObject({
      terminalPanelOpen: true, filesPanelOpen: true, activeTerminalId: 't1',
      terminalMaximized: false, filesMaximized: false, utilityPanelOrder: ['files', 'terminal']
    })
  })

  it('still hides a visible tool from its own toggle', () => {
    toggleFilesPanel()
    toggleBrowserPanel()
    setBrowserMaximized(true)
    // The maximized tool closes from its toggle, leaving the other open and in view.
    toggleBrowserPanel()
    expect(useCore.getState()).toMatchObject({
      browserPanelOpen: false, browserMaximized: false,
      filesPanelOpen: true, filesMaximized: false, utilityPanelOrder: ['files']
    })
    // A visible docked tool that is not maximized still closes from its toggle.
    toggleBrowserPanel()
    expect(useCore.getState()).toMatchObject({ browserPanelOpen: true, filesPanelOpen: true, utilityPanelOrder: ['files', 'browser'] })
    toggleBrowserPanel()
    expect(useCore.getState()).toMatchObject({ browserPanelOpen: false, filesPanelOpen: true, utilityPanelOrder: ['files'] })
  })
})

describe('side panels while navigating', () => {
  it.each([
    { page: 'home', navigate: () => openOverview() },
    { page: 'worktrees', navigate: () => setWorktreesOpen(true) },
    { page: 'agents', navigate: () => selectSquad(null) },
    { page: 'task board', navigate: () => selectTask(null) },
    { page: 'task detail', navigate: () => selectTask(task.id, 'detail') },
    { page: 'empty conversation', navigate: () => selectConversation(null) }
  ])('closes the dock and its maximized state when opening $page', ({ navigate }) => {
    useCore.setState({ tasks: { [task.id]: task }, conversations: { chat } })
    selectConversation(chat.id)
    toggleBrowserPanel()
    toggleFilesPanel()
    setFilesMaximized(true)
    navigate()
    expect(useCore.getState()).toMatchObject({
      browserPanelOpen: false, terminalPanelOpen: false, portsPanelOpen: false, filesPanelOpen: false, gitPanelOpen: false,
      browserMaximized: false, terminalMaximized: false, portsMaximized: false, filesMaximized: false, gitMaximized: false,
      inspectorOpen: false, conversationInspectorOpen: false, utilityPanelOrder: []
    })
    selectConversation(chat.id)
    expect(useCore.getState().filesPanelOpen).toBe(false)
  })

  it('preserves dock order, maximization and inspector selection through settings', () => {
    useCore.setState({ conversations: { chat } })
    selectConversation(chat.id)
    showConversationChanges()
    setSettingsOpen(true)
    expect(useCore.getState().conversationInspectorOpen).toBe(true)
    setSettingsOpen(false)
    expect(useCore.getState().conversationInspectorOpen).toBe(true)
    toggleBrowserPanel()
    toggleFilesPanel()
    setFilesMaximized(true)
    setSettingsOpen(true, 'accounts')
    setSettingsOpen(true, 'appearance')
    setSettingsOpen(false)
    expect(useCore.getState()).toMatchObject({ browserPanelOpen: true, filesPanelOpen: true, filesMaximized: true, utilityPanelOrder: ['browser', 'files'] })
    setSettingsOpen(true)
    openOverview()
    expect(useCore.getState()).toMatchObject({ filesPanelOpen: false, utilityPanelOrder: [] })
  })

  it('restores a maximized browser after settings on the conversation overview', () => {
    toggleBrowserPanel()
    setBrowserMaximized(true)
    setSettingsOpen(true)
    setSettingsOpen(false)
    expect(useCore.getState()).toMatchObject({ browserPanelOpen: true, browserMaximized: true, utilityPanelOrder: ['browser'] })
  })

  it('reveals an explicitly selected tool from settings even when it was already open', () => {
    toggleBrowserPanel()
    toggleFilesPanel()
    setFilesMaximized(true)
    setSettingsOpen(true)
    toggleBrowserPanel()
    expect(useCore.getState()).toMatchObject({ settingsOpen: false, browserPanelOpen: true, filesPanelOpen: true, filesMaximized: false })
  })

  it('keeps panels open between conversations, task chats, discussions and chat drafts', () => {
    useCore.setState({ tasks: { [task.id]: { ...task, status: 'running' } }, conversations: { chat } })
    selectConversation(chat.id)
    toggleFilesPanel()
    selectConversation('another')
    selectTask(task.id, 'chat')
    selectDiscussion('discussion')
    openConversationDraft()
    expect(useCore.getState()).toMatchObject({ filesPanelOpen: true, utilityPanelOrder: ['files'] })
  })
})

describe('CLI installation terminal', () => {
  it('reveals the daemon terminal from settings without duplicating an announced tab', async () => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: ['agent-cli-installation'], close: () => {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, settingsOpen: true })
    const opening = installAgentCli('cursor')
    const terminal = { id: '00000001-0000-4000-8000-000000000000', sessionId: 'install', cwd: '/home', title: '安装 Cursor CLI', createdAt: 0 }
    useCore.setState({ terminals: [terminal] })
    expect(sent[0]).toMatchObject({ method: 'system.installAgentCli', params: { agent: 'cursor' } })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: terminal }))
    expect(await opening).toEqual(terminal)
    expect(useCore.getState()).toMatchObject({ settingsOpen: false, terminalPanelOpen: true, activeTerminalId: terminal.id, terminals: [terminal] })
  })
})

describe('inspector file navigation', () => {
  it('opens a conversation file from its chat surface and leaves review on the full list', () => {
    const conversation = { ...chat, taskId: null, workspacePath: '/project/api', projectPaths: ['/project/api', '/project/web'] }
    selectConversation(conversation.id)
    useCore.setState({ conversationInspectorTab: 'branch' })
    const surface = conversationSurface(conversation)
    const edit = { conversationId: chat.id, fold: 'turn-1', path: '../web/src/app.ts' }
    surface.showFileChange('../web/src/app.ts', edit)
    expect(useCore.getState()).toMatchObject({
      conversationInspectorOpen: true, conversationInspectorTab: 'changes',
      inspectorFile: { kind: 'conversation', id: chat.id, project: '/project/web', file: '/project/web/src/app.ts', edit }
    })
    expect(surface.inProject('../web/src/app.ts')).toBe(true)
    expect(surface.inProject('/Users/me/.claude/plans/plan.md')).toBe(false)
    const previous = useCore.getState().inspectorFile?.revision
    surface.showFileChange('../web/src/app.ts', edit)
    expect(useCore.getState().inspectorFile?.revision).not.toBe(previous)
    surface.showChanges()
    expect(useCore.getState()).toMatchObject({ conversationInspectorOpen: true, conversationInspectorTab: 'changes', inspectorFile: null })
  })

  it('opens task diffs and clears the selection when returning to the list', () => {
    useCore.setState({ taskInspectorTab: 'plan', terminalPanelOpen: true })
    showInspectorFile('task', task.id, '/project', '/wt/a.ts')
    expect(useCore.getState()).toMatchObject({
      inspectorOpen: true, taskInspectorTab: 'changes', terminalPanelOpen: false,
      inspectorFile: { kind: 'task', id: task.id, project: '/project', file: '/wt/a.ts' }
    })
    clearInspectorFile()
    expect(useCore.getState()).toMatchObject({ inspectorOpen: true, inspectorFile: null })
    showInspectorFile('task', task.id, '/project', 'b.ts')
    showTaskChanges()
    expect(useCore.getState().inspectorFile).toBeNull()
  })

  it('does not carry file selection to a different owner or chat surface', () => {
    selectTask(task.id)
    showInspectorFile('task', task.id, '/project', 'a.ts')
    selectTask(task.id)
    expect(useCore.getState().inspectorFile?.file).toBe('a.ts')
    selectTask('another')
    expect(useCore.getState().inspectorFile).toBeNull()
    selectConversation(chat.id)
    showInspectorFile('conversation', chat.id, '/project', 'b.ts')
    selectConversation('another')
    expect(useCore.getState().inspectorFile).toBeNull()
    showInspectorFile('conversation', 'another', '/project', 'b.ts')
    selectTask(task.id)
    expect(useCore.getState().inspectorFile).toBeNull()
    showInspectorFile('conversation', chat.id, '/project', 'b.ts')
    showConversationChanges()
    expect(useCore.getState().inspectorFile).toBeNull()
  })

  it('drops an opened file diff when leaving the changes tab', () => {
    selectConversation(chat.id)
    showInspectorFile('conversation', chat.id, '/project', 'a.ts')
    setConversationInspectorTab('changes')
    expect(useCore.getState().inspectorFile?.file).toBe('a.ts')
    setConversationInspectorTab('branch')
    expect(useCore.getState().inspectorFile).toBeNull()
    setConversationInspectorTab('changes')
    expect(useCore.getState().inspectorFile).toBeNull()
    selectTask(task.id)
    showInspectorFile('task', task.id, '/project', 'b.ts')
    setTaskInspectorTab('branch')
    expect(useCore.getState().inspectorFile).toBeNull()
  })
})

describe('home navigation', () => {
  it('opens on the conversations page and returns to the list from a chat', () => {
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: null })
    selectConversation('chat')
    openOverview()
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: null })
  })

  it('closes every other main page when home opens', () => {
    useCore.setState({
      selectedId: 'task', selectedConversationId: 'chat', section: 'conversations', conversationDraft: true,
      settingsOpen: true, worktreesOpen: true
    })
    openOverview()
    expect(useCore.getState()).toMatchObject({
      selectedId: null, selectedConversationId: null, section: 'conversations', conversationDraft: false,
      settingsOpen: false, worktreesOpen: false
    })
  })

  it.each([
    ['worktrees', () => setWorktreesOpen(true), () => setWorktreesOpen(false)],
    ['conversation draft', () => openConversationDraft(), closeConversationDraft],
    ['group chat draft', () => openDiscussionDraft(), closeConversationDraft]
  ])('falls back to conversations when %s closes', (_label, open, close) => {
    selectConversation('chat')
    open()
    close()
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: null })
  })

  it('opens one new page for a conversation or a group chat, switching between them with what was written', () => {
    openDiscussionDraft()
    expect(useCore.getState()).toMatchObject({ section: 'conversations', conversationDraft: true, conversationDraftMode: 'group', discussionDraftFrom: null })
    switchDraftMode('single', { text: '要讨论的', projects: ['/p'], agent: 'codex', model: null })
    expect(useCore.getState()).toMatchObject({ conversationDraftMode: 'single', conversationDraftCarry: { text: '要讨论的', projects: ['/p'], agent: 'codex' } })
    openConversationDraft()
    expect(useCore.getState()).toMatchObject({ conversationDraftMode: 'single', conversationDraftCarry: null })
  })

  it('starts a discussion draft from the new-chat home without reusing stale draft settings', () => {
    openConversationDraft(['/previous'])
    useCore.setState({ draftProfileId: 'previous' })
    openOverview()
    expect(useCore.getState().conversationDraft).toBe(false)

    const carry = { text: '要讨论的', projects: ['/current'], agent: 'codex' as const, model: null }
    switchDraftMode('group', carry)
    expect(useCore.getState()).toMatchObject({
      conversationDraft: true, conversationDraftMode: 'group', conversationDraftCarry: carry,
      conversationDraftProjects: null, draftProfileId: null
    })

    switchDraftMode('single', carry)
    expect(useCore.getState()).toMatchObject({
      conversationDraft: true, conversationDraftMode: 'single', conversationDraftCarry: carry
    })
  })

  it("opens a group chat member's notice on the group chat's page, a delegated agent's in its parent, and any other conversation on its own", () => {
    useCore.setState({
      conversations: { chat, member: { ...chat, id: 'member', discussionId: 'group' } },
      discussions: { group: Discussion.parse({
        id: '00000000-0000-4000-8000-000000000001', title: 'g', topic: 't', projectPaths: [], members: [], chairId: '00000000-0000-4000-8000-000000000002',
        maxRounds: 3, anonymous: false, state: 'done', step: null, round: 1, lastRound: 1, pinnedAt: null, archivedAt: null, createdAt: 0, updatedAt: 0
      }) }
    })
    openConversationTarget('member')
    expect(useCore.getState()).toMatchObject({ section: 'discussions', selectedDiscussionId: 'group' })
    openConversationTarget('chat')
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: 'chat' })
    // A delegated agent's request is answered in the conversation that sent it.
    useCore.setState((state) => ({ conversations: { ...state.conversations, child: { ...chat, id: 'child', parentConversationId: 'chat' } } }))
    openConversationTarget('child')
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: 'chat' })
  })

  it('goes back to the task board when a task closes', () => {
    useCore.setState({ tasks: { task }, conversations: { chat } })
    selectTask('task')
    selectTask(null)
    expect(useCore.getState()).toMatchObject({ section: 'tasks', selectedId: null })
  })

  it('opens the task chat and changes inspector for review, without resolving any reason', () => {
    useCore.setState({ tasks: { task }, conversations: { chat }, taskInspectorTab: 'plan' })
    const items = actionableItems(useCore.getState())
    const item = items[0]
    if (!item) throw new Error('expected a review item')
    openOverview()
    openAttentionItem(item)
    expect(useCore.getState()).toMatchObject({ selectedId: task.id, view: 'chat', inspectorOpen: true, taskInspectorTab: 'changes' })
    expect(actionableItems(useCore.getState())).toEqual(items)
  })

  it('opens a review without chat on its details and an approval in its existing chat', () => {
    const withoutChat = { ...task, conversationId: null }
    useCore.setState({ tasks: { task: withoutChat } })
    const review = actionableItems(useCore.getState())[0]
    if (!review) throw new Error('expected a review item')
    openAttentionItem(review)
    expect(useCore.getState().view).toBe('detail')
    const free = { ...chat, taskId: null }
    useCore.setState({ tasks: {}, conversations: { chat: free }, unseen: { chat: true } })
    const item = actionableItems(useCore.getState())[0]
    if (!item) throw new Error('expected an approval item')
    openOverview()
    openAttentionItem(item)
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: 'chat', unseen: {} })
    expect(actionableItems(useCore.getState())).toEqual([item])
  })

  it('does not navigate to a task deleted or finished since its row rendered', () => {
    const item = actionableItems({ tasks: { task }, conversations: {} })[0]
    if (!item) throw new Error('expected a review item')
    openOverview()
    openAttentionItem(item)
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: null })
    useCore.setState({ tasks: { task: { ...task, status: 'done' } } })
    openAttentionItem(item)
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: null })
  })
})

describe('attention snapshot retry', () => {
  function connect(features = ['task-conversation-summaries']) {
    const sent: Array<{ id: number; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features, close: () => {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, connection: 'connected', conversations: { chat }, attentionSummaryLoading: false, attentionSummaryError: 'previous failure' })
    return { rpc, sent }
  }

  it('keeps the previous data on failure and replaces it after a successful retry', async () => {
    const { rpc, sent } = connect()
    const loading = refreshAttentionSummaries()
    expect(useCore.getState().attentionSummaryLoading).toBe(true)
    await refreshAttentionSummaries()
    expect(sent).toHaveLength(1)
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, error: { code: -32000, message: 'snapshot failed' } }))
    await loading
    expect(useCore.getState()).toMatchObject({ conversations: { chat }, attentionSummaryError: 'snapshot failed', attentionSummaryLoading: false })
    const retry = refreshAttentionSummaries()
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1]?.id, result: [] }))
    await retry
    expect(useCore.getState()).toMatchObject({ conversations: {}, attentionSummaryError: null, attentionSummaryLoading: false, attentionSummaryMode: 'complete' })
  })

  it('does not apply a reply from a connection that has since been replaced', async () => {
    const { rpc, sent } = connect()
    const loading = refreshAttentionSummaries()
    useCore.setState({ rpc: null, connection: 'connecting' })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: [] }))
    await loading
    expect(useCore.getState().conversations).toEqual({ chat })
  })

  it('keeps loaded task chats on a limited core while refreshing independent summaries', async () => {
    const { rpc, sent } = connect([])
    const loading = refreshAttentionSummaries()
    expect(sent[0]?.params).toEqual({})
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: [] }))
    await loading
    expect(useCore.getState()).toMatchObject({ conversations: { chat }, attentionSummaryMode: 'limited', attentionSummaryLoading: false })
  })
})

describe('new conversation page', () => {
  const profile = AgentProfile.parse({ id: '11111111-1111-4111-8111-111111111111', name: 'Reviewer', agent: 'codex', archivedAt: null, createdAt: 1, updatedAt: 1 })
  const from = { key: 'copied', title: 'Source', configuration: { agent: 'codex' as const, profileId: profile.id, projectPaths: ['/code/app'], model: 'gpt-6', effort: 'high', permissionMode: 'plan' } }

  it('keeps a reusable profile from the configuration or explicit selection', () => {
    const other = { ...profile, id: '22222222-2222-4222-8222-222222222222', audience: 'both' as const }
    useCore.setState({ agentProfiles: { [profile.id]: profile, [other.id]: other } })
    openConversationDraft(from.configuration.projectPaths, null, from)
    expect(useCore.getState().draftProfileId).toBe(profile.id)
    openConversationDraft(from.configuration.projectPaths, null, from, other.id)
    expect(useCore.getState().draftProfileId).toBe(other.id)
    openConversationDraft(undefined, null, null, profile.id)
    expect(useCore.getState().draftProfileId).toBe(profile.id)
  })

  it.each(['missing', 'archived', 'channels', 'agent-changed'] as const)('drops a %s profile without discarding copied settings', (change) => {
    const current = { ...profile,
      ...(change === 'archived' ? { archivedAt: 2 } : {}),
      ...(change === 'channels' ? { audience: 'channels' as const } : {}),
      ...(change === 'agent-changed' ? { agent: 'claude' as const } : {})
    }
    useCore.setState({ agentProfiles: change === 'missing' ? {} : { [current.id]: current }, draftProfileId: profile.id })
    openConversationDraft(from.configuration.projectPaths, null, from)
    expect(useCore.getState()).toMatchObject({ draftProfileId: null, conversationDraftFrom: from, conversationDraftProjects: { paths: from.configuration.projectPaths } })
    expect(reusableAgentProfile(useCore.getState().agentProfiles, profile.id, 'codex')).toBeNull()
  })

  it('clears a pinned profile when opening an ordinary, project or issue draft', () => {
    useCore.setState({ agentProfiles: { [profile.id]: profile } })
    for (const projects of [undefined, ['/code/app']]) {
      openConversationDraft(undefined, null, null, profile.id)
      openConversationDraft(projects)
      expect(useCore.getState().draftProfileId).toBeNull()
    }
    openConversationDraft(undefined, null, from)
    openConversationDraft(['/code/issue'], { provider: 'github', instance: 'default', key: '1', title: 'Bug', url: 'https://example.com/1', source: 'GitHub' })
    expect(useCore.getState()).toMatchObject({ draftProfileId: null, conversationDraftFrom: null })
  })

  it('remounts for every reuse even with the same profile, and when leaving a pinned draft', () => {
    const keys = [conversationDraftKey(profile.id, null), conversationDraftKey(profile.id, from), conversationDraftKey(profile.id, { ...from, key: 'another' })]
    expect(new Set(keys).size).toBe(3)
    expect(conversationDraftKey(null, null)).toBe('blank')
    expect(conversationDraftKey(null, from)).toBe('copied:')
    expect(conversationDraftKey(profile.id, from)).not.toBe(conversationDraftKey(null, from))
  })

  it('reuses accounts only for their own agent and never alongside a provider', () => {
    const account = { id: 'work', agent: 'codex' as const, label: 'Work', email: null, plan: null, signedIn: true, createdAt: 1 }
    const accounts = { accounts: [account], active: {}, autoSwitch: false }
    expect(reusableAgentAccount(accounts, 'codex', 'work', null)).toBe('work')
    expect(reusableAgentAccount(null, 'codex', 'work', null)).toBe('work')
    expect(reusableAgentAccount(accounts, 'claude', 'work', null)).toBeNull()
    expect(reusableAgentAccount(accounts, 'codex', 'removed', null)).toBeNull()
    expect(reusableAgentAccount(accounts, 'codex', 'work', 'provider')).toBeNull()
    expect(reusableAgentAccount(accounts, 'codex', null, null)).toBeNull()
  })

  it('clears copied settings when opening an ordinary draft or an investigation', () => {
    const from = { key: 'copied', title: 'Source', configuration: { agent: 'codex' as const, projectPaths: ['/code/app'], model: 'gpt-6', effort: 'high', permissionMode: 'plan' } }
    openConversationDraft(from.configuration.projectPaths, null, from)
    expect(useCore.getState().conversationDraftFrom).toEqual(from)
    openConversationDraft()
    expect(useCore.getState().conversationDraftFrom).toBeNull()
    openConversationDraft(from.configuration.projectPaths, null, from)
    openConversationDraft(['/code/issue'], { provider: 'github', instance: 'default', key: '1', title: 'Bug', url: 'https://example.com/1', source: 'GitHub' })
    expect(useCore.getState().conversationDraftFrom).toBeNull()
  })

  it('starts with the projects it was opened for, anew each time, and with none otherwise', () => {
    openConversationDraft(['/code/antumi'])
    const first = useCore.getState().conversationDraftProjects
    expect(useCore.getState()).toMatchObject({ conversationDraft: true, conversationDraftProjects: { paths: ['/code/antumi'] } })
    openConversationDraft(['/code/antumi'])
    expect(useCore.getState().conversationDraftProjects).not.toBe(first)
    openConversationDraft()
    expect(useCore.getState().conversationDraftProjects).toBeNull()
  })
})

describe('tasks starting', () => {
  it('marks a task while its start is under way, once however often it is asked', () => {
    setTaskStarting('a', true)
    setTaskStarting('a', true)
    setTaskStarting('b', true)
    expect(useCore.getState().startingTasks).toEqual(['a', 'b'])
    setTaskStarting('a', false)
    expect(useCore.getState().startingTasks).toEqual(['b'])
    setTaskStarting('b', false)
  })
})

describe('opening a task\'s chat while it starts', () => {
  it('shows the chat at once, marked starting, and stays there once it has started', async () => {
    let finish: (value: unknown) => void = () => {}
    const started = openChatWhileStarting('task', () => new Promise((resolve) => { finish = resolve }))
    expect(useCore.getState()).toMatchObject({ selectedId: 'task', view: 'chat', startingTasks: ['task'] })
    finish({ id: 'task' })
    expect(await started).toBe(true)
    expect(useCore.getState()).toMatchObject({ view: 'chat', startingTasks: [] })
  })

  it('goes back to the details when the start fails', async () => {
    expect(await openChatWhileStarting('task', async () => null)).toBe(false)
    expect(useCore.getState()).toMatchObject({ selectedId: 'task', view: 'detail', startingTasks: [] })
  })

  it('stays on the chat when a start fails for a task with an existing conversation, and returns to detail otherwise', async () => {
    const existing = { ...task, id: 'planned', status: 'pending' as const, conversationId: 'conv-1' }
    useCore.setState({ tasks: { [existing.id]: existing } })
    expect(await openChatWhileStarting(existing.id, async () => null)).toBe(false)
    expect(useCore.getState()).toMatchObject({ selectedId: existing.id, view: 'chat', startingTasks: [] })

    const noChat = { ...task, id: 'running-no-chat', status: 'running' as const, conversationId: null }
    useCore.setState({ tasks: { [noChat.id]: noChat } })
    expect(await openChatWhileStarting(noChat.id, async () => null)).toBe(false)
    expect(useCore.getState()).toMatchObject({ selectedId: noChat.id, view: 'detail', startingTasks: [] })
  })

  it('clears startingTasks and returns to details when the start callback throws for a task without a chat', async () => {
    await expect(openChatWhileStarting('task', async () => { throw new Error('boom') })).rejects.toThrow('boom')
    expect(useCore.getState()).toMatchObject({ selectedId: 'task', view: 'detail', startingTasks: [] })
  })
})

describe('plugin pages', () => {
  const forum = PluginInfo.parse({
    id: 'dev.antumi.forum', version: '1.0.0', enabled: true, sources: [], versions: ['1.0.0'], origin: { kind: 'bundled' }, problem: null,
    pages: [{ id: 'forum', label: '论坛', translations: { en: { label: 'Forum' } }, entry: 'page/index.html' }]
  })

  it('opens a page over everything, leaving it on another choice and back to the chat it came from', () => {
    useCore.setState({ conversations: { chat }, plugins: [forum] })
    selectConversation(chat.id)
    toggleFilesPanel()
    useCore.setState({ worktreesOpen: true })
    openPluginPage(forum.id, 'forum')
    expect(useCore.getState()).toMatchObject({ section: 'plugin', pluginPage: { plugin: forum.id, page: 'forum' }, worktreesOpen: false, filesPanelOpen: false, selectedConversationId: chat.id })
    expect(filesContext(useCore.getState())).toEqual({ key: 'page', scope: null })
    // Panel windows hear of it as the page it is.
    expect(PanelContext.safeParse(panelContext(useCore.getState())).success).toBe(true)
    leavePluginPage()
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: chat.id, pluginPage: null })
  })

  it('is left by selecting a conversation, a task or the conversation list, and kept under settings', () => {
    useCore.setState({ conversations: { chat }, tasks: { [task.id]: task }, plugins: [forum] })
    openPluginPage(forum.id, 'forum')
    setSettingsOpen(true)
    setSettingsOpen(false)
    expect(useCore.getState().section).toBe('plugin')
    selectConversation(chat.id)
    expect(useCore.getState().section).toBe('conversations')
    openPluginPage(forum.id, 'forum')
    selectTask(task.id)
    expect(useCore.getState().section).toBe('tasks')
    openPluginPage(forum.id, 'forum')
    openOverview()
    expect(useCore.getState()).toMatchObject({ section: 'conversations' })
    openPluginPage(forum.id, 'forum')
    selectSquad(null)
    expect(useCore.getState().section).toBe('squads')
  })

  it('closes the page when its plugin is disabled, uninstalled or no longer ships it', () => {
    useCore.setState({ plugins: [forum] })
    openPluginPage(forum.id, 'forum')
    receivePlugins([{ ...forum, version: '1.1.0' }])
    expect(useCore.getState()).toMatchObject({ section: 'plugin', plugins: [{ version: '1.1.0' }] })
    receivePlugins([{ ...forum, enabled: false }])
    expect(useCore.getState()).toMatchObject({ section: 'conversations', pluginPage: null })
    openPluginPage(forum.id, 'forum')
    receivePlugins([])
    expect(useCore.getState()).toMatchObject({ section: 'conversations', pluginPage: null, plugins: [] })
    receivePlugins([forum])
    openPluginPage(forum.id, 'forum')
    receivePlugins([{ ...forum, pages: [] }])
    expect(useCore.getState()).toMatchObject({ section: 'conversations', pluginPage: null })
  })

  it('forgets a page gone while elsewhere without moving the user', () => {
    useCore.setState({ conversations: { chat }, plugins: [forum] })
    openPluginPage(forum.id, 'forum')
    selectConversation(chat.id)
    receivePlugins([])
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: chat.id, pluginPage: null })
  })
})

describe('settings RPC saves', () => {
  it('sends settings in order and reports failures without blocking the next save', async () => {
    const { setChatSettings } = await import('./core-store')
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: [], close: () => {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, chatSettings: { promptSuggestions: true, maxConcurrentAgents: 20 } })
    const failed = setChatSettings({ maxConcurrentAgents: 21 })
    const saved = setChatSettings({ agentConcurrency: { codex: 8 } })
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ method: 'system.setChatSettings', params: { maxConcurrentAgents: 21 } })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, error: { code: -32000, message: 'write failed' } }))
    expect(await failed).toBe(false)
    expect(useCore.getState().error).toBe('write failed')
    await vi.waitFor(() => expect(sent).toHaveLength(2))
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1]?.id, result: { promptSuggestions: true, maxConcurrentAgents: 20, agentConcurrency: { codex: 8 } } }))
    expect(await saved).toBe(true)
    expect(useCore.getState().chatSettings).toMatchObject({ maxConcurrentAgents: 20, agentConcurrency: { codex: 8 } })
  })

  it('reports account rename failures to the editing form', async () => {
    const { renameAccount } = await import('./core-store')
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: [], close: () => {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc })
    const result = renameAccount('codex', 'default', 'new name')
    expect(sent[0]).toMatchObject({ method: 'accounts.rename', params: { agent: 'codex', id: 'default', label: 'new name' } })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, error: { code: -32000, message: 'rename failed' } }))
    expect(await result).toBe(false)
    expect(useCore.getState().error).toBe('rename failed')
  })
})

describe('conversation loading', () => {
  function connect() {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: [], close: () => {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, connection: 'connected' })
    return { rpc, sent }
  }

  it('reports a read that put the conversation in the store', async () => {
    const { rpc, sent } = connect()
    const id = '00000001-0000-4000-8000-000000000001'
    const loading = loadConversation(id)
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ method: 'conversations.get', params: { id } })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: { ...chat, id } }))
    await expect(loading).resolves.toBe(true)
    expect(useCore.getState().conversations[id]).toEqual({ ...chat, id })
    expect(useCore.getState().error).toBeNull()
  })

  it('reports a failed read and keeps the shared error for other callers', async () => {
    const { rpc, sent } = connect()
    const id = '00000002-0000-4000-8000-000000000002'
    const loading = loadConversation(id)
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, error: { code: -32000, message: 'read failed' } }))
    await expect(loading).resolves.toBe(false)
    expect(useCore.getState().conversations[id]).toBeUndefined()
    expect(useCore.getState().error).toBe('read failed')
  })

  it('reports a read attempted without a connection as not loaded', async () => {
    await expect(loadConversation(chat.id)).resolves.toBe(false)
    expect(useCore.getState().error).toBeTruthy()
  })
})

describe('chat catalog invalidation', () => {
  it('drops that agent\'s cached models when another account becomes active', async () => {
    const catalog = { models: [{ id: 'm1', label: 'Model 1', description: null, efforts: [], isDefault: true }] }
    const rpc = {
      features: [],
      async call(method: string) {
        if (method === 'conversations.chatCatalog') return catalog
        if (method === 'accounts.activate') {
          return {
            accounts: [{ id: 'second', agent: 'claude', label: null, email: null, plan: null, signedIn: true, createdAt: 0 }],
            active: { claude: 'second' }, autoSwitch: true
          }
        }
        return null
      },
      close() {},
      closed: new Promise(() => {})
    } as unknown as RpcConnection
    invalidateChatCatalog()
    useCore.setState({ rpc })
    prefetchChatCatalog(rpc, 'claude', 'claude', null)
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    await vi.waitFor(() => expect(cachedChatCatalog(rpc, 'claude')).toEqual(catalog))
    await vi.waitFor(() => expect(cachedChatCatalog(rpc, 'codex')).toEqual(catalog))

    await activateAccount('claude', 'second')
    expect(cachedChatCatalog(rpc, 'claude')).toBeUndefined()
    expect(cachedChatCatalog(rpc, 'codex')).toEqual(catalog)
  })

  // The event listeners live inside startCoreConnection, which opens a real RPC socket; without a
  // DOM mount the wiring is guarded at the source instead.
  it('invalidates cached catalogs from the core events that change what agents offer', () => {
    const source = readFileSync(new URL('./core-store.ts', import.meta.url), 'utf8')
    const listeners = (name: string): string => {
      const start = source.indexOf(`listen('${name}'`)
      expect(start, name).toBeGreaterThanOrEqual(0)
      const end = source.indexOf('\n        listen(', start + 1)
      return source.slice(start, end === -1 ? undefined : end)
    }
    expect(source).toContain("import { invalidateChatCatalog } from './agent-models'")
    expect(listeners('system.agentCliChanged')).toContain('invalidateChatCatalog(status.agent)')
    expect(listeners('system.environmentChanged')).toContain('invalidateChatCatalog()')
    expect(listeners('accounts.changed')).toContain('invalidateChatCatalog()')
    const settings = listeners('system.chatSettingsChanged')
    expect(settings).toContain('agentProxy')
    expect(settings).toContain('invalidateChatCatalog()')
    expect(settings).toContain('agentBackends')
    expect(settings).toContain('invalidateChatCatalog(agent)')
  })
})
