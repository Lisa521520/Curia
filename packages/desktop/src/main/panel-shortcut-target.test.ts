import { describe, expect, it } from 'vitest'
import { panelShortcutRevealsMain, panelShortcutTarget, runPanelShortcut, type ForwardedPanelShortcut, type PanelShortcutHost } from './panel-shortcut-target'

const mainActions = ['search', 'open-settings', 'new-chat', 'new-task', 'new-group-chat', 'open-folder', 'toggle-split', 'focus-left', 'focus-right'] as const
const windowKinds = ['browser', 'files', 'terminal', 'git'] as const

describe('which panel shortcuts bring the main window forward', () => {
  it.each(mainActions.flatMap((action) => windowKinds.map((windowKind) => [action, windowKind] as const)))(
    'takes %s from the %s window to main', (action, windowKind) => {
      expect(panelShortcutRevealsMain(action, windowKind, [windowKind])).toBe(true)
    }
  )

  it.each(['browser-new-tab', 'browser-close-tab', 'browser-reopen-tab', 'browser-next-tab', 'browser-previous-tab', 'browser-reload'] as const)(
    'keeps %s in the detached browser window', (action) => {
      expect(panelShortcutRevealsMain(action, 'browser', ['browser'])).toBe(false)
    }
  )

  it('routes browser tab keys to a detached browser window from any panel window', () => {
    expect(panelShortcutTarget('browser-new-tab', 'files', ['browser'], false)).toEqual({ type: 'browser-key', command: 'new-tab' })
    expect(panelShortcutTarget('browser-close-tab', 'terminal', ['browser'], false)).toEqual({ type: 'browser-key', command: 'close-tab' })
    expect(panelShortcutTarget('browser-reopen-tab', 'git', ['browser'], false)).toEqual({ type: 'browser-key', command: 'reopen-tab' })
    expect(panelShortcutTarget('browser-next-tab', 'files', ['browser'], false)).toEqual({ type: 'browser-key', command: 'next-tab' })
    expect(panelShortcutTarget('browser-previous-tab', 'files', ['browser'], false)).toEqual({ type: 'browser-key', command: 'previous-tab' })
    expect(panelShortcutTarget('browser-reload', 'files', ['browser'], false)).toEqual({ type: 'browser-key', command: 'reload' })
  })

  it('keeps a docked browser panel key in the main window', () => {
    expect(panelShortcutRevealsMain('browser-new-tab', 'files', [])).toBe(true)
    expect(panelShortcutRevealsMain('browser-reload', 'terminal', ['files'])).toBe(true)
  })

  it('does not take Ctrl/⌘+L away from the browser window, with or without its address bar focused', () => {
    expect(panelShortcutTarget('toggle-browser', 'browser', ['browser'], false)).toEqual({ type: 'browser-toggle', close: false })
    expect(panelShortcutTarget('toggle-browser', 'browser', ['browser'], true)).toEqual({ type: 'browser-toggle', close: true })
    // A browser window that is closing, or whose kind is not in the list yet, is still the target.
    expect(panelShortcutTarget('toggle-browser', 'browser', [], false)).toEqual({ type: 'browser-toggle', close: false })
  })

  it('brings a detached browser window forward without taking the main window with it', () => {
    expect(panelShortcutRevealsMain('toggle-browser', 'terminal', ['browser'], false)).toBe(false)
    expect(panelShortcutTarget('toggle-browser', 'terminal', ['browser'], false)).toEqual({ type: 'browser-toggle', close: false })
    expect(panelShortcutRevealsMain('toggle-browser', 'terminal', [])).toBe(true)
  })

  it.each([
    ['files', 'toggle-files'],
    ['terminal', 'toggle-terminal'],
    ['git', 'toggle-git']
  ] as const)('closes the detached %s window from its own toggle, whatever window pressed it', (panel, action) => {
    expect(panelShortcutTarget(action, panel, [panel], false)).toEqual({ type: 'close-panel', panel })
    expect(panelShortcutRevealsMain(action, panel, [], false)).toBe(false)
    expect(panelShortcutTarget(action, 'browser', [panel], false)).toEqual({ type: 'close-panel', panel })
    expect(panelShortcutRevealsMain(action, 'browser', [panel], false)).toBe(false)
  })

  it.each([
    ['files', 'toggle-files'],
    ['terminal', 'toggle-terminal'],
    ['git', 'toggle-git']
  ] as const)('toggles a docked %s panel in the main window', (panel, action) => {
    const otherWindow = panel === 'files' ? 'terminal' : 'files'
    expect(panelShortcutTarget(action, otherWindow, ['browser'], false)).toEqual({ type: 'main' })
    expect(panelShortcutRevealsMain(action, otherWindow, ['browser'], false)).toBe(true)
    expect(panelShortcutTarget(action, otherWindow, ['browser'], false)).not.toEqual({ type: 'close-panel', panel })
  })
})

function recordingHost(): { host: PanelShortcutHost; calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    host: {
      revealMain: () => { calls.push('revealMain') },
      sendToMain: (shortcut) => { calls.push(`sendToMain:${shortcut.action}`) },
      sendToPanel: (kind, command) => { calls.push(`sendToPanel:${kind}:${JSON.stringify(command)}`) },
      focusPanel: (kind) => { calls.push(`focusPanel:${kind}`) },
      closePanel: (kind) => { calls.push(`closePanel:${kind}`) }
    }
  }
}

const shortcut = (action: ForwardedPanelShortcut['action'], addressFocused = false): ForwardedPanelShortcut => ({ action, addressFocused })

describe('running a forwarded panel shortcut', () => {
  it('shows the main window before sending it an action that changes the main window', () => {
    const { host, calls } = recordingHost()
    runPanelShortcut(shortcut('open-settings'), 'files', ['files'], host)
    runPanelShortcut(shortcut('new-group-chat'), 'files', ['files'], host)

    expect(calls).toEqual(['revealMain', 'sendToMain:open-settings', 'revealMain', 'sendToMain:new-group-chat'])
  })

  it('closes the files window from its own toggle without revealing main', () => {
    const { host, calls } = recordingHost()
    runPanelShortcut(shortcut('toggle-files'), 'files', ['files'], host)
    runPanelShortcut(shortcut('toggle-files'), 'terminal', ['files'], host)

    expect(calls).toEqual(['closePanel:files', 'closePanel:files'])
  })

  it('sends browser tab keys straight to the detached browser window', () => {
    const { host, calls } = recordingHost()
    runPanelShortcut(shortcut('browser-new-tab'), 'browser', ['browser'], host)

    expect(calls).toEqual(['sendToPanel:browser:{"type":"browser-key","command":"new-tab"}'])
  })

  it('closes the browser window from its focused address bar and otherwise focuses the address bar there', () => {
    const closing = recordingHost()
    runPanelShortcut(shortcut('toggle-browser', true), 'browser', ['browser'], closing.host)
    expect(closing.calls).toEqual(['closePanel:browser'])

    const focusing = recordingHost()
    runPanelShortcut(shortcut('toggle-browser', false), 'browser', ['browser'], focusing.host)
    expect(focusing.calls).toEqual(['focusPanel:browser', 'sendToPanel:browser:{"type":"focus-address"}'])
  })

  it('leaves a docked panel toggle with the main window', () => {
    const { host, calls } = recordingHost()
    runPanelShortcut(shortcut('toggle-files'), 'terminal', ['browser'], host)

    expect(calls).toEqual(['revealMain', 'sendToMain:toggle-files'])
  })
})
