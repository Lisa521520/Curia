import { describe, expect, it } from 'vitest'
import { appWindowWebPreferences } from './app-window-options'

describe('app window options', () => {
  it('keeps animations and timers running while another app has focus', () => {
    expect(appWindowWebPreferences('/preload/index.js')).toEqual({
      preload: '/preload/index.js',
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    })
  })
})
