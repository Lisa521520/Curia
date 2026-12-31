import type { HistoryAccessRequest } from '@antumi/protocol'
import { HistoryRequestDetails, LegacyHistoryNotice } from './HistoryConsent'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type RpcConnection } from '@antumi/protocol'
import type { BackendLocationState } from '../../../shared/backend-location'
import { setSettingsOpen, useCore } from '../core-store'
import { useBackendLocation } from '../backend-location-state'
import { setLocale, t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { AlwaysAllowedSitesView, generalTabForSearch, matchingSettingsSections, permissionsSectionActive, readAllowedSites, settingsDraftSections, settingsSearchTarget, SettingsPage, visibleSettingsSections, type AlwaysAllowedSitesState } from './SettingsPage'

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
  useBackendLocation.setState({ state: null, reading: false, dismissed: false })
  setLocale('zh-CN')
})

afterEach(() => {
  useBackendLocation.setState({ state: null, reading: false, dismissed: false })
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
    ['general', 'SettingsPage.general'],
    ['history', 'SetupGuide.title'],
    ['shortcuts', 'ShortcutsDialog.title']
  ] as const

  it('exposes the ten Curia settings categories even on a core offering additional features', () => {
    const page = render()
    const navigation = page.match(/<nav class="settings-groups">[\s\S]*?<\/nav>/)?.[0] ?? ''
    expect(navigation.match(/class="settings-nav-item"/g)).toHaveLength(10)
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

  it('keeps every visited section mounted for unsaved account, phone and provider drafts', () => {
    for (const [id] of categories) expect(settingsDraftSections.has(id)).toBe(true)
  })

  it('matches group names, full row labels and keywords without opening their sections', () => {
    const ids = (query: string) => matchingSettingsSections(query).map((section) => section.id)
    expect(ids('远程接入')).toEqual(['backend-location', 'mobile'])
    expect(ids('模型与智能体')).toEqual(['agents', 'model-providers', 'accounts'])
    for (const term of ['阅读字号', '界面字号', '代码字号', '界面动效', '字体与阅读', '字号']) expect(ids(term)).toContain('general')
    expect(ids('同时运行的 Agent 总数')).toEqual(['permissions'])
    expect(ids(t('SettingsPage.letAgentsReadYourAntumiRecords'))).toContain('permissions')
    expect(ids(t('KeyboardShortcuts.searchEverything'))).toContain('shortcuts')
    expect(ids('   ')).toHaveLength(categories.length)
    expect(ids('no such setting')).toEqual([])
    setLocale('en')
    expect(ids('  rEaDiNg FoNt SiZe ')).toEqual(['general'])
    expect(ids('remote access')).toEqual(['backend-location', 'mobile'])
    expect(ids('maximum concurrent agents')).toEqual(['permissions'])
  })

  it('indexes visible option labels and lands search on the tab that owns them', () => {
    for (const term of ['深色', '浅色', '跟随系统', '灰绿色', '暖橙色']) {
      expect(matchingSettingsSections(term).map((section) => section.id)).toContain('general')
      expect(generalTabForSearch(term)).toBe('appearance')
    }
    for (const term of ['仅后台', '始终']) {
      expect(matchingSettingsSections(term).map((section) => section.id)).toContain('general')
      expect(generalTabForSearch(term)).toBe('session-bell')
    }
    for (const term of ['托盘', '关闭窗口', '每次询问', '直接退出']) {
      expect(matchingSettingsSections(term).map((section) => section.id)).toContain('general')
      expect(generalTabForSearch(term)).toBe('autostart')
    }
    expect(generalTabForSearch('后台')).toBe('autostart')
    setLocale('en')
    for (const term of ['Dark', 'Light', 'Gray green']) {
      expect(matchingSettingsSections(term).map((section) => section.id)).toContain('general')
      expect(generalTabForSearch(term)).toBe('appearance')
    }
    for (const term of ['In background', 'Always']) {
      expect(matchingSettingsSections(term).map((section) => section.id)).toContain('general')
      expect(generalTabForSearch(term)).toBe('session-bell')
    }
    for (const term of ['tray', 'close window', 'quit']) {
      expect(matchingSettingsSections(term).map((section) => section.id)).toContain('general')
      expect(generalTabForSearch(term)).toBe('autostart')
    }
  })

  it('opens 常规 (appearance tab) by default', () => {
    expect(render()).toContain('data-section="general"')
  })

  it('lands a general search result on the tab its term belongs to', () => {
    for (const [query, tab] of [
      ['开机自启动', 'autostart'],
      ['普通会话提醒事件', 'session-bell'],
      ['阅读字号', 'appearance'],
      ['launch at startup', 'autostart'],
      ['session events', 'session-bell'],
      ['visual style', 'appearance'],
      ['托盘', 'autostart'],
      ['关闭窗口', 'autostart'],
      ['每次询问', 'autostart'],
      ['直接退出', 'autostart'],
      ['tray', 'autostart'],
      ['close window', 'autostart'],
      ['quit', 'autostart']
    ] as const) {
      expect(matchingSettingsSections(query).map((section) => section.id)).toContain('general')
      expect(generalTabForSearch(query)).toBe(tab)
      expect(settingsSearchTarget('general', query)).toBe(tab)
    }
    expect(generalTabForSearch('   ')).toBeNull()
    expect(generalTabForSearch('no such setting')).toBeNull()
    expect(settingsSearchTarget('general', '')).toBe('general')
    expect(settingsSearchTarget('agents', '开机自启动')).toBe('agents')
  })

  it('renders the matching general tab instead of appearance when search opens it', () => {
    setSettingsOpen(true, settingsSearchTarget('general', '开机自启动'))
    const autostart = render()
    expect(autostart).toContain('data-section="general"')
    expect(autostart).toContain(t('SettingsPage.launchAtStartup'))
    expect(autostart).not.toContain('class="lite-mode-button"')
    expect(autostart).not.toContain('普通会话提醒事件')
    setSettingsOpen(true, settingsSearchTarget('general', '普通会话提醒事件'))
    const bell = render()
    expect(bell).toContain('普通会话提醒事件')
    expect(bell).not.toContain('class="lite-mode-button"')
    setSettingsOpen(true, settingsSearchTarget('general', '阅读字号'))
    const appearance = render()
    expect(appearance).toContain('阅读字号')
    expect(appearance).toContain('class="lite-mode-button"')
    expect(appearance).not.toContain('普通会话提醒事件')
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

  it('offers conversation title naming in run settings and finds it by label, options and keywords', () => {
    useCore.setState({ settingsSection: 'permissions', chatSettings: { promptSuggestions: true, maxConcurrentAgents: 20, titleNaming: 'first' } })
    const page = render()
    expect(page).toContain(t('TitleNamingSettings.conversationTitleNaming'))
    expect(page).toContain(t('TitleNamingSettings.description'))
    expect(page).toMatch(/aria-checked="true"[^>]*>首轮总结/)
    for (const label of ['关闭', '首轮总结', '每轮更新']) expect(page).toContain(`>${label}<`)
    for (const term of ['会话标题', '标题命名', '首轮总结', '每轮更新', '自动标题']) {
      expect(matchingSettingsSections(term).map((section) => section.id)).toContain('permissions')
    }
    setLocale('en')
    for (const term of ['title naming', 'conversation title', 'summarize first turn', 'update every turn']) {
      expect(matchingSettingsSections(term).map((section) => section.id)).toContain('permissions')
    }
  })

  it('hides title naming on cores that do not report it', () => {
    useCore.setState({ settingsSection: 'permissions' })
    expect(render()).not.toContain(t('TitleNamingSettings.conversationTitleNaming'))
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
    expect(page).not.toContain('复制主题配置')
    expect(page).not.toContain('等宽字体')
    expect(page).toContain('代码字号')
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

  it('keeps notification controls without the test action', () => {
    useCore.setState({ settingsSection: 'session-bell' })
    expect(render()).toContain('普通会话提醒事件')
    expect(render()).not.toContain('通知测试')
  })

  it('mounts the shortcut editor as the active category without recording', () => {
    useCore.setState({ settingsSection: 'shortcuts' })
    const page = render()
    expect(page).toContain('data-section="shortcuts"')
    expect(page).toContain('shortcuts-settings')
    expect(page).not.toContain('data-shortcut-recording')
  })

  it('keeps old appearance / session-bell / autostart links inside 常规', () => {
    for (const id of ['appearance', 'session-bell', 'autostart']) {
      useCore.setState({ settingsSection: id })
      const page = render()
      expect(page).toContain('data-section="general"')
      expect(page).toContain('role="radiogroup"')
    }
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

  it('shows a loading state for runtime location and hides it when neither target is supported', () => {
    useCore.setState({ settingsSection: 'backend-location' })
    const loading = render()
    expect(loading).toContain('data-section="backend-location"')
    expect(loading).toContain(t('SettingsPage.connecting'))

    useBackendLocation.setState({
      state: { wsl: false, ssh: false, chosen: { kind: 'local' }, running: 'local', distros: null, problem: null },
      reading: false,
      dismissed: false
    })
    const unsupported = render()
    expect(unsupported).not.toContain('data-section="backend-location"')
    expect(unsupported).toContain('data-section="general"')
    expect(unsupported).not.toContain(t('BackendLocation.title'))
  })
})

describe('runtime location category', () => {
  const base: BackendLocationState = { wsl: false, ssh: false, chosen: { kind: 'local' }, running: 'local', distros: [], problem: null }
  const sectionIds = (state: BackendLocationState | null) => visibleSettingsSections(state, matchingSettingsSections('')).map((section) => section.id)

  it('stays available for a chosen remote or a problem even when this build can run neither target', () => {
    const noArchive: BackendLocationState = { ...base, chosen: { kind: 'wsl', distro: 'Ubuntu' }, problem: { kind: 'install', detail: 'No Linux backend archive is available for WSL in this build.' } }
    expect(sectionIds(noArchive)).toContain('backend-location')
    expect(sectionIds({ ...base, chosen: { kind: 'ssh', host: 'x' } })).toContain('backend-location')
    expect(sectionIds({ ...base, problem: { kind: 'install', detail: 'install failed' } })).toContain('backend-location')
    expect(sectionIds({ ...base, wsl: true })).toContain('backend-location')
    expect(sectionIds({ ...base, ssh: true })).toContain('backend-location')
  })

  it('is hidden only where no target exists, nothing remote was chosen and nothing failed, and keeps the unknown state as before', () => {
    expect(sectionIds(base)).not.toContain('backend-location')
    expect(sectionIds(base)).toHaveLength(matchingSettingsSections('').length - 1)
    expect(sectionIds(null)).toEqual(matchingSettingsSections('').map((section) => section.id))
  })

  it('renders the chosen WSL backend, why it did not start and the way back to this machine in a build without the archive', () => {
    useCore.setState({ settingsSection: 'backend-location', settingsOpen: true })
    useBackendLocation.setState({
      state: { ...base, chosen: { kind: 'wsl', distro: 'Ubuntu' }, problem: { kind: 'install', detail: 'No Linux backend archive is available for WSL in this build.' } },
      reading: false,
      dismissed: false
    })
    const page = render()
    expect(page).toContain('data-section="backend-location"')
    expect(page).toContain(`<h2 id="settings-backend-location">${t('BackendLocation.title')}</h2>`)
    expect(page).toContain(t('BackendLocation.fellBack', { distro: 'Ubuntu' }))
    expect(page).toContain(t('BackendLocation.wsl', { distro: 'Ubuntu' }))
    expect(page).toContain(t('BackendLocation.problemInstall', { distro: 'Ubuntu' }))
    expect(page).toContain('No Linux backend archive is available for WSL in this build.')
    expect(page).toContain(`>${t('BackendLocation.local')}</span>`)
  })
})

describe('cross-chat access', () => {
  const details = (scope: HistoryAccessRequest['scope']) => renderToStaticMarkup(createElement(HistoryRequestDetails, {
    request: { requestId: 'req', conversationId: 'caller-1', conversationTitle: 'Source', agent: 'codex',
      model: 'model-a', providerName: 'My provider', expiresAt: Date.now() + 10000, scope }
  }))
  it('offers a real three-way selection, including when the compatibility boolean is false', () => {
    useCore.setState({ settingsSection: 'permissions', rpc: { ...rpc, features: [...rpc.features, 'history-consent'] },
      chatSettings: { promptSuggestions: true, readHistory: false, historyAccess: 'ask' } })
    expect(render()).toMatch(/aria-checked="true"[^>]*>每次询问/)
    expect(render()).toContain('分别审批列表和正文')
    expect(render()).toContain('允许全部')
    expect(renderToStaticMarkup(createElement(LegacyHistoryNotice))).toBe('')
    useCore.setState({ chatSettings: { promptSuggestions: true, readHistory: false, historyAccess: 'off' } })
    expect(render()).toContain('历史工具已关闭')
    useCore.setState({ chatSettings: { promptSuggestions: true, readHistory: true, historyAccess: 'all' } })
    expect(render()).toContain('包括无人值守任务')
  })
  it('omits the retired upgrade notice even when the backend reports an upgrade', () => {
    useCore.setState({ settingsOpen: false, rpc: { ...rpc, features: [...rpc.features, 'history-consent'] },
      chatSettings: { promptSuggestions: true, readHistory: false, historyAccess: 'ask', historyAccessUpgraded: true } })
    expect(renderToStaticMarkup(createElement(LegacyHistoryNotice))).toBe('')
  })
  it('warns on older backends without presenting a prompt they cannot enforce', () => {
    useCore.setState({ settingsSection: 'permissions', settingsOpen: false })
    expect(renderToStaticMarkup(createElement(LegacyHistoryNotice))).toContain('无法逐次询问')
    expect(render()).toContain('不支持逐次询问')
    expect(render()).not.toContain('允许全部')
  })
  it('identifies the recipient, record, search and separately authorized body', () => {
    const range = { from: 0, to: 1700000000000 }
    const list = details({ kind: 'list', limit: 15, searching: true, ...range })
    expect(list).toContain('检索消息正文')
    expect(list).toContain('最多 15 条')
    expect(list).toContain('需要再次询问')
    expect(list).toContain('My provider')
    expect(list).toContain('model-a')
    expect(list).toContain('Source')
    const syntheticSuffix = '0123456789abcdef'.repeat(2)
    const read = { kind: 'read', recordId: 'aaaa1111', recordTitle: `task <script>sk-${syntheticSuffix}`, recordKind: 'task', maxChars: 2000, ...range } as const
    expect(details(read)).toContain('关联聊天')
    expect(details(read)).toContain('2000')
    expect(details(read)).not.toContain(syntheticSuffix)
    expect(details(read)).not.toContain('<script>')
    expect(details({ ...read, recordKind: 'discussion' })).toContain('讨论主题')
    expect(details({ ...read, unresolved: true })).not.toContain('aaaa1111')
    expect(details({ ...read, unresolved: true })).toContain('不会发送正文')
    setLocale('en')
    expect(details(read)).toContain('related messages')
  })
})

describe('always allowed sites', () => {
  const site = { host: 'example.com', allowedAt: 1_700_000_000_000 }
  const view = (state: AlwaysAllowedSitesState) =>
    renderToStaticMarkup(createElement(AlwaysAllowedSitesView, { state, onRetry: () => {}, onForget: () => {} }))

  function sitesRpc(replies: Array<{ sites: (typeof site)[] } | { error: string }>) {
    let index = 0
    const seen: string[] = []
    const client = createRpcClient((raw) => {
      const request: { id: number; method: string } = JSON.parse(raw)
      seen.push(request.method)
      const reply = replies[index++]
      if (!reply) throw new Error('unexpected RPC call')
      if ('error' in reply) client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32000, message: reply.error } }))
      else client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: reply.sites }))
    })
    return { rpc: { ...client, features: ['browser-sites'], close() {}, closed: Promise.resolve() }, seen }
  }

  it('reports a failed first read with a retry instead of an empty section and shows the sites after retrying', async () => {
    const { rpc: sites, seen } = sitesRpc([{ error: 'browser offline' }, { sites: [site] }])

    const failed = await readAllowedSites(sites)
    expect(failed).toEqual({ phase: 'failed', error: 'browser offline' })
    const failedHtml = view(failed)
    expect(failedHtml).toContain('role="alert"')
    expect(failedHtml).toContain(t('ChatMentionMenu.loadFailed'))
    expect(failedHtml).toContain('browser offline')
    expect(failedHtml).toContain(`>${t('Common.retry')}</button>`)
    expect(failedHtml).not.toContain(t('SettingsPage.noAlwaysAllowedSites'))
    expect(failedHtml).not.toContain(site.host)

    const ready = await readAllowedSites(sites)
    expect(ready).toEqual({ phase: 'ready', sites: [site] })
    expect(seen).toEqual(['browser.sites', 'browser.sites'])
    const readyHtml = view(ready)
    expect(readyHtml).toContain(site.host)
    expect(readyHtml).toContain(t('SettingsPage.removeSite'))
    expect(readyHtml).not.toContain('role="alert"')
    expect(readyHtml).not.toContain(t('Common.retry'))
    expect(readyHtml).not.toContain(t('SettingsPage.noAlwaysAllowedSites'))
  })

  it('keeps an empty list as its own answer without an error or retry', async () => {
    const { rpc: sites } = sitesRpc([{ sites: [] }])

    const ready = await readAllowedSites(sites)

    expect(ready).toEqual({ phase: 'ready', sites: [] })
    const html = view(ready)
    expect(html).toContain(t('SettingsPage.noAlwaysAllowedSites'))
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('Common.retry'))
  })

  it('offers the section only on a supporting core and does not present loading as empty or failed', () => {
    useCore.setState({ settingsSection: 'permissions', settingsOpen: true })
    expect(render()).not.toContain(t('SettingsPage.alwaysAllowedSites'))

    useCore.setState({ rpc: { ...rpc, features: [...rpc.features, 'browser-sites'] } })
    const loading = render()
    expect(loading).toContain(t('SettingsPage.alwaysAllowedSites'))
    expect(loading).not.toContain(t('ChatMentionMenu.loadFailed'))
    expect(loading).not.toContain(t('SettingsPage.noAlwaysAllowedSites'))
    expect(loading).not.toContain(t('Common.retry'))
  })

  it('reloads the list when permissions is shown again, including through the old run link', () => {
    // The page stays mounted, so the effect has to react to its category instead of only settingsOpen.
    for (const section of ['permissions', 'run'] as const) {
      expect(permissionsSectionActive(section, true)).toBe(true)
      setSettingsOpen(true, section)
      const current = useCore.getState()
      expect(permissionsSectionActive(current.settingsSection, current.settingsOpen)).toBe(true)
    }
    setSettingsOpen(true, 'agents')
    expect(permissionsSectionActive(useCore.getState().settingsSection, true)).toBe(false)
    setSettingsOpen(true, 'permissions')
    expect(permissionsSectionActive(useCore.getState().settingsSection, true)).toBe(true)
    for (const section of ['general', 'backend-location', null, undefined]) {
      expect(permissionsSectionActive(section, true)).toBe(false)
    }
    expect(permissionsSectionActive('permissions', false)).toBe(false)
    expect(permissionsSectionActive('run', false)).toBe(false)
  })

  it('is active exactly where the rendered page shows the permissions category', () => {
    for (const section of ['permissions', 'run', 'general', 'appearance', 'about', 'agents', 'backend-location', 'mobile', 'unknown', '', null, undefined]) {
      useCore.setState({ settingsSection: section, settingsOpen: true })
      const shown = render().includes('data-section="permissions"')
      expect(permissionsSectionActive(section, true), String(section)).toBe(shown)
    }
    useCore.setState({ settingsSection: 'permissions', settingsOpen: false })
    const closed = useCore.getState()
    expect(permissionsSectionActive(closed.settingsSection, closed.settingsOpen)).toBe(false)
  })

  it('keeps the sites effect wired to its category and the live flag, though no DOM mounts it here', () => {
    // No jsdom: these pin the effect's gate and dependencies to the helper covered above.
    const source = readFileSync(new URL('./SettingsPage.tsx', import.meta.url), 'utf8')
    expect(source).toContain('const section = useCore((s) => s.settingsSection)')
    expect(source).toContain('const active = permissionsSectionActive(section, open)')
    expect(source).toContain('if (!rpc || !supported || !active) return')
    expect(source).toContain('}, [rpc, supported, active, attempt])')
    expect(source).toContain('if (live) setState(next)')
    expect(source).toContain('return () => { live = false }')
  })
})
