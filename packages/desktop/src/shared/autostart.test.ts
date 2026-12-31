import { describe, expect, it } from 'vitest'
import { AUTOSTART_ARG, AutostartState, isAutostartLaunch, isLoginLaunch, shouldStartHidden, supportsAutostart } from './autostart'

describe('autostart', () => {
  it('recognises a login launch by its argument', () => {
    expect(AUTOSTART_ARG).toBe('--autostart')
    expect(isAutostartLaunch(['Curia.exe', '--autostart'])).toBe(true)
    expect(isAutostartLaunch(['Curia.exe', '--remote-debugging-port=9333'])).toBe(false)
    expect(isAutostartLaunch([])).toBe(false)
  })
  it('supports Windows and macOS login items only', () => {
    expect(supportsAutostart('win32')).toBe(true)
    expect(supportsAutostart('darwin')).toBe(true)
    expect(supportsAutostart('linux')).toBe(false)
  })
  it('reads a macOS login launch from wasOpenedAtLogin, since it carries no argument', () => {
    expect(isLoginLaunch('darwin', ['/Applications/Curia.app/Contents/MacOS/Curia'], true)).toBe(true)
    expect(isLoginLaunch('darwin', ['/Applications/Curia.app/Contents/MacOS/Curia'], false)).toBe(false)
    expect(isLoginLaunch('darwin', ['Curia', AUTOSTART_ARG], false)).toBe(true)
    expect(isLoginLaunch('win32', ['Curia.exe', AUTOSTART_ARG], false)).toBe(true)
    expect(isLoginLaunch('win32', ['Curia.exe'], true)).toBe(false)
    expect(isLoginLaunch('linux', ['curia'], true)).toBe(false)
  })
  it('parses the state the main process returns', () => {
    expect(AutostartState.parse({ supported: true, enabled: true })).toEqual({ supported: true, enabled: true })
    expect(AutostartState.safeParse({ enabled: true }).success).toBe(false)
  })
})

describe('starting hidden', () => {
  it.each([
    ['darwin', true, false, false, true],
    ['darwin', true, true, false, true],
    ['darwin', true, false, true, false],
    ['darwin', false, false, false, false],
    ['win32', true, true, false, true],
    ['win32', true, false, false, false],
    ['win32', false, true, false, false],
    ['win32', true, true, true, false],
    ['linux', true, true, false, true],
    ['linux', true, false, false, false],
    ['linux', false, true, false, false],
    ['freebsd', true, true, false, false],
    ['freebsd', true, false, false, false]
  ] as const)('platform=%s login=%s tray=%s reveal=%s hides=%s', (platform, loginLaunch, trayActive, revealWhenReady, hidden) => {
    expect(shouldStartHidden(platform, loginLaunch, trayActive, revealWhenReady)).toBe(hidden)
  })
})
