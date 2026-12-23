import { describe, expect, it } from 'vitest'
import type { BrowserTab } from '@antumi/protocol'
import { ALL_TABS, fileUrl, firstBrowserCall, isStartPageTab, receiveAllBrowserTabs, receiveBrowserTabs, runBrowserShortcut, selectAfter, selectBrowserTab, useBrowserTabs, USER_TABS } from './browser-state'

const tab = (id: string, active = false, patch: Partial<BrowserTab> = {}): BrowserTab => ({ id, conversationId: 'c', url: 'http://localhost/', title: '', loading: false, active, userDriving: false, agentActing: false, viewport: null, createdAt: 1, ...patch })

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
