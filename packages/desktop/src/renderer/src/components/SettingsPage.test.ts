import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type RpcConnection } from '@antumi/protocol'
import { setSettingsOpen, useCore } from '../core-store'
import { setLocale, t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { matchingSettingsSections, SettingsPage } from './SettingsPage'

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
    ['agents', 'SettingsPage.localAgents'],
    ['model-providers', 'SettingsPage.modelProviders'],
    ['accounts', 'AgentAccounts.title'],
    ['agent-proxy', 'AgentProxy.title'],
    ['permissions', 'SettingsPage.runAndPermissions'],
    ['backend-location', 'BackendLocation.title'],
    ['mobile', 'MobileSettings.title'],
    ['appearance', 'SettingsPage.appearance'],
    ['session-bell', 'SessionBell.title'],
    ['history', 'SetupGuide.title'],
    ['shortcuts', 'ShortcutsDialog.title']
  ] as const

  it('exposes the eleven Curia settings categories even on a core offering additional features', () => {
    const page = render()
    const navigation = page.match(/<nav class="settings-groups">[\s\S]*?<\/nav>/)?.[0] ?? ''
    expect(navigation.match(/class="settings-nav-item"/g)).toHaveLength(11)
    for (const [, label] of categories) expect(navigation).toContain(t(label))
    expect(page).toContain('type="search"')
    expect(navigation).toContain('引导')
    expect(navigation).toContain(t('SettingsPage.groupRemote'))
    expect(navigation).toMatch(/模型与智能体[\s\S]*?>智能体[\s\S]*?>服务商[\s\S]*?>账号[\s\S]*?网络[\s\S]*?>代理/)
    expect(navigation).not.toContain('外部智能体')

    expect(page).toContain('历史会话')
    expect(page).toContain('键盘快捷键')
    expect(navigation).not.toContain('settings-group-title')
  })

  it('matches group names, full row labels and keywords without opening their sections', () => {
    const ids = (query: string) => matchingSettingsSections(query).map((section) => section.id)
    expect(ids('远程接入')).toEqual(['backend-location', 'mobile'])
    expect(ids('模型与智能体')).toEqual(['agents', 'model-providers', 'accounts'])
    for (const term of ['阅读字号', '界面字号', '代码字号', '界面动效', '字体与阅读', '字号']) expect(ids(term)).toContain('appearance')
    expect(ids('同时运行的 Agent 总数')).toEqual(['permissions'])
    expect(ids(t('SettingsPage.letAgentsReadYourAntumiRecords'))).toContain('permissions')
    expect(ids(t('KeyboardShortcuts.searchEverything'))).toContain('shortcuts')
    expect(ids('   ')).toHaveLength(categories.length)
    expect(ids('no such setting')).toEqual([])
    setLocale('en')
    expect(ids('  rEaDiNg FoNt SiZe ')).toEqual(['appearance'])
    expect(ids('remote access')).toEqual(['backend-location', 'mobile'])
    expect(ids('maximum concurrent agents')).toEqual(['permissions'])
  })

  it('opens appearance by default', () => {
    expect(render()).toContain('data-section="appearance"')
  })

  it('remembers the last page and lets a context-specific link override it', () => {
    setSettingsOpen(true, 'agent-proxy')
    setSettingsOpen(false)
    setSettingsOpen(true)
    expect(render()).toContain('data-section="agent-proxy"')
    setSettingsOpen(true, 'accounts')
    expect(render()).toContain('data-section="accounts"')
  })

  it('reports a disconnected core in run and permissions', () => {
    useCore.setState({ settingsSection: 'permissions', connection: 'waiting-for-core', rpc: null, chatSettings: null })
    const page = render()
    expect(page).toContain(t('AgentProxy.disconnected'))
    expect(page).not.toContain(t('SettingsPage.maximumConcurrentAgents'))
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
    expect(page).toContain('aria-label="界面动效：跟随系统"')
    expect(page).toContain('<output aria-live="polite">16 px</output>')
  })

  it('offers all visual settings and the active mode’s actual colors', () => {
    useCore.setState({ settingsSection: 'appearance' })
    usePreferences.setState({ theme: 'dark', appearanceColors: { light: { accent: '#123456' }, dark: { accent: '#fedcba' } }, uiFont: 'sans' })
    const page = render()
    expect(page).toContain('视觉风格')
    expect(page).toContain('强调色')
    expect(page).toContain('背景')
    expect(page).toContain('前景')
    expect(page).toContain('字体')
    expect(page).toContain('导入 JSON 主题')
    expect(page).toContain('复制主题配置')
    expect(page).toContain('导出主题')
    expect(page).toContain('重置为默认设置')
    expect(page).toContain('字体与阅读')
    expect(page).toContain('界面偏好')
    expect(page).not.toContain('lite-appearance-advanced')
    expect(page).toContain('value="#fedcba"')
    expect(page).not.toContain('value="#123456"')
    expect(page).toContain('aria-label="字体：系统"')
    expect(page).toContain('aria-label="强调色：还原预设颜色"')
    expect(page).toContain('灰绿色')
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
