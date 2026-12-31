// Modified for Curia; see MODIFICATIONS.md.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  settings: {
    openAtLogin: false,
    wasOpenedAtLogin: false,
    executableWillLaunchAtLogin: false,
    status: 'not-registered' as const,
    launchItems: []
  },
  getLoginItemSettings: vi.fn(),
  setLoginItemSettings: vi.fn()
}))

vi.mock('electron', () => ({
  app: {
    getLoginItemSettings: state.getLoginItemSettings,
    setLoginItemSettings: state.setLoginItemSettings
  }
}))

import { autostartState, setAutostart, wasOpenedAtLogin } from './autostart'

beforeEach(() => {
  state.settings.openAtLogin = false
  state.settings.wasOpenedAtLogin = false
  state.settings.executableWillLaunchAtLogin = false
  state.getLoginItemSettings.mockReset()
  state.setLoginItemSettings.mockReset()
  state.getLoginItemSettings.mockReturnValue(state.settings)
  state.setLoginItemSettings.mockImplementation((settings: { openAtLogin?: boolean }) => {
    state.settings.openAtLogin = Boolean(settings.openAtLogin)
  })
})

describe('macOS login launch', () => {
  it('asks the login item service only on macOS', () => {
    state.settings.wasOpenedAtLogin = true
    expect(wasOpenedAtLogin('darwin')).toBe(true)
    expect(state.getLoginItemSettings).toHaveBeenCalledOnce()
    state.getLoginItemSettings.mockClear()
    expect(wasOpenedAtLogin('win32')).toBe(false)
    expect(state.getLoginItemSettings).not.toHaveBeenCalled()
  })
  it('treats a normal launch and a failed lookup as not a login launch', () => {
    state.settings.wasOpenedAtLogin = false
    expect(wasOpenedAtLogin('darwin')).toBe(false)
    state.getLoginItemSettings.mockImplementation(() => { throw new Error('login items unavailable') })
    expect(wasOpenedAtLogin('darwin')).toBe(false)
  })
})

describe('login item settings', () => {
  it('registers macOS login items without Windows-only path and args', () => {
    expect(setAutostart(true, 'darwin')).toEqual({ supported: true, enabled: true })
    expect(state.setLoginItemSettings).toHaveBeenCalledWith({ openAtLogin: true })
    expect(state.getLoginItemSettings).toHaveBeenCalledWith({})
  })
  it('keeps the --autostart argument on Windows login items', () => {
    expect(setAutostart(true, 'win32')).toEqual({ supported: true, enabled: true })
    expect(state.setLoginItemSettings).toHaveBeenCalledWith({ path: process.execPath, args: ['--autostart'], openAtLogin: true })
    expect(state.getLoginItemSettings).toHaveBeenCalledWith({ path: process.execPath, args: ['--autostart'] })
  })
  it('reads the enabled state back, including the Windows startup approval', () => {
    state.settings.executableWillLaunchAtLogin = true
    expect(autostartState('win32')).toEqual({ supported: true, enabled: true })
    state.settings.executableWillLaunchAtLogin = false
    state.settings.openAtLogin = true
    expect(autostartState('darwin')).toEqual({ supported: true, enabled: true })
  })
  it('reports unsupported platforms without touching login items', () => {
    expect(autostartState('linux')).toEqual({ supported: false, enabled: false })
    expect(setAutostart(true, 'linux')).toEqual({ supported: false, enabled: false })
    expect(state.getLoginItemSettings).not.toHaveBeenCalled()
    expect(state.setLoginItemSettings).not.toHaveBeenCalled()
  })
})
