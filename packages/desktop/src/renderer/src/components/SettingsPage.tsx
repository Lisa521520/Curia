import { HistoryAccessSetting } from './HistoryConsent'
// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useId, useRef, useState, type ReactElement } from 'react'
import type { BrowserSite, RpcConnection } from '@antumi/protocol'
import { SHORTCUTS, SHORTCUT_GROUP_LABELS } from '../../../shared/keyboard-shortcuts'
import { getLocale, localized, messageSearchText, t, useLocale } from '../i18n'
import { perform, rpcErrorMessage, setChatSettings, setSettingsOpen, useCore } from '../core-store'
import { usePreferences } from '../preferences'
import { detectedAgents } from '../installed-agents'
import { agentLabel, agoText } from '../labels'
import { PALETTES, PALETTE_LABEL } from '../palettes'
import { backendLocationSettingsVisible, useBackendLocation } from '../backend-location-state'
import { CloudIcon, PhoneIcon, LaptopIcon, PersonIcon, ProxyIcon, PulseIcon, RobotIcon, ClockIcon, TerminalIcon, GearIcon, SearchIcon } from './icons'
import { InstalledAgentsSettings } from './InstalledAgentsSettings'
import { ModelProviderSettings } from './ModelProviderSettings'
import { AgentAccountSettings } from './AgentAccountSettings'
import { AgentProxySettings } from './AgentProxySettings'
import { CopyButton } from './CopyButton'
import { checkStatusText, GIT_INSTALL_HINT, isEnvironmentInstruction } from '../environment-text'
import { SettingsEmptyState } from './SettingsEmptyState'
import { Segmented, SettingsGroup, SettingsRow, Stepper, Toggle } from './SettingsControls'
import { useOccludesBrowser } from '../browser-occlusion'
import { SettingsUpdateCount } from './SettingsUpdateCount'
import { appearanceSearchText, LiteAppearanceSettings } from './LiteAppearanceSettings'
import { SessionBellSettings } from './SessionBellSettings'
import { AutostartSettings, closeBehaviorSearchText } from './AutostartSettings'
import { HistorySessionsSettings } from './ResumableSessions'
import { ShortcutsSettings } from './ShortcutsDialog'
import { ComposerPredictionSetting } from './ComposerPredictionSetting'
import { TitleNamingSettings } from './TitleNamingSettings'
import { MobileSettings } from './MobileSettings'
import { BackendLocationSettings } from './BackendLocationSettings'
import type { BackendLocationState } from '../../../shared/backend-location'
import './mobile-settings.css'
import './settings-page.css'

function AgentSettings() {
  return (
    <SettingsGroup>
      <InstalledAgentsSettings />
      <GitRow />
    </SettingsGroup>
  )
}

function RunSettings() {
  const chatSettings = useCore((s) => s.chatSettings)
  return (
    <>
      <ComposerPredictionSetting />
      <TitleNamingSettings />
      {chatSettings?.maxConcurrentAgents !== undefined && (
        <SettingsRow
          label={t('SettingsPage.maximumConcurrentAgents')}
          description={t('SettingsPage.atTheLimitNewConversationsMustWaitAnd')}
          control={(labelId) => (
            <Stepper labelId={labelId} value={chatSettings.maxConcurrentAgents ?? 20} min={1} max={50} unit={t('SettingsPage.items')} onChange={(maxConcurrentAgents) => setChatSettings({ maxConcurrentAgents })} />
          )}
        />
      )}
    </>
  )
}

function PerAgentLimits() {
  const concurrency = useCore((s) => s.chatSettings?.agentConcurrency)
  const found = detectedAgents(useCore((s) => s.environment))
  if (!concurrency || found.length === 0) return null
  return (
    <SettingsGroup title={t('SettingsPage.perAgentLimits')}>
      {found.map((agent) => (
        <SettingsRow
          key={agent}
          label={agentLabel(agent)}
          control={(labelId) => (
            <Stepper labelId={labelId} value={concurrency[agent] ?? 6} min={1} max={50} unit={t('SettingsPage.items')} onChange={(count) => setChatSettings({ agentConcurrency: { [agent]: count } })} />
          )}
        />
      ))}
    </SettingsGroup>
  )
}

// What the agents may reach of the user's resources.
function PermissionSettings() {
  const consent = useCore(s => s.rpc?.features.includes('history-consent'))
  const chatSettings = useCore((s) => s.chatSettings)
  const environment = useCore((s) => s.environment)
  const disabled = usePreferences((s) => s.disabledAgents)
  const claudeAvailable = !disabled.includes('claude') && !environment?.checks.some((check) => check.tool === 'claude' && check.status === 'missing')
  return (
    <>
      {claudeAvailable && chatSettings?.userBrowser !== undefined && (
        <SettingsRow
          label={t('SettingsPage.letClaudeCodeUseYourChrome')}
          description={t('SettingsPage.useTheClaudeInChromeExtensionToOpen')}
          control={(labelId) => (
            <Toggle labelId={labelId} checked={chatSettings.userBrowser ?? true} onChange={(next) => void setChatSettings({ userBrowser: next })} />
          )}
        />
      )}
      {consent && chatSettings?.historyAccess ? <HistoryAccessSetting value={chatSettings.historyAccess} /> : !consent && chatSettings?.readHistory !== undefined && (
        <SettingsRow
          label={t('SettingsPage.letAgentsReadYourAntumiRecords')}
          description={t('History.legacy')}
          control={(labelId) => (
            <Toggle labelId={labelId} checked={chatSettings.readHistory ?? true} onChange={(next) => void setChatSettings({ readHistory: next })} />
          )}
        />
      )}
    </>
  )
}

function RunPermissionSettings() {
  const connected = useCore((s) => s.connection === 'connected')
  const ready = useCore((s) => Boolean(s.chatSettings))
  if (!connected || !ready) return <SettingsEmptyState icon={<PulseIcon />} title={connected ? t('AgentProxy.loading') : t('AgentProxy.disconnected')}>{connected ? t('AgentProxy.loadingHint') : t('Common.connectToCoreToView')}</SettingsEmptyState>
  return (
    <>
      <SettingsGroup title={t('ChatCodeRun.run')}><RunSettings /></SettingsGroup>
      <PerAgentLimits />
      <SettingsGroup title={t('SettingsPage.permissions')}><PermissionSettings /></SettingsGroup>
      <AlwaysAllowedSites />
    </>
  )
}

export type AlwaysAllowedSitesState =
  | { phase: 'loading' }
  | { phase: 'failed'; error: string }
  | { phase: 'ready'; sites: BrowserSite[] }

// A failed read is its own answer, so the section says what failed and offers a retry instead of
// looking like a core that simply has no allowed sites.
export async function readAllowedSites(rpc: RpcConnection): Promise<AlwaysAllowedSitesState> {
  try {
    return { phase: 'ready', sites: await rpc.call('browser.sites', {}) }
  } catch (error) {
    return { phase: 'failed', error: rpcErrorMessage(error) }
  }
}

// Props-only view so loading, failure and the site list render the same on the server.
export function AlwaysAllowedSitesView({ state, onRetry, onForget }: {
  state: AlwaysAllowedSitesState
  onRetry: () => void
  onForget: (host: string) => void
}) {
  return (
    <SettingsGroup title={t('SettingsPage.alwaysAllowedSites')}>
      <p className="settings-subsection-note">{t('SettingsPage.alwaysAllowedSitesDescription')}</p>
      {state.phase === 'failed' && (
        <p className="settings-row-description" role="alert">
          {t('ChatMentionMenu.loadFailed')} {state.error}{' '}
          <button type="button" className="link-button" onClick={onRetry}>{t('Common.retry')}</button>
        </p>
      )}
      {state.phase === 'ready' && state.sites.length === 0 && <p className="settings-subsection-note">{t('SettingsPage.noAlwaysAllowedSites')}</p>}
      {state.phase === 'ready' && state.sites.map((site) => (
        <SettingsRow
          key={site.host}
          label={site.host}
          description={t('SettingsPage.siteAllowedAgo', { ago: agoText(site.allowedAt) })}
          control={() => <button type="button" className="button small" onClick={() => onForget(site.host)}>{t('SettingsPage.removeSite')}</button>}
        />
      ))}
    </SettingsGroup>
  )
}

// The page keeps visited sections mounted; the list is active only while its category is shown.
export function permissionsSectionActive(section: string | null | undefined, open: boolean): boolean {
  return open && (section === 'permissions' || section === 'run')
}

// The sites agents open in every conversation without asking, each to be taken back here.
function AlwaysAllowedSites() {
  const rpc = useCore((s) => s.rpc)
  const open = useCore((s) => s.settingsOpen)
  const section = useCore((s) => s.settingsSection)
  const supported = rpc?.features.includes('browser-sites') ?? false
  const [state, setState] = useState<AlwaysAllowedSitesState>({ phase: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // The page keeps visited sections mounted, so a visible section must re-read when shown again.
  const active = permissionsSectionActive(section, open)
  useEffect(() => {
    if (!rpc || !supported || !active) return
    let live = true
    setState({ phase: 'loading' })
    void readAllowedSites(rpc).then((next) => { if (live) setState(next) })
    return () => { live = false }
  }, [rpc, supported, active, attempt])
  if (!supported) return null
  const retry = () => {
    setState({ phase: 'loading' })
    setAttempt((count) => count + 1)
  }
  const forget = async (host: string) => {
    if (await perform((rpc) => rpc.call('browser.forgetSite', { host }))) {
      setState((current) => current.phase === 'ready' ? { phase: 'ready', sites: current.sites.filter((site) => site.host !== host) } : current)
    }
  }
  return <AlwaysAllowedSitesView state={state} onRetry={retry} onForget={(host) => void forget(host)} />
}

// Not an agent, but every task needs it for its worktree: what core found, and how to install it.
function GitRow() {
  const git = useCore((s) => s.environment?.checks.find((check) => check.tool === 'git'))
  if (!git) return null
  const missing = git.status === 'missing'
  return (
    <SettingsRow
      label="Git"
      description={missing ? t('SettingsPage.eachTaskRunsInItsOwnWorktreeWhich') : (git.path ?? undefined)}
      control={() => (
        <span className="git-status">
          <span className="environment-pill" data-level={missing ? 'danger' : 'ok'}>{checkStatusText(git)}</span>
          {missing && (() => {
            const hint = GIT_INSTALL_HINT()
            return (
              <span className={isEnvironmentInstruction(hint) ? 'environment-fix environment-fix-instruction' : 'environment-fix'}>
                <span className="environment-fix-command">
                  <code>{hint}</code>
                  <CopyButton text={hint} label={t('InstalledAgentsSettings.copyCommand')} />
                </span>
              </span>
            )
          })()}
        </span>
      )}
    />
  )
}

const GROUPS = localized(() => ({
  app: t('SettingsPage.groupApp'),
  integrations: t('SettingsPage.groupIntegrations'),
  network: t('SettingsPage.groupNetwork'),
  permissions: t('SettingsPage.groupPermissions'),
  remote: t('SettingsPage.groupRemote'),
  guide: t('SettingsPage.groupGuide')
}))

type Section = {
  id: string
  title: string
  group: keyof typeof GROUPS
  Icon: () => ReactElement
  Body: () => ReactElement
}

// The small app preferences used to be separate sidebar entries; they live as tabs inside 常规 now.
const GENERAL_TABS = [
  { value: 'appearance', label: 'SettingsPage.appearance' },
  { value: 'session-bell', label: 'SessionBell.title' },
  { value: 'autostart', label: 'SettingsPage.launchAtStartup' }
] as const
type GeneralTab = typeof GENERAL_TABS[number]['value']
function generalTabOf(id: string | null): GeneralTab | null {
  return id === 'appearance' || id === 'session-bell' || id === 'autostart' ? id : null
}

function GeneralSettings() {
  const requestedId = useCore((state) => state.settingsSection)
  const requestedTab = generalTabOf(requestedId)
  const [pickedTab, setTab] = useState<GeneralTab>(() => requestedTab ?? 'appearance')
  // A requested general tab wins in the same render, so opening one can locate its row immediately.
  const tab = requestedTab ?? pickedTab
  useEffect(() => { if (requestedTab) setTab(requestedTab) }, [requestedTab])
  const labelId = useId()
  return <>
    <span id={labelId} style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{t('SettingsPage.general')}</span>
    <div className="general-settings-tabs">
      <Segmented labelId={labelId} value={tab} sliding options={GENERAL_TABS.map((entry) => ({ value: entry.value, label: t(entry.label) }))}
        onChange={(next) => { setTab(next); setSettingsOpen(true, next) }} />
    </div>
    {tab === 'appearance' && <LiteAppearanceSettings />}
    {tab === 'session-bell' && <SessionBellSettings />}
    {tab === 'autostart' && <AutostartSettings />}
  </>
}

const SECTIONS: readonly Section[] = localized(() => ([
  { id: 'general', title: t('SettingsPage.general'), group: 'app', Icon: GearIcon, Body: GeneralSettings },
  { id: 'agents', title: t('SettingsPage.localAgents'), group: 'integrations', Icon: RobotIcon, Body: AgentSettings },
  { id: 'model-providers', title: t('SettingsPage.modelProviders'), group: 'integrations', Icon: CloudIcon, Body: ModelProviderSettings },
  { id: 'accounts', title: t('AgentAccounts.title'), group: 'integrations', Icon: PersonIcon, Body: AgentAccountSettings },
  { id: 'agent-proxy', title: t('AgentProxy.title'), group: 'network', Icon: ProxyIcon, Body: AgentProxySettings },
  { id: 'permissions', title: t('SettingsPage.runAndPermissions'), group: 'permissions', Icon: PulseIcon, Body: RunPermissionSettings },
  { id: 'backend-location', title: t('BackendLocation.title'), group: 'remote', Icon: LaptopIcon, Body: BackendLocationSettings },
  { id: 'mobile', title: t('MobileSettings.title'), group: 'remote', Icon: PhoneIcon, Body: MobileSettings },
  { id: 'history', title: t('SetupGuide.title'), group: 'guide', Icon: ClockIcon, Body: HistorySessionsSettings },
  { id: 'shortcuts', title: t('ShortcutsDialog.title'), group: 'guide', Icon: TerminalIcon, Body: ShortcutsSettings }
]))

// Search the labels of unmounted sections without starting their effects or fetching their data.
const terms = (...labels: string[]) => labels.map(messageSearchText).join(' ')
// Read on every query so option labels follow the current language, and include the labels users
// actually see on each tab (mode, palette and notification choices) rather than only row headings.
function generalTabTerms(): Record<GeneralTab, string> {
  return {
    appearance: terms('外观 视觉 主题 颜色 配色 配色方案 字体 字号 界面 透明 侧栏 浅色 深色 跟随系统 appearance theme typography color colour palette font sidebar transparency light dark system',
      appearanceSearchText, t('SettingsPage.theme'), t('SettingsPage.appearance'),
      t('SettingsPage.light'), t('SettingsPage.dark'), t('SettingsPage.system'),
      ...PALETTES.map((palette) => PALETTE_LABEL[palette].name)),
    'session-bell': terms('通知 铃声 回合 提问 审批 桌面通知 普通会话提醒事件 仅后台 始终 notification bell approval question desktop notifications session events in background always',
      t('SettingsPage.systemNotifications'), t('SessionBell.turnEnd'), t('SessionBell.question'), t('SessionBell.approval'), t('SessionBell.title')),
    autostart: terms('后台 开机 自启动 启动项 后台预启动 预加载 秒开 启动 startup launch at login launch at startup autostart boot warm 托盘 关闭窗口 每次询问 直接退出 tray close window closing window quit ask minimize',
      closeBehaviorSearchText, t('SettingsPage.launchAtStartup'))
  }
}
// A whole label or keyword outweighs the same text inside another word, so 后台 still opens 开机自启动
// while 仅后台 opens 会话通知.
function hasSearchPhrase(text: string, phrase: string): boolean {
  for (let at = text.indexOf(phrase); at !== -1; at = text.indexOf(phrase, at + 1)) {
    const before = at === 0 || /\s/.test(text.charAt(at - 1))
    const after = at + phrase.length === text.length || /\s/.test(text.charAt(at + phrase.length))
    if (before && after) return true
  }
  return false
}
export function generalTabForSearch(query: string): GeneralTab | null {
  const needle = query.trim().toLowerCase()
  if (!needle) return null
  const search = generalTabTerms()
  const matches = GENERAL_TABS.filter((tab) => search[tab.value].toLowerCase().includes(needle))
  const phrase = matches.find((tab) => hasSearchPhrase(search[tab.value].toLowerCase(), needle))
  return (phrase ?? matches[0])?.value ?? null
}
// What a search result opens: 常规's terms pick the matching tab inside it.
export function settingsSearchTarget(sectionId: string, query: string): string {
  return sectionId === 'general' ? generalTabForSearch(query) ?? 'general' : sectionId
}
function searchTerms(): Record<string, string> {
  return {
    general: terms('常规 General', ...Object.values(generalTabTerms())),
    'model-providers': terms('服务商 模型 接口 导入 API Key providers models endpoint',
      t('ModelProviderSettings.plan'), t('ModelProviderSettings.addresses'), t('ModelProviderSettings.smallJobs'), t('SettingsPage.providerAdvanced')),
    agents: terms('安装 检测 外部智能体 智能体 CLI Git Codex DSH agents install',
      t('InstalledAgentsSettings.backend'), t('InstalledAgentsSettings.installed'), t('InstalledAgentsSettings.availableToInstall'), t('InstalledAgentsSettings.notSupportedYet')),
    accounts: terms('账号 登录 额度 切换 account login quota', t('AgentAccounts.autoSwitch'), t('AgentAccounts.optionalName'), t('AgentAccounts.apiKey')),
    'agent-proxy': terms('代理 连接 网络 系统 手动 proxy network connection 配置方式 Configuration HTTP_PROXY HTTPS_PROXY ALL_PROXY NO_PROXY',
      t('AgentProxy.globalTitle'), t('AgentProxy.mode'), t('AgentProxy.systemDetected'), t('AgentProxy.address'), t('AgentProxy.testTitle'), t('AgentProxy.cliTitle')),
    permissions: terms('权限 并发 运行 读取记录 网站 输入预测 会话标题 标题 命名 首轮 每轮 自动标题 permission concurrency run websites prediction title naming',
      t('ComposerPredictions.setting'), t('TitleNamingSettings.conversationTitleNaming'), t('TitleNamingSettings.summarizeFirstTurn'), t('TitleNamingSettings.updateEveryTurn'), t('SettingsPage.maximumConcurrentAgents'), t('SettingsPage.perAgentLimits'),
      t('SettingsPage.letClaudeCodeUseYourChrome'), t('SettingsPage.letAgentsReadYourAntumiRecords'), t('SettingsPage.alwaysAllowedSites')),
    'backend-location': terms('运行位置 远程 Linux SSH WSL 服务器 backend remote',
      t('BackendLocation.running'), t('BackendLocation.choose'), t('BackendLocation.sshHost')),
    mobile: terms('手机 微信 配对 安卓 鸿蒙 远程 WiFi Tailscale WireGuard mobile wechat',
      t('MobileSettings.ways'), t('MobileSettings.app'), t('MobileSettings.allow'), t('MobileSettings.state'), t('MobileSettings.guide'),
      t('MobileSettings.devices'), t('MobileSettings.addPhone'), t('MobileSettings.push'), t('MobileSettings.pushUrl'), t('MobileSettings.download'),
      t('MobileSettings.android'), t('MobileSettings.harmony'), t('MobileSettings.port'), t('MobileSettings.wifi'), t('MobileSettings.extraHosts'),
      t('MobileSettings.relay'), t('MobileSettings.bridge'), t('WechatRemote.title'), t('WechatRemote.connection'), t('WechatRemote.account'),
      t('WechatRemote.conversation'), t('WechatRemote.enabled'), t('WechatRemote.authorizedConversations')),
    history: terms('引导 历史 会话 导入 恢复 history sessions import resume guide', t('ResumableSessions.search')),
    shortcuts: terms('引导 键盘 快捷键 改键 keyboard shortcuts keybinding guide',
      ...Object.values(SHORTCUT_GROUP_LABELS).map((label) => t(label)), ...Object.values(SHORTCUTS).map(({ label }) => t(label)))
  }
}

export function matchingSettingsSections(query: string): readonly Section[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return SECTIONS
  const search = searchTerms()
  return SECTIONS.filter((section) => [GROUPS[section.group], section.title, search[section.id]]
    .some((text) => text?.toLowerCase().includes(needle)))
}

// Any visited section may hold local edits (an account key, a phone port or extra hosts), not only
// providers and proxy. Keep it mounted until the settings window itself closes.
export const settingsDraftSections: ReadonlySet<string> = new Set(SECTIONS.map((section) => section.id))

// Where the page can switch the backend, or the user already chose a remote or hit a problem it
// must explain, the category stays: hiding it would leave no way back to this machine.
export function visibleSettingsSections<T extends { id: string }>(backendLocation: BackendLocationState | null, all: readonly T[]): readonly T[] {
  return backendLocationSettingsVisible(backendLocation) ? all : all.filter((section) => section.id !== 'backend-location')
}

export function SettingsPage() {
  const open = useCore((s) => s.settingsOpen)
  useOccludesBrowser(open)
  const [query, setQuery] = useState('')
  const [visited, setVisited] = useState<string[]>([])
  const [locate, setLocate] = useState<{ id: string; query: string } | null>(null)
  useLocale((state) => state.locale)
  const sidebarWidth = usePreferences((p) => p.sidebarWidth)
  const content = useRef<HTMLElement>(null)
  const requestedId = useCore((state) => state.settingsSection)
  const backendLocation = useBackendLocation((state) => state.state)
  const sections = visibleSettingsSections(backendLocation, SECTIONS)
  // Old links (appearance / session-bell / autostart) open the matching tab inside 常规.
  const activeId = requestedId === 'run' ? 'permissions' : requestedId === 'about' ? 'agents' : generalTabOf(requestedId) ? 'general' : requestedId
  const active = sections.find((section) => section.id === activeId) ?? sections[0]!
  const matches = matchingSettingsSections(query).filter((section) => sections.includes(section))
  const noMatches = query.trim() !== '' && matches.length === 0
  useEffect(() => { if (settingsDraftSections.has(active.id)) setVisited((old) => old.includes(active.id) ? old : [...old, active.id]) }, [active.id])
  useEffect(() => {
    if (!open) {
      setQuery('')
      setLocate(null)
    }
  }, [open])
  useEffect(() => { content.current?.scrollTo({ top: 0 }) }, [active.id])
  useEffect(() => {
    if (!locate || locate.id !== active.id) return
    // Option labels (深色, 仅后台…) live on buttons' aria-label/title inside a row, not in its text.
    const textOf = (element: HTMLElement) => [
      element.textContent ?? '',
      ...Array.from(element.querySelectorAll<HTMLElement>('[aria-label], [title]')).flatMap((each) => [each.getAttribute('aria-label') ?? '', each.getAttribute('title') ?? ''])
    ].join(' ').toLowerCase()
    const location = Array.from(content.current?.querySelectorAll<HTMLElement>('.settings-inner:not([hidden]) .settings-row') ?? [])
      .find((row) => textOf(row).includes(locate.query))
    location?.scrollIntoView({ block: 'center' })
    setLocate(null)
  }, [active.id, locate])

  return (
    <div className="settings">
      <aside className="settings-nav" aria-label={t('SettingsPage.settingsCategories')} style={{ '--sidebar-width': `${sidebarWidth}px` }}>
        <div className="settings-nav-top">
          <h1>{t('StatusBar.settings')}</h1>
          <input type="search" className="settings-search" aria-label={getLocale() === 'zh-CN' ? '搜索设置' : 'Search settings'} placeholder={getLocale() === 'zh-CN' ? '搜索设置' : 'Search settings'} value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <nav className="settings-groups">
          {Object.entries(GROUPS).filter(([group]) => matches.some((section) => section.group === group)).map(([group, label]) => (
            <div className="settings-nav-group" key={group}>
              <div className="settings-nav-group-label">{label}</div>
              {matches.filter((section) => section.group === group).map((section) => (
                <button
                  key={section.id}
                  type="button"
                  className="settings-nav-item"
                  aria-current={section.id === active.id ? 'page' : undefined}
                  onClick={() => {
                    setSettingsOpen(true, settingsSearchTarget(section.id, query))
                    if (query.trim()) setLocate({ id: section.id, query: query.trim().toLowerCase() })
                  }}
                >
                  <section.Icon />
                  {section.title}
                  {section.id === 'agents' && <SettingsUpdateCount section={section.id} />}
                </button>
              ))}
            </div>
          ))}
          {matches.length === 0 && <p className="settings-note settings-nav-empty" role="status">{getLocale() === 'zh-CN' ? '没有匹配的设置' : 'No matching settings'}</p>}
        </nav>
      </aside>

      <main className="settings-content" ref={content}>
        <div className="titlebar-drag" aria-hidden="true" />
        {noMatches && <SettingsEmptyState icon={<SearchIcon />} title={getLocale() === 'zh-CN' ? '没有匹配的设置' : 'No matching settings'}>
          {getLocale() === 'zh-CN' ? '换一个关键词试试。' : 'Try a different search.'}
        </SettingsEmptyState>}
        {/* Keep visited sections mounted (with their unsaved drafts) while the empty state is in
            front; the search only changes what is shown, not what is being edited. */}
        {sections.filter((section) => section.id === active.id || visited.includes(section.id)).map((section) => (
        <div key={section.id} className="settings-inner" data-section={section.id} data-settings-hidden={section.id !== active.id} hidden={noMatches || section.id !== active.id} inert={noMatches || section.id !== active.id}>
          <section aria-labelledby={`settings-${section.id}`}>
            <header className="settings-section-header">
              <h2 id={`settings-${section.id}`}>{section.title}</h2>
            </header>
            {section.id === 'backend-location' && backendLocation === null
              ? <SettingsEmptyState icon={<LaptopIcon />} title={t('BackendLocation.title')}>{t('SettingsPage.connecting')}</SettingsEmptyState>
              : section.id === 'shortcuts'
                ? <ShortcutsSettings active={open && !noMatches && section.id === active.id} />
                : <section.Body />}
          </section>
        </div>
        ))}
      </main>
    </div>
  )
}
