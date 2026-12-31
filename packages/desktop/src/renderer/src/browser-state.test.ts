import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRpcClient, type BrowserStatus, type BrowserTab, type RpcConnection } from '@antumi/protocol'
import { ALL_TABS, beginWatchAllBrowser, browserPanelPhase, browserTabsLoaded, closeBrowserTab, fileUrl, firstBrowserCall, focusBrowserConversation, focusBrowserTab, hostOrderForConversation, isStartPageTab, receiveAllBrowserTabs, receiveBrowserTabs, receiveWatchedBrowserTabs, runBrowserShortcut, selectAfter, selectBrowserTab, useBrowserReload, useBrowserTabs, useBrowserWatch, USER_TABS } from './browser-state'
import { useCore } from './core-store'

const tab = (id: string, active = false, patch: Partial<BrowserTab> = {}): BrowserTab => ({ id, conversationId: 'c', url: 'http://localhost/', title: '', loading: false, active, userDriving: false, agentActing: false, viewport: null, createdAt: 1, ...patch })

// A browser connection whose requests are only recorded, never answered.
const connectBrowser = (): Array<{ id: number; method: string; params: unknown }> => {
  const sent: Array<{ id: number; method: string; params: unknown }> = []
  const rpc: RpcConnection = { ...createRpcClient((frame) => sent.push(JSON.parse(frame))), features: ['browser'], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, connection: 'connected' })
  return sent
}

// A browser connection whose reopen request answers with the restored tab, or none on an empty stack.
const connectReopen = (opened: BrowserTab | null): Array<{ id: number; method: string; params: unknown }> => {
  const sent: Array<{ id: number; method: string; params: unknown }> = []
  const client = createRpcClient((frame) => {
    const request = JSON.parse(frame)
    sent.push(request)
    if (request.method === 'browser.reopenTab') client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: opened }))
  })
  const rpc: RpcConnection = { ...client, features: ['browser'], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, connection: 'connected' })
  return sent
}

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  useBrowserTabs.setState({}, true)
  useBrowserWatch.setState({ rpc: null, answered: false })
  useBrowserReload.setState({ reload: null }, true)
})

describe('selectAfter', () => {
  it('keeps the selection while its tab is open, else follows the agent, else the newest', () => {
    expect(selectAfter(undefined, [tab('a'), tab('b', true)]).selectedId).toBe('b')
    expect(selectAfter({ tabs: [], selectedId: 'a' }, [tab('a'), tab('b', true)]).selectedId).toBe('a')
    expect(selectAfter({ tabs: [], selectedId: 'gone' }, [tab('a'), tab('b')]).selectedId).toBe('b')
    expect(selectAfter({ tabs: [], selectedId: 'a' }, []).selectedId).toBeNull()
  })

  it('takes the tab to the right when the shown tab closes, else the one to its left', () => {
    expect(selectAfter({ tabs: [tab('a'), tab('b'), tab('c')], selectedId: 'b' }, [tab('a'), tab('c')]).selectedId).toBe('c')
    expect(selectAfter({ tabs: [tab('a'), tab('b'), tab('c')], selectedId: 'c' }, [tab('a'), tab('b')]).selectedId).toBe('b')
    expect(selectAfter({ tabs: [tab('a'), tab('b')], selectedId: 'b' }, [tab('a')]).selectedId).toBe('a')
    // A tab far to the right closed: the one to its left stays next even if other owners' tabs sit in between.
    expect(selectAfter({ tabs: [tab('x'), tab('a'), tab('b')], selectedId: 'b' }, [tab('x'), tab('a')]).selectedId).toBe('a')
  })
})

describe('a tab a page opens for the user', () => {
  it('takes the panel when it first appears, once, and not from a link that opened in the background', () => {
    useBrowserTabs.setState({}, true)
    receiveAllBrowserTabs([tab('a'), tab('b', true)])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('b')
    // An agent's or a background tab appears: the view stays on what the user was looking at.
    receiveBrowserTabs('c', [tab('a'), tab('b'), tab('popup', true)])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('b')
    // A link the user clicked opens in front: the panel follows it.
    receiveBrowserTabs('c', [tab('a'), tab('b'), tab('popup'), tab('detail', true, { userFocus: true })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('detail')
    // Choosing another tab is the user's call, even while the new tab is still open.
    selectBrowserTab(ALL_TABS, 'a')
    receiveBrowserTabs('c', [tab('a'), tab('b'), tab('popup'), tab('detail', true, { userFocus: true, title: 'loaded' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('a')
  })
})

describe('browser tab shortcuts', () => {
  it('cycles through the strip in order, wrapping at either end', () => {
    useBrowserTabs.setState({}, true)
    receiveAllBrowserTabs([tab('a', true), tab('b'), tab('c')])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('a')
    runBrowserShortcut('next-tab')
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('b')
    runBrowserShortcut('next-tab')
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('c')
    runBrowserShortcut('next-tab')
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('a')
    runBrowserShortcut('previous-tab')
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('c')
  })
})

describe('a tab still awaited while the user looks at another', () => {
  beforeEach(() => {
    useBrowserTabs.setState({}, true)
    // A previous test may have left a focus waiting for a tab that never arrived.
    selectBrowserTab(ALL_TABS, null)
  })

  it('keeps the user\'s choice when a conversation\'s first tab appears after they chose one', () => {
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserConversation('conv')
    selectBrowserTab(ALL_TABS, 'u2')
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u2')
  })

  it('still brings a conversation\'s first tab forward when the user has not chosen another', () => {
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null })])
    focusBrowserConversation('conv')
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u1')
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('a')
  })

  it('keeps waiting through an empty first list and selects the tab when it arrives', () => {
    focusBrowserConversation('conv')
    receiveAllBrowserTabs([])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBeNull()
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('a')
  })

  it.each(['next-tab', 'previous-tab'] as const)('forgets a waiting conversation when the user cycles tabs with %s', (command) => {
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserConversation('conv')
    runBrowserShortcut(command)
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u2')
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u2')
  })

  it('forgets a tab awaited by id once the user chooses another tab', () => {
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null })])
    focusBrowserTab('later')
    selectBrowserTab(ALL_TABS, 'u1')
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('later', false, { conversationId: 'c' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u1')
  })

  it('forgets a waiting conversation when the user closes the shown tab with the keyboard', () => {
    const sent = connectBrowser()
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserConversation('conv')
    runBrowserShortcut('close-tab')
    expect(sent[0]).toMatchObject({ method: 'browser.closeTab', params: { tabId: 'u1' } })
    // The host answers the close, leaving u2 shown. The conversation's tab then appears behind it.
    receiveAllBrowserTabs([tab('u2', true, { conversationId: null })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u2')
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u2')
  })

  it('forgets a tab awaited by id when the user closes the shown tab with the keyboard', () => {
    const sent = connectBrowser()
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserTab('later')
    runBrowserShortcut('close-tab')
    expect(sent[0]).toMatchObject({ method: 'browser.closeTab', params: { tabId: 'u1' } })
    receiveAllBrowserTabs([tab('u2', true, { conversationId: null })])
    receiveAllBrowserTabs([tab('u2', true, { conversationId: null }), tab('later', false, { conversationId: null })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u2')
  })

  it('forgets a waiting conversation when the strip closes the shown tab', () => {
    const sent = connectBrowser()
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserConversation('conv')
    // The strip's ×, middle click and close menu all run closeBrowserTab.
    void closeBrowserTab('u1')
    expect(sent[0]).toMatchObject({ method: 'browser.closeTab', params: { tabId: 'u1' } })
    receiveAllBrowserTabs([tab('u2', true, { conversationId: null })])
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u2')
  })

  it('forgets a tab awaited by id when the strip closes the shown tab', () => {
    const sent = connectBrowser()
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserTab('later')
    void closeBrowserTab('u1')
    expect(sent[0]).toMatchObject({ method: 'browser.closeTab', params: { tabId: 'u1' } })
    receiveAllBrowserTabs([tab('u2', true, { conversationId: null })])
    receiveAllBrowserTabs([tab('u2', true, { conversationId: null }), tab('later', false, { conversationId: null })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u2')
  })

  it('forgets a waiting conversation when the user reopens a closed tab', () => {
    const sent = connectReopen(tab('r', true, { conversationId: null, userFocus: true }))
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserConversation('conv')
    runBrowserShortcut('reopen-tab')
    expect(sent[0]).toMatchObject({ method: 'browser.reopenTab' })
    // The reopened tab comes to the front marked for the user; the conversation's tab arrives later.
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null }), tab('r', true, { conversationId: null, userFocus: true })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('r')
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('r')
  })

  it('forgets a tab awaited by id when the user reopens a closed tab', () => {
    const sent = connectReopen(tab('r', true, { conversationId: null, userFocus: true }))
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserTab('later')
    runBrowserShortcut('reopen-tab')
    expect(sent[0]).toMatchObject({ method: 'browser.reopenTab' })
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null }), tab('r', true, { conversationId: null, userFocus: true })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('r')
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null }), tab('r', true, { conversationId: null, userFocus: true }), tab('later', false, { conversationId: null })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('r')
  })

  it('keeps waiting for a conversation\'s tab when there is no closed tab to reopen', async () => {
    const sent = connectReopen(null)
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserConversation('conv')
    runBrowserShortcut('reopen-tab')
    expect(sent[0]).toMatchObject({ method: 'browser.reopenTab' })
    await new Promise((resolve) => setTimeout(resolve, 0))
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('a')
  })

  it('keeps waiting for a tab by id when there is no closed tab to reopen', async () => {
    connectReopen(null)
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserTab('later')
    runBrowserShortcut('reopen-tab')
    await new Promise((resolve) => setTimeout(resolve, 0))
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null }), tab('later', false, { conversationId: null })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('later')
  })

  it('lets a link the user opens in front end a wait for a conversation\'s tab', () => {
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserConversation('conv')
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null }), tab('r', true, { conversationId: null, userFocus: true })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('r')
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('r')
  })

  it('prefers a tab the user opened in front over a conversation tab appearing in the same change', () => {
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null })])
    focusBrowserConversation('conv')
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('a', false, { conversationId: 'conv' }), tab('r', true, { conversationId: null, userFocus: true })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('r')
  })

  it('keeps waiting through a link opened in the background for the user', () => {
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserConversation('conv')
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null }), tab('bg', false, { conversationId: null })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u1')
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('a')
  })

  it('ends a wait for a conversation\'s tab when the user reloads the page they are on', () => {
    const sent = connectBrowser()
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserConversation('conv')
    runBrowserShortcut('reload')
    expect(sent[0]).toMatchObject({ method: 'browser.userNavigate', params: { tabId: 'u1', to: { history: 'reload' } } })
    expect(useBrowserReload.getState().reload).toMatchObject({ tabId: 'u1', count: 1 })
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u1')
  })

  it('ends a wait for a tab by id when the user reloads the page they are on', () => {
    connectBrowser()
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null })])
    focusBrowserTab('later')
    runBrowserShortcut('reload')
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null }), tab('u2', false, { conversationId: null }), tab('later', false, { conversationId: null })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u1')
  })

  it('keeps waiting when the reload shortcut has no page to reload', () => {
    const sent = connectBrowser()
    receiveAllBrowserTabs([tab('u1', true, { conversationId: null, newTab: true }), tab('u2', false, { conversationId: null, newTab: true })])
    focusBrowserConversation('conv')
    runBrowserShortcut('reload')
    expect(sent).toEqual([])
    expect(useBrowserReload.getState().reload).toBeNull()
    receiveBrowserTabs('conv', [tab('a', false, { conversationId: 'conv' })])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('a')
  })
})

describe('isStartPageTab', () => {
  it('is only the user\'s own blank new tab, never a conversation\'s scratch tab', () => {
    expect(isStartPageTab({ conversationId: null, newTab: true })).toBe(true)
    expect(isStartPageTab({ conversationId: null })).toBe(false)
    expect(isStartPageTab({ conversationId: 'c', newTab: true })).toBe(false)
  })
})

describe('the scope of every tab', () => {
  it('keeps the user\'s own tabs and each conversation\'s apart, and all of them together', () => {
    useBrowserTabs.setState({}, true)
    receiveAllBrowserTabs([{ ...tab('a'), conversationId: 'c1' }, { ...tab('u'), conversationId: null }])
    expect(useBrowserTabs.getState()['c1']?.tabs.map((each) => each.id)).toEqual(['a'])
    expect(useBrowserTabs.getState()[USER_TABS]?.tabs.map((each) => each.id)).toEqual(['u'])
    expect(useBrowserTabs.getState()[ALL_TABS]?.tabs.map((each) => each.id)).toEqual(['a', 'u'])
    receiveBrowserTabs('c1', [])
    expect(useBrowserTabs.getState()[ALL_TABS]?.tabs.map((each) => each.id)).toEqual(['u'])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u')
  })
})

describe('the order of every tab', () => {
  it('follows the host\'s order from a watch of all tabs, so a dragged strip stays put', () => {
    useBrowserTabs.setState({}, true)
    receiveAllBrowserTabs([{ ...tab('a'), conversationId: 'c1' }, { ...tab('u'), conversationId: null }])
    expect(useBrowserTabs.getState()[ALL_TABS]?.tabs.map((each) => each.id)).toEqual(['a', 'u'])
    // A conversation's change arrives with every tab in the host's new order.
    const a = { ...tab('a'), conversationId: 'c1' }
    const u = { ...tab('u'), conversationId: null }
    receiveBrowserTabs('c1', [a], [u, a])
    expect(useBrowserTabs.getState()[ALL_TABS]?.tabs.map((each) => each.id)).toEqual(['u', 'a'])
    expect(useBrowserTabs.getState()['c1']?.tabs.map((each) => each.id)).toEqual(['a'])
    expect(useBrowserTabs.getState()[USER_TABS]?.tabs.map((each) => each.id)).toEqual(['u'])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe('u')
  })
})

describe('a conversation watcher and the order of every tab', () => {
  const a = { ...tab('a'), conversationId: 'c1' }
  const u = { ...tab('u'), conversationId: null }
  const ids = () => useBrowserTabs.getState()[ALL_TABS]?.tabs.map((each) => each.id)

  it('keeps the host order when the change it hears carries every tab', () => {
    useBrowserTabs.setState({}, true)
    receiveAllBrowserTabs([a, u])
    expect(ids()).toEqual(['a', 'u'])
    // The host moved the user's tab in front of the conversation's. The global listener and the
    // watcher of c1 both hear the same change, with every tab in the host's order.
    const change = { conversationId: 'c1', tabs: [a], all: [u, a] }
    receiveBrowserTabs(change.conversationId, change.tabs, change.all)
    expect(ids()).toEqual(['u', 'a'])
    expect(receiveWatchedBrowserTabs('c1', change)).toBe(true)
    expect(ids()).toEqual(['u', 'a'])
    expect(useBrowserTabs.getState()['c1']?.tabs.map((each) => each.id)).toEqual(['a'])
    expect(useBrowserTabs.getState()[USER_TABS]?.tabs.map((each) => each.id)).toEqual(['u'])
  })

  it('ignores another conversation and keeps the old merge when no host order comes', () => {
    useBrowserTabs.setState({}, true)
    receiveAllBrowserTabs([a, u])
    expect(receiveWatchedBrowserTabs('c2', { conversationId: 'c1', tabs: [], all: [u] })).toBe(false)
    expect(ids()).toEqual(['a', 'u'])
    // Without every tab, the conversation's scope still updates as it did before.
    expect(receiveWatchedBrowserTabs('c1', { conversationId: 'c1', tabs: [] })).toBe(true)
    expect(useBrowserTabs.getState()['c1']?.tabs).toEqual([])
    expect(ids()).toEqual(['u'])
  })

  it('keeps the strip order for a first watch answer that carries no every-tab order', () => {
    const a2 = { ...tab('a2'), conversationId: 'c1' }
    expect(hostOrderForConversation(undefined, 'c1', [a])).toBeUndefined()
    expect(hostOrderForConversation([u, a], 'c1', [a])?.map((each) => each.id)).toEqual(['u', 'a'])
    expect(hostOrderForConversation([u, a], 'c1', [a, a2])?.map((each) => each.id)).toEqual(['u', 'a', 'a2'])
    expect(hostOrderForConversation([u, a], 'c1', [])?.map((each) => each.id)).toEqual(['u'])
  })
})

describe('firstBrowserCall', () => {
  it('names the first browser call still running, and nothing for finished history', () => {
    expect(firstBrowserCall([{ kind: 'tool', name: 'mcp__antumi__browser_navigate', status: 'done', stageId: 's', id: 't:1' }])).toBeNull()
    expect(firstBrowserCall([{ kind: 'tool', name: 'Bash', status: 'running', stageId: 's', id: 't:1' }, { kind: 'tool', name: 'antumi.browser_click', status: 'running', stageId: 's', id: 't:2' }])).toBe('s/t:2')
  })
})

describe('fileUrl', () => {
  it('names a local file the way the browser opens it, keeping a # or a space part of the name', () => {
    expect(fileUrl('/tmp/demo/index.html')).toBe('file:///tmp/demo/index.html')
    expect(fileUrl('/Users/me/My Site/#1.html')).toBe('file:///Users/me/My%20Site/%231.html')
    expect(fileUrl('C:\\Users\\me\\My Site\\index.html')).toBe('file:///C:/Users/me/My%20Site/index.html')
  })
})

describe('whether the browser panel knows its tabs', () => {
  const rpc = (features: string[] = ['browser']): RpcConnection => ({ ...createRpcClient(() => {}), features, close() {}, closed: new Promise(() => {}) })
  const status = (state: BrowserStatus['state'], message?: string): BrowserStatus => ({ state, running: state === 'ready', ...(message ? { message } : {}) })

  it('is pending until this connection’s watch answers, unless tabs are already known', () => {
    const connection = rpc()
    const unanswered = { rpc: null, answered: false }
    expect(browserTabsLoaded(unanswered, connection, [])).toBe(false)
    // A watch answered on an older connection does not count for the new one.
    expect(browserTabsLoaded({ rpc: rpc(), answered: true }, connection, [])).toBe(false)
    expect(browserTabsLoaded({ rpc: connection, answered: true }, connection, [])).toBe(true)
    // Tabs already known (a conversation's watch, or the last time the panel was open) count.
    expect(browserTabsLoaded(unanswered, connection, [tab('a')])).toBe(true)
    // No connection yet is still pending; a core without a browser is not.
    expect(browserTabsLoaded(unanswered, null, [])).toBe(false)
    expect(browserTabsLoaded(unanswered, rpc([]), [])).toBe(true)
  })

  it('shows loading for an unknown empty list, the browser status for an error, and only then the start page', () => {
    expect(browserPanelPhase({ selected: false, status: null, loaded: false })).toBe('loading')
    expect(browserPanelPhase({ selected: false, status: status('ready'), loaded: false })).toBe('loading')
    expect(browserPanelPhase({ selected: false, status: status('starting'), loaded: false })).toBe('status')
    expect(browserPanelPhase({ selected: false, status: status('error', 'host down'), loaded: false })).toBe('status')
    // Only a settled empty browser gets the start page.
    expect(browserPanelPhase({ selected: false, status: null, loaded: true })).toBe('start')
    expect(browserPanelPhase({ selected: false, status: status('ready'), loaded: true })).toBe('start')
    // A known tab wins over a pending watch or a stale error.
    expect(browserPanelPhase({ selected: true, status: null, loaded: false })).toBe('tab')
    expect(browserPanelPhase({ selected: true, status: status('error', 'down'), loaded: true })).toBe('tab')
  })
})

describe('watching every tab for the browser panel', () => {
  const connection = (sent: Array<{ id: number; method: string; params: unknown }>) => {
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: ['browser'], close() {}, closed: new Promise(() => {}) }
    return { rpc, client }
  }
  const loaded = (rpc: RpcConnection) => browserTabsLoaded(useBrowserWatch.getState(), rpc, useBrowserTabs.getState()[ALL_TABS]?.tabs ?? [])

  it('loads until the first watch answers, then treats an empty answer as a settled empty browser', async () => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const { rpc, client } = connection(sent)
    const stop = beginWatchAllBrowser(rpc)
    const watch = sent[0]
    if (!watch) throw new Error('no watch request')
    expect(watch.method).toBe('browser.watchAll')
    expect(loaded(rpc)).toBe(false)
    expect(browserPanelPhase({ selected: false, status: null, loaded: loaded(rpc) })).toBe('loading')
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: watch.id, result: [] }))
    await vi.waitFor(() => expect(loaded(rpc)).toBe(true))
    expect(useBrowserTabs.getState()[ALL_TABS]?.tabs).toEqual([])
    expect(browserPanelPhase({ selected: false, status: { state: 'ready', running: true }, loaded: loaded(rpc) })).toBe('start')
    stop()
    await vi.waitFor(() => expect(sent[1]?.method).toBe('browser.unwatchAll'))
  })

  it('shows an existing tab once it answers, and keeps it on screen through the next pending watch', async () => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const { rpc, client } = connection(sent)
    const stop = beginWatchAllBrowser(rpc)
    const watch = sent[0]
    if (!watch) throw new Error('no watch request')
    const pageId = '55555555-5555-4555-8555-555555555555'
    const page = tab(pageId, true, { conversationId: null, newTab: false })
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: watch.id, result: [page] }))
    await vi.waitFor(() => expect(loaded(rpc)).toBe(true))
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe(pageId)
    expect(browserPanelPhase({ selected: true, status: null, loaded: loaded(rpc) })).toBe('tab')
    // Opening the panel again starts a pending watch; the known tab is not replaced by the start page.
    stop()
    const again = beginWatchAllBrowser(rpc)
    expect(useBrowserWatch.getState()).toMatchObject({ rpc, answered: false })
    expect(loaded(rpc)).toBe(true)
    expect(browserPanelPhase({ selected: true, status: null, loaded: loaded(rpc) })).toBe('tab')
    again()
  })

  it('keeps loading when the watch fails, while the browser’s own error still shows', async () => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const { rpc, client } = connection(sent)
    const stop = beginWatchAllBrowser(rpc)
    const watch = sent[0]
    if (!watch) throw new Error('no watch request')
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: watch.id, error: { code: -32000, message: 'host down' } }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(useBrowserWatch.getState().answered).toBe(false)
    expect(loaded(rpc)).toBe(false)
    expect(browserPanelPhase({ selected: false, status: { state: 'ready', running: true }, loaded: loaded(rpc) })).toBe('loading')
    expect(browserPanelPhase({ selected: false, status: { state: 'error', running: false, message: 'host down' }, loaded: loaded(rpc) })).toBe('status')
    stop()
  })

  it('ignores a watch answer that arrives after the panel stopped watching', async () => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const { rpc, client } = connection(sent)
    const stop = beginWatchAllBrowser(rpc)
    const watch = sent[0]
    if (!watch) throw new Error('no watch request')
    stop()
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: watch.id, result: [tab('late')] }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(useBrowserTabs.getState()[ALL_TABS]).toBeUndefined()
    expect(useBrowserWatch.getState().answered).toBe(false)
  })
})
