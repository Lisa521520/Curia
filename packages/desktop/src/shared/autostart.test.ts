import { describe, expect, it } from 'vitest'
import { AUTOSTART_ARG, AutostartState, isAutostartLaunch, supportsAutostart } from './autostart'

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
  it('parses the state the main process returns', () => {
    expect(AutostartState.parse({ supported: true, enabled: true })).toEqual({ supported: true, enabled: true })
    expect(AutostartState.safeParse({ enabled: true }).success).toBe(false)
  })
})
