// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BrowserTab, Conversation, Task } from '@antumi/protocol'
import { browserContextText, browserConversationChoices, browserConversationTarget, sendBrowserContextToComposer, shownChoices } from './browser-context'
import { useCore } from './core-store'
import { takeComposerInsertions } from './composer-insertions'
import { discussionDrafts } from './discussion-drafts'

vi.mock('./helper-conversations', () => ({ focusChatInput: vi.fn() }))

const conversation = Conversation.parse({ id: '11111111-1111-4111-8111-111111111111', title: 'Web app', titleLocked: false, agent: 'claude', workspacePath: '/project', managedWorkspace: false, sessionId: null, projectPaths: [], createdAt: 1, updatedAt: 1 })
const tab = BrowserTab.parse({ id: '55555555-5555-4555-8555-555555555555', conversationId: null, userOwned: true, url: 'http://localhost/', title: 'Example', loading: false, active: true, createdAt: 1 })

beforeEach(() => { useCore.setState(useCore.getInitialState(), true); takeComposerInsertions(null); takeComposerInsertions(conversation.id) })
afterEach(() => vi.unstubAllGlobals())

describe('browser feedback in the chat composer', () => {
  it('queues page context and its image without starting a conversation or replacing existing input', async () => {
    useCore.setState({ section: 'conversations', selectedConversationId: conversation.id, conversations: { [conversation.id]: conversation } })
    const context = { url: tab.url, title: 'Example', text: 'Selected text', selector: '#buy', html: '<button id="buy">Buy</button>', styles: { display: 'flex' } }
    const text = browserContextText(context, tab.id)
    await sendBrowserContextToComposer(tab, text, [{ id: `${'a'.repeat(64)}.jpg`, width: 100, height: 60 }])
    const pending = takeComposerInsertions(conversation.id)
    expect(pending).toHaveLength(1)
    expect(pending[0]?.text).toContain('#buy')
    expect(pending[0]?.text).toContain('display: flex;')
    expect(pending[0]?.images).toHaveLength(1)
    expect(takeComposerInsertions(conversation.id)).toEqual([])
    expect(useCore.getState().conversationDraft).toBe(false)
  })

  it('uses the task conversation even if it is not listed as a free conversation', () => {
    const task = Task.parse({ id: 'task', title: 'Fix checkout', details: '', status: 'running', agent: 'claude', repos: [], dependsOn: [], conversationId: 'task-conversation', createdAt: 1, updatedAt: 1 })
    useCore.setState({ section: 'tasks', selectedId: task.id, tasks: { [task.id]: task } })
    expect(browserConversationTarget(useCore.getState(), tab)).toBe('task-conversation')
    expect(browserConversationChoices(useCore.getState())).toContainEqual({ id: 'task-conversation', title: 'Fix checkout' })
  })

  it('offers context on the new-conversation page when no existing conversation is selected', async () => {
    await sendBrowserContextToComposer(tab, 'Page feedback')
    expect(useCore.getState().conversationDraft).toBe(true)
    expect(takeComposerInsertions(null)).toEqual([{ text: 'Page feedback', images: [] }])
  })
  it('keeps context in an open new-conversation draft even if the page belongs to another chat', async () => {
    useCore.setState({ section: 'conversations', conversationDraft: true, conversations: { [conversation.id]: conversation } })
    await sendBrowserContextToComposer({ ...tab, conversationId: conversation.id }, 'Draft feedback')
    expect(takeComposerInsertions(null)).toEqual([{ text: 'Draft feedback', images: [] }])
    expect(takeComposerInsertions(conversation.id)).toEqual([])
  })

  it('does not write a group-chat draft capture into the hidden single-chat draft', async () => {
    useCore.setState({ section: 'conversations', conversationDraft: true, conversationDraftMode: 'group', selectedConversationId: conversation.id, conversations: { [conversation.id]: conversation } })
    expect(await sendBrowserContextToComposer(tab, 'Group feedback')).toBe(false)
    expect(takeComposerInsertions(null)).toEqual([])
    expect(useCore.getState().error).toBeTruthy()
  })

  it('appends page text to the active group-chat draft topic', async () => {
    const key = 'new:group-capture-test'
    discussionDrafts.clear(key)
    useCore.setState({
      section: 'conversations', conversationDraft: true, conversationDraftMode: 'group', conversationDraftDiscussionKey: key,
      conversations: { [conversation.id]: conversation }
    })
    expect(await sendBrowserContextToComposer(tab, 'First page')).toBe(true)
    expect(discussionDrafts.get(key).data.text).toBe('First page')
    expect(takeComposerInsertions(null)).toEqual([])
    expect(useCore.getState().error).toBeNull()
    expect(await sendBrowserContextToComposer(tab, 'Second page')).toBe(true)
    expect(discussionDrafts.get(key).data.text).toBe('First page\n\nSecond page')
    // Screenshots still have no attachment route here; the topic must stay untouched and say why.
    expect(await sendBrowserContextToComposer(tab, 'Shot', [{ id: `${'a'.repeat(64)}.jpg`, width: 10, height: 10 }])).toBe(false)
    expect(useCore.getState().error).toBeTruthy()
    expect(discussionDrafts.get(key).data.text).toBe('First page\n\nSecond page')
    discussionDrafts.clear(key)
  })

  it('opens the task chat when a capture is sent from the task detail view', async () => {
    const conversationId = 'task-conversation'
    const task = Task.parse({ id: 'task', title: 'Fix checkout', details: '', status: 'done', agent: 'claude', repos: [], dependsOn: [], conversationId, createdAt: 1, updatedAt: 2 })
    useCore.setState({
      section: 'tasks', selectedId: task.id, view: 'detail', tasks: { [task.id]: task },
      conversations: { [conversationId]: { ...conversation, id: conversationId } }
    })
    expect(await sendBrowserContextToComposer(tab, 'Task feedback')).toBe(true)
    expect(useCore.getState().view).toBe('chat')
    expect(takeComposerInsertions(conversationId)).toEqual([{ text: 'Task feedback', images: [] }])
  })

  it('sends a capture to the origin chat of an unstarted source investigation task', async () => {
    const originId = '22222222-2222-4222-8222-222222222222'
    const origin = { ...conversation, id: originId }
    const task = Task.parse({
      id: 'task', title: 'Investigate', details: '', status: 'pending', agent: 'claude', repos: [], dependsOn: [],
      conversationId: null, sourceInvestigationOnly: true, sourceInvestigationConversationId: originId, createdAt: 1, updatedAt: 2
    })
    useCore.setState({ section: 'tasks', selectedId: task.id, view: 'detail', tasks: { [task.id]: task }, conversations: { [originId]: origin } })
    expect(browserConversationTarget(useCore.getState(), tab)).toBe(originId)
    expect(await sendBrowserContextToComposer(tab, 'Investigation feedback')).toBe(true)
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: originId })
    expect(takeComposerInsertions(originId)).toEqual([{ text: 'Investigation feedback', images: [] }])
  })

  it('forwards detached browser feedback with its image and waits for the main window receipt', async () => {
    vi.stubGlobal('location', { hash: '#panel-browser' })
    let accept: ((value: boolean) => void) | undefined
    const send = vi.fn(() => new Promise<boolean>((resolve) => { accept = resolve }))
    vi.stubGlobal('window', { antumi: { sendPanelBrowserContext: send } })
    const images = [{ id: `${'a'.repeat(64)}.jpg`, width: 100, height: 60 }]
    const sending = sendBrowserContextToComposer(tab, 'Feedback', images)
    expect(send).toHaveBeenCalledWith({ tab, text: 'Feedback', images })
    expect(takeComposerInsertions(null)).toEqual([])
    expect(takeComposerInsertions(conversation.id)).toEqual([])
    expect(useCore.getState().conversationDraft).toBe(false)
    if (!accept) throw new Error('Missing IPC request')
    accept(true)
    expect(await sending).toBe(true)
  })

  it('shows rejected or disconnected chat deliveries instead of reporting success', async () => {
    vi.stubGlobal('location', { hash: '#panel-browser' })
    const send = vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('Disconnected'))
    vi.stubGlobal('window', { antumi: { sendPanelBrowserContext: send } })
    expect(await sendBrowserContextToComposer(tab, 'Feedback')).toBe(false)
    expect(useCore.getState().error).toBeTruthy()
    expect(await sendBrowserContextToComposer(tab, 'Feedback')).toBe(false)
    expect(useCore.getState().error).toBe('Disconnected')
    expect(takeComposerInsertions(null)).toEqual([])
  })

})

describe('conversations a page can be shared with', () => {
  it('lists task chats among the rest by time, the latest first', () => {
    const at = (id: string, title: string, updatedAt: number) => ({ ...conversation, id, title, updatedAt })
    const task = Task.parse({ id: 'task', title: 'Fix checkout', details: '', status: 'running', agent: 'claude', repos: [], dependsOn: [], conversationId: 'task-conversation', createdAt: 1, updatedAt: 20 })
    useCore.setState({ conversations: { old: at('old', 'Old', 10), new: at('new', 'New', 30) }, tasks: { [task.id]: task } })
    expect(browserConversationChoices(useCore.getState()).map((item) => item.title)).toEqual(['New', 'Fix checkout', 'Old'])
  })

  it('shows the first few and counts the rest, keeping the picked one listed', () => {
    const choices = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, title: id }))
    expect(shownChoices(choices, 2, null)).toEqual({ shown: [choices[0], choices[1]], more: 3 })
    expect(shownChoices(choices, 2, 'a')).toEqual({ shown: [choices[0], choices[1]], more: 3 })
    expect(shownChoices(choices, 2, 'd')).toEqual({ shown: [choices[0], choices[1], choices[3]], more: 2 })
    expect(shownChoices(choices, 10, null)).toEqual({ shown: choices, more: 0 })
  })
})
