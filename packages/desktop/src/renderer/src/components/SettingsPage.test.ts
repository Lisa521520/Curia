import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { setLocale, t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { SettingsPage } from './SettingsPage'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('window', { antumi: undefined, matchMedia, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Windows', platform: 'Win32' })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} })
})

vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector?: (state: T) => unknown) => selector ? selector(store.getState()) : store.getState(), store)
  } }
})

const send = vi.fn()
const rpc: RpcConnection = {
  ...createRpcClient(send),
  features: ['agent-accounts', 'model-providers', 'agent-proxy', 'skills-library', 'mcp-servers', 'plugins', 'mobile', 'usage-analytics'],
  close() {},
  closed: Promise.resolve()
}
const render = () => renderToStaticMarkup(createElement(SettingsPage))

beforeEach(() => {
  useCore.setState({
    ...useCore.getInitialState(), connection: 'connected', rpc,
    chatSettings: { promptSuggestions: true, maxConcurrentAgents: 20, userBrowser: true, readHistory: true },
    sources: [{ provider: 'tracker', name: 'External tracker', settings: [], instances: [] }]
  }, true)
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  setLocale('zh-CN')
})

describe('Lite settings', () => {
  const categories = [
    ['model-providers', 'SettingsPage.modelProviders'],
    ['agents', 'SettingsPage.localAgents'],
    ['accounts', 'AgentAccounts.title'],
    ['agent-proxy', 'AgentProxy.title'],
    ['permissions', 'SettingsPage.runAndPermissions'],
    ['appearance', 'SettingsPage.appearance'],
    ['session-bell', 'SessionBell.title']
  ] as const

  it('exposes only the seven Lite settings categories even on a core offering additional features', () => {
    const page = render()
    const navigation = page.match(/<nav class="settings-groups">[\s\S]*?<\/nav>/)?.[0] ?? ''
    expect(navigation.match(/class="settings-nav-item"/g)).toHaveLength(7)
    for (const [, label] of categories) expect(navigation).toContain(t(label))
    expect(page).not.toContain('type="search"')
    expect(navigation).not.toContain('settings-group-title')
  })

  it('opens model providers by default', () => {
    expect(render()).toContain('data-section="model-providers"')
  })

  it.each(categories)('opens the %s section directly', (id, label) => {
    useCore.setState({ settingsSection: id })
    const page = render()
    expect(page).toContain(`data-section="${id}"`)
    expect(page).toContain(`<h2 id="settings-${id}">${t(label)}</h2>`)
  })

  it('shows the restored input prediction control only on a supporting core', () => {
    useCore.setState({ settingsSection: 'permissions' })
    expect(render()).not.toContain(t('ComposerPredictions.setting'))
    useCore.setState({ rpc: { ...rpc, features: [...rpc.features, 'composer-predictions'] } })
    expect(render()).toContain(t('ComposerPredictions.setting'))
  })

  it('keeps concurrency and access settings together', () => {
    useCore.setState({ settingsSection: 'permissions' })
    const page = render()
    expect(page).toContain(t('SettingsPage.maximumConcurrentAgents'))
    expect(page).toContain(t('SettingsPage.letClaudeCodeUseYourChrome'))
    expect(page).toContain(t('SettingsPage.letAgentsReadYourAntumiRecords'))
    expect(page).not.toContain(t('SettingsPage.keepComputerAwake'))
  })

  it('does not offer Claude-only controls when that runner is missing or disabled', () => {
    useCore.setState({ settingsSection: 'permissions', environment: { checks: [{ tool: 'claude', status: 'missing', version: null, path: null, signedIn: null }], searchPath: [], checkedAt: 0 } })
    expect(render()).not.toContain(t('SettingsPage.letClaudeCodeUseYourChrome'))
    expect(render()).toContain(t('SettingsPage.letAgentsReadYourAntumiRecords'))
    useCore.setState({ environment: { checks: [{ tool: 'claude', status: 'ok', version: null, path: 'claude', signedIn: null }], searchPath: [], checkedAt: 0 } })
    expect(render()).toContain(t('SettingsPage.letClaudeCodeUseYourChrome'))
    usePreferences.setState({ disabledAgents: ['claude'] })
    expect(render()).not.toContain(t('SettingsPage.letClaudeCodeUseYourChrome'))
  })

  it.each([
    ['light', 'SettingsPage.light'],
    ['dark', 'SettingsPage.dark'],
    ['system', 'SettingsPage.system']
  ] as const)('shows the persisted %s appearance and reading font size', (theme, label) => {
    useCore.setState({ settingsSection: 'appearance' })
    usePreferences.setState({ theme, chatFontSize: 16 })
    const page = render()
    expect(page).toContain(t('SettingsPage.theme'))
    expect(page).toContain('role="radio" aria-label="' + t(label) + '" aria-checked="true"')
    expect(page.match(/class="lite-mode-button"/g)).toHaveLength(3)
    for (const label of ['SettingsPage.light', 'SettingsPage.dark', 'SettingsPage.system'] as const) {
      expect(page).toContain(t(label))
    }
    expect(page).toContain('阅读字号')
    expect(page).toContain('界面动效')
    expect(page).toContain('role="radio" aria-checked="true">跟随系统</button>')
    expect(page).toContain('role="radio" aria-checked="false">开启</button>')
    expect(page).toContain('role="radio" aria-checked="false">关闭</button>')
    expect(page).toContain('<output aria-live="polite">16 px</output>')
  })

  it('offers all visual settings and the active mode’s actual colors', () => {
    useCore.setState({ settingsSection: 'appearance' })
    usePreferences.setState({ theme: 'dark', appearanceColors: { light: { accent: '#123456' }, dark: { accent: '#fedcba' } }, uiFont: 'sans' })
    const page = render()
    expect(page).toContain('选择应用中显示的颜色和字体')
    expect(page).toContain('视觉风格')
    expect(page).toContain('强调色')
    expect(page).toContain('背景')
    expect(page).toContain('前景')
    expect(page).toContain('字体')
    expect(page).toContain('导入 JSON 主题')
    expect(page).toContain('复制主题配置')
    expect(page).toContain('导出主题')
    expect(page).toContain('重置为默认设置')
    expect(page).toContain('aria-expanded="false"')
    expect(page).toContain('value="#fedcba"')
    expect(page).not.toContain('value="#123456"')
    expect(page).toContain('role="radio" aria-checked="true">系统</button>')
    expect(page).toContain('工作台')
  })

  it('uses English labels in English mode', () => {
    setLocale('en')
    useCore.setState({ settingsSection: 'appearance' })
    const page = render()
    expect(page).toContain('Visual style')
    expect(page).toContain('Import JSON theme')
    expect(page).toContain('Reset to defaults')
  })

  it('redirects old Git diagnostics links to local agents', () => {
    useCore.setState({ settingsSection: 'about' })
    const page = render()
    expect(page).toContain('data-section="agents"')
  })
})
