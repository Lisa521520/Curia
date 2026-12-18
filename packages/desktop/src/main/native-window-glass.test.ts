import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyNativeWindowGlass, controlNativeWindow, glassHelperPath, windowHandleArgument } from './native-window-glass'

describe('native window glass', () => {
  it('encodes 64-bit window handles without precision loss', () => {
    const handle = Buffer.alloc(8)
    handle.writeBigUInt64LE(0x0000000012345678n)
    expect(windowHandleArgument(handle, 'x64')).toBe('305419896')
    handle.writeBigUInt64LE(0x000001ff12345678n)
    expect(windowHandleArgument(handle, 'x64')).toBe('2195033708152')
    expect(windowHandleArgument(handle, 'arm64')).toBe('2195033708152')
  })

  it('encodes 32-bit and zero handles', () => {
    const handle = Buffer.alloc(4)
    handle.writeUInt32LE(0x12345678)
    expect(windowHandleArgument(handle, 'ia32')).toBe('305419896')
    handle.writeUInt32LE(0)
    expect(windowHandleArgument(handle, 'ia32')).toBeNull()
    expect(windowHandleArgument(Buffer.alloc(0), 'x64')).toBeNull()
  })

  it('keeps the helper beside the installed resources', () => {
    expect(glassHelperPath('C:/Curia/resources')).toBe(join('C:/Curia/resources', 'curia-glass-window.exe'))
  })

  it('is a no-op on other platforms and for destroyed or missing handles', () => {
    const win = { getNativeWindowHandle: () => Buffer.alloc(8) }
    expect(applyNativeWindowGlass(win, { platform: 'linux' })).toBe(false)
    expect(applyNativeWindowGlass({ ...win, isDestroyed: () => true }, { platform: 'win32' })).toBe(false)
    const errors: unknown[] = []
    expect(applyNativeWindowGlass(win, { platform: 'win32', resourcesPath: '/definitely/missing', onError: (error) => errors.push(error) })).toBe(false)
    expect(errors).toHaveLength(1)
  })

  it('routes caption commands through the same helper and stays harmless off Windows or without it', async () => {
    const win = { getNativeWindowHandle: () => Buffer.alloc(8) }
    for (const command of ['maximize', 'restore', 'minimize'] as const) {
      await expect(controlNativeWindow(win, command, { platform: 'linux' })).resolves.toBe(false)
      await expect(controlNativeWindow(win, command, { platform: 'win32', resourcesPath: '/definitely/missing' })).resolves.toBe(false)
    }
    await expect(controlNativeWindow({ ...win, isDestroyed: () => true }, 'maximize', { platform: 'win32' })).resolves.toBe(false)
  })
})
