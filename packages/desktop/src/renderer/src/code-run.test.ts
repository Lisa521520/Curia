// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Terminal } from '@antumi/protocol'
import { openTerminal, useCore } from './core-store'
import { runInTerminal } from './code-run'
import { typeWhenReady } from './terminal-typing'

vi.mock('./terminal-typing', () => ({ typeWhenReady: vi.fn() }))
vi.mock('./core-store', async (original) => {
  const actual = await original<typeof import('./core-store')>()
  return { ...actual, openTerminal: vi.fn() }
})

const terminal = Terminal.parse({ id: '22222222-2222-4222-8222-222222222222', sessionId: 'session-1', cwd: '/project', title: '/project', createdAt: 1 })
let sendPanelCommand: ReturnType<typeof vi.fn>
let focusPanelWindow: ReturnType<typeof vi.fn>

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  vi.clearAllMocks()
  vi.mocked(openTerminal).mockResolvedValue(terminal)
  vi.mocked(typeWhenReady).mockResolvedValue(undefined)
  sendPanelCommand = vi.fn()
  focusPanelWindow = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('window', { antumi: { sendPanelCommand, focusPanelWindow } })
})

afterEach(() => { vi.unstubAllGlobals() })

it('sends a chat code block to the window holding the terminal when the terminal panel is out', async () => {
  useCore.setState({ panelWindows: ['terminal'] })
  await runInTerminal({ key: 'panel-run', cwd: '/project' }, 'pnpm test')
  expect(focusPanelWindow).toHaveBeenCalledWith('terminal')
  expect(sendPanelCommand.mock.calls).toEqual([
    ['terminal', { type: 'select-terminal', id: terminal.id }],
    ['terminal', { type: 'type-in-terminal', sessionId: terminal.sessionId, command: 'pnpm test', run: true }]
  ])
  expect(typeWhenReady).not.toHaveBeenCalled()
})

it('types into this window’s terminal while the terminal panel is docked', async () => {
  await runInTerminal({ key: 'docked-run', cwd: '/project' }, 'pnpm test')
  expect(typeWhenReady).toHaveBeenCalledExactlyOnceWith(terminal.sessionId, 'pnpm test', true)
  expect(sendPanelCommand).not.toHaveBeenCalled()
  expect(useCore.getState()).toMatchObject({ activeTerminalId: terminal.id, terminalPanelOpen: true })
})

it('keeps typing in this window when another panel is the one in its own window', async () => {
  useCore.setState({ panelWindows: ['browser'] })
  await runInTerminal({ key: 'browser-out', cwd: '/project' }, 'pnpm test')
  expect(typeWhenReady).toHaveBeenCalledExactlyOnceWith(terminal.sessionId, 'pnpm test', true)
  expect(sendPanelCommand).not.toHaveBeenCalled()
})

it('keeps a paste-only block a paste in the terminal panel window', async () => {
  useCore.setState({ panelWindows: ['terminal'] })
  await runInTerminal({ key: 'panel-paste', cwd: '/project' }, 'pnpm test', false)
  expect(sendPanelCommand).toHaveBeenLastCalledWith('terminal', { type: 'type-in-terminal', sessionId: terminal.sessionId, command: 'pnpm test', run: false })
  expect(typeWhenReady).not.toHaveBeenCalled()
})

it('never runs a multi-line block, even when run was asked for', async () => {
  useCore.setState({ panelWindows: ['terminal'] })
  await runInTerminal({ key: 'panel-multi', cwd: '/project' }, 'cd web\nnpm test', true)
  expect(sendPanelCommand).toHaveBeenLastCalledWith('terminal', { type: 'type-in-terminal', sessionId: terminal.sessionId, command: 'cd web\nnpm test', run: false })
  expect(typeWhenReady).not.toHaveBeenCalled()
})

it('does nothing when the terminal could not be opened', async () => {
  vi.mocked(openTerminal).mockResolvedValue(null)
  useCore.setState({ panelWindows: ['terminal'] })
  await runInTerminal({ key: 'panel-none', cwd: '/project' }, 'pnpm test')
  expect(sendPanelCommand).not.toHaveBeenCalled()
  expect(typeWhenReady).not.toHaveBeenCalled()
})
