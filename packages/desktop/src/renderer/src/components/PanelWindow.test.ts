// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { useCore } from '../core-store'
import { setLocale } from '../i18n'
import { PanelWindow } from './PanelWindow'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('window', { antumi: undefined, matchMedia, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Windows', platform: 'Win32' })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} })
})

// Read the live stores when rendering on the server, as the other component tests do.
vi.mock('zustand', async (original) => {
  const actual = await original<typeof import('zustand')>()
  return {
    ...actual,
    create: <T>() => (initializer: StateCreator<T>) => {
      const store = actual.create(initializer)
      return Object.assign((selector?: (state: T) => unknown) => selector ? selector(store.getState()) : store.getState(), store)
    }
  }
})

vi.mock('../panel-shortcuts', () => ({ usePanelWindowShortcuts: () => {} }))
vi.mock('../browser-occlusion', () => ({ useOccludesBrowser: () => {} }))
vi.mock('./ProjectTrustDialog', () => ({ ProjectTrustDialog: () => null }))
vi.mock('./ErrorToast', () => ({ ErrorToast: () => null }))
vi.mock('./SearchPalette', () => ({ SearchPalette: () => null }))

// The panels themselves read their labels through t(); this probe only shows whether the window
// re-renders them under the current locale.
vi.mock('./BrowserSidePanel', async () => {
  const { createElement } = await import('react')
  const { t } = await import('../i18n')
  return { BrowserSidePanel: () => createElement('span', null, t('BrowserSidePanel.browser')) }
})
vi.mock('./FilesPanel', async () => {
  const { createElement } = await import('react')
  const { t } = await import('../i18n')
  return { FilesPanel: () => createElement('span', null, t('FilesPanel.files')) }
})
vi.mock('./GitPanel', async () => {
  const { createElement } = await import('react')
  return { GitPanel: () => createElement('span', null, 'Git') }
})
vi.mock('./TerminalPanel', async () => {
  const { createElement } = await import('react')
  const { t } = await import('../i18n')
  return { TerminalPanel: () => createElement('span', null, t('SettingsPage.terminal')) }
})

const render = (kind: 'browser' | 'files' | 'git' | 'terminal') => renderToStaticMarkup(createElement(PanelWindow, { kind }))

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  setLocale('zh-CN')
})

describe('panel window language', () => {
  it('subscribes the whole panel subtree to the interface language', () => {
    const source = readFileSync(new URL('./PanelWindow.tsx', import.meta.url), 'utf8')
    expect(source).toContain("import { useLocale } from '../i18n'")
    expect(source).toMatch(/export function PanelWindow[\s\S]*?useLocale\(\(state\) => state\.locale\)/)
  })

  it('renders the open panel in the current interface language after the locale changes', () => {
    expect(render('files')).toContain('文件')
    expect(render('browser')).toContain('浏览器')
    expect(render('terminal')).toContain('终端')
    setLocale('en')
    expect(render('files')).toContain('Files')
    expect(render('browser')).toContain('Browser')
    expect(render('terminal')).toContain('Terminal')
    setLocale('zh-CN')
    expect(render('files')).toContain('文件')
  })
})
