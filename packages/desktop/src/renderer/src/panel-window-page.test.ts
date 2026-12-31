import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PanelCommand } from '../../shared/panel-window'
import { useCore } from './core-store'
import { panelContext } from './panel-window-context'
import { dockGitWithNavigation, dockThisPanel, hideThisPanel, startPanelWindowPage } from './panel-window-page'

let receive: (command: unknown) => void
const dock = vi.fn()
const hide = vi.fn()
const typeInTerminal = vi.fn(async (_sessionId: string, _command: string, _run: boolean) => {})

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  vi.stubGlobal('location', { hash: '#panel-git' })
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('window', { antumi: {
    onPanelCommand: (listener: (command: unknown) => void) => { receive = listener; return () => {} },
    dockPanelWindow: dock,
    hidePanelWindow: hide
  } })
  dock.mockClear()
  hide.mockClear()
  typeInTerminal.mockClear()
  startPanelWindowPage(typeInTerminal)
})

afterEach(() => vi.unstubAllGlobals())

it('opens an exact Git checkout and retains it across main-window context updates', () => {
  const location = { project: '/project', workspace: '/project/feature' }
  receive({ type: 'show-git', location })
  receive({ type: 'context', ...panelContext(useCore.getState()), selectedConversationId: 'another' })
  expect(useCore.getState()).toMatchObject({ gitLocation: location, selectedConversationId: 'another' })
})

it('returns the selected checkout when docking or closing the Git window', () => {
  const gitLocation = { project: '/project', workspace: '/project/feature' }
  useCore.setState({ gitLocation })
  dockThisPanel()
  expect(dock).toHaveBeenCalledWith(expect.objectContaining({ docked: 'git', gitLocation, files: null }))
  hideThisPanel()
  expect(hide).toHaveBeenCalledWith(expect.objectContaining({ gitLocation, files: null }))
})

it('hands a Git action back together with its checkout', () => {
  const gitLocation = { project: '/project', workspace: '/project/feature' }
  useCore.setState({ gitLocation })
  dockGitWithNavigation({ type: 'terminal', id: 'terminal' })
  expect(dock).toHaveBeenCalledWith(expect.objectContaining({ docked: 'git', gitLocation, gitNavigation: { type: 'terminal', id: 'terminal' } }))
})

it('types a chat code block into the terminal this window shows', () => {
  const command = { type: 'type-in-terminal', sessionId: 'session', command: 'cd web\nnpm test', run: false }
  expect(PanelCommand.safeParse(command).success).toBe(true)
  receive(command)
  expect(typeInTerminal).toHaveBeenCalledExactlyOnceWith('session', 'cd web\nnpm test', false)
})

it('selects the terminal before typing a chat code block into it', () => {
  receive({ type: 'select-terminal', id: 'terminal-1' })
  receive({ type: 'type-in-terminal', sessionId: 'session-1', command: 'pnpm test', run: true })
  expect(useCore.getState().activeTerminalId).toBe('terminal-1')
  expect(typeInTerminal).toHaveBeenCalledExactlyOnceWith('session-1', 'pnpm test', true)
})
