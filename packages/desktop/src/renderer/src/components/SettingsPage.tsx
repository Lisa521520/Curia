// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useRef, useState, type ReactElement } from 'react'
import type { BrowserSite } from '@antumi/protocol'
import { SHORTCUTS, SHORTCUT_GROUP_LABELS } from '../../../shared/keyboard-shortcuts'
import { getLocale, localized, messageSearchText, t, useLocale } from '../i18n'
import { appVersion } from '../desktop-bridge'
import { perform, setChatSettings, setSettingsOpen, useCore } from '../core-store'
import { usePreferences } from '../preferences'
import { detectedAgents } from '../installed-agents'
import { agentLabel, agoText } from '../labels'
import { BellIcon, CloudIcon, PhoneIcon, LaptopIcon, ContrastIcon, PersonIcon, ProxyIcon, PulseIcon, RobotIcon, ClockIcon, TerminalIcon } from './icons'
import { InstalledAgentsSettings } from './InstalledAgentsSettings'
import { ModelProviderSettings } from './ModelProviderSettings'
import { AgentAccountSettings } from './AgentAccountSettings'
import { AgentProxySettings } from './AgentProxySettings'
import { CopyButton } from './CopyButton'
import { checkStatusText, GIT_INSTALL_HINT } from '../environment-text'
import { SettingsEmptyState } from './SettingsEmptyState'
import { SettingsGroup, SettingsRow, Stepper, Toggle } from './SettingsControls'
import { useOccludesBrowser } from '../browser-occlusion'
import { SettingsUpdateCount } from './SettingsUpdateCount'
import { appearanceSearchText, LiteAppearanceSettings } from './LiteAppearanceSettings'
import { SessionBellSettings } from './SessionBellSettings'
import { HistorySessionsSettings } from './ResumableSessions'
import { ShortcutsSettings } from './ShortcutsDialog'
import { ComposerPredictionSetting } from './ComposerPredictionSetting'
import { MobileSettings } from './MobileSettings'
import { BackendLocationSettings } from './BackendLocationSettings'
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
      {chatSettings?.readHistory !== undefined && (
        <SettingsRow
          label={t('SettingsPage.letAgentsReadYourAntumiRecords')}
          description={t('SettingsPage.agentsCanListAndReadYourConversationsTasks')}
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

// The sites agents open in every conversation without asking, each to be taken back here.
function AlwaysAllowedSites() {
  const rpc = useCore((s) => s.rpc)
  const supported = rpc?.features.includes('browser-sites') ?? false
  const [sites, setSites] = useState<BrowserSite[] | null>(null)
  useEffect(() => {
    if (!supported) return
    void perform((rpc) => rpc.call('browser.sites', {})).then((list) => list && setSites(list))
  }, [rpc, supported])
  if (!supported) return null
  const forget = async (host: string) => {
    if (await perform((rpc) => rpc.call('browser.forgetSite', { host }))) setSites((current) => current?.filter((site) => site.host !== host) ?? null)
  }
  return (
    <SettingsGroup title={t('SettingsPage.alwaysAllowedSites')}>
      <p className="settings-subsection-note">{t('SettingsPage.alwaysAllowedSitesDescription')}</p>
      {sites?.length === 0 && <p className="settings-subsection-note">{t('SettingsPage.noAlwaysAllowedSites')}</p>}
      {sites?.map((site) => (
        <SettingsRow
          key={site.host}
          label={site.host}
          description={t('SettingsPage.siteAllowedAgo', { ago: agoText(site.allowedAt) })}
          control={() => <button type="button" className="button small" onClick={() => void forget(site.host)}>{t('SettingsPage.removeSite')}</button>}
        />
      ))}
    </SettingsGroup>
  )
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
          {missing && (
            <span className="environment-fix">
              <code>{GIT_INSTALL_HINT()}</code>
              <CopyButton text={GIT_INSTALL_HINT()} label={t('InstalledAgentsSettings.copyCommand')} />
            </span>
          )}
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

const SECTIONS: readonly Section[] = localized(() => ([
  { id: 'appearance', title: t('SettingsPage.appearance'), group: 'app', Icon: ContrastIcon, Body: LiteAppearanceSettings },
  { id: 'session-bell', title: t('SessionBell.title'), group: 'app', Icon: BellIcon, Body: SessionBellSettings },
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
const SEARCH_TERMS: Record<string, string> = {
  appearance: terms('侧栏 透明 transparency colour appearance', appearanceSearchText, t('SettingsPage.theme')),
  'session-bell': terms('通知 铃声 回合 提问 审批 后台 notification bell approval question 桌面通知 普通会话提醒事件 通知测试 Desktop notifications Session events Notification test',
    t('SettingsPage.systemNotifications'), t('SessionBell.turnEnd'), t('SessionBell.question'), t('SessionBell.approval')),
  'model-providers': terms('服务商 模型 接口 导入 API Key providers models endpoint',
    t('ModelProviderSettings.plan'), t('ModelProviderSettings.addresses'), t('ModelProviderSettings.smallJobs'), t('SettingsPage.providerAdvanced')),
  agents: terms('安装 检测 外部智能体 智能体 CLI Git Codex DSH agents install',
    t('InstalledAgentsSettings.backend'), t('InstalledAgentsSettings.installed'), t('InstalledAgentsSettings.availableToInstall'), t('InstalledAgentsSettings.notSupportedYet')),
  accounts: terms('账号 登录 额度 切换 account login quota', t('AgentAccounts.autoSwitch'), t('AgentAccounts.optionalName'), t('AgentAccounts.apiKey')),
  'agent-proxy': terms('代理 连接 网络 系统 手动 proxy network connection 配置方式 Configuration HTTP_PROXY HTTPS_PROXY ALL_PROXY NO_PROXY',
    t('AgentProxy.globalTitle'), t('AgentProxy.mode'), t('AgentProxy.systemDetected'), t('AgentProxy.address'), t('AgentProxy.testTitle'), t('AgentProxy.cliTitle')),
  permissions: terms('权限 并发 运行 读取记录 网站 输入预测 permission concurrency run websites prediction',
    t('ComposerPredictions.setting'), t('SettingsPage.maximumConcurrentAgents'), t('SettingsPage.perAgentLimits'),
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

export function matchingSettingsSections(query: string): readonly Section[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return SECTIONS
  return SECTIONS.filter((section) => [GROUPS[section.group], section.title, SEARCH_TERMS[section.id]]
    .some((text) => text?.toLowerCase().includes(needle)))
}

const keepDraftSections = new Set(['model-providers', 'agent-proxy'])

export function SettingsPage() {
  const open = useCore((s) => s.settingsOpen)
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => {
    if (!open || version) return
    let active = true
    void appVersion().then((value) => { if (active) setVersion(value) })
    return () => { active = false }
  }, [open, version])
  useOccludesBrowser(open)
  const [query, setQuery] = useState('')
  const [visited, setVisited] = useState<string[]>([])
  const [locate, setLocate] = useState<{ id: string; query: string } | null>(null)
  useLocale((state) => state.locale)
  const sidebarWidth = usePreferences((p) => p.sidebarWidth)
  const content = useRef<HTMLElement>(null)
  const requestedId = useCore((state) => state.settingsSection)
  const activeId = requestedId === 'run' ? 'permissions' : requestedId === 'about' ? 'agents' : requestedId
  const active = SECTIONS.find((section) => section.id === activeId) ?? SECTIONS[0]!
  const matches = matchingSettingsSections(query)
  useEffect(() => { if (keepDraftSections.has(active.id)) setVisited((old) => old.includes(active.id) ? old : [...old, active.id]) }, [active.id])
  useEffect(() => {
    if (!open) {
      setQuery('')
      setLocate(null)
    }
  }, [open])
  useEffect(() => { content.current?.scrollTo({ top: 0 }) }, [active.id])
  useEffect(() => {
    if (!locate || locate.id !== active.id) return
    const location = Array.from(content.current?.querySelectorAll<HTMLElement>('.settings-inner:not([hidden]) .settings-row') ?? [])
      .find((row) => row.textContent?.toLowerCase().includes(locate.query))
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
                    setSettingsOpen(true, section.id)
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
        </nav>
        {matches.length === 0 && <p className="settings-note" role="status">{getLocale() === 'zh-CN' ? '没有匹配的设置' : 'No matching settings'}</p>}
        {version && <footer className="settings-version">
          <span>{import.meta.env.VITE_CURIA_LOCAL_CANDIDATE === 'true' ? t('SettingsPage.localCandidate') : t('SettingsPage.installed')}</span>
          <CopyButton text={version} label={t('SettingsPage.copyVersion')}>Curia {version}</CopyButton>
          <a href="https://github.com/Lisa521520/Curia/releases" target="_blank" rel="noopener noreferrer">{t('SettingsPage.publishedVersions')}</a>
        </footer>}
      </aside>

      <main className="settings-content" ref={content}>
        <div className="titlebar-drag" aria-hidden="true" />
        {SECTIONS.filter((section) => section.id === active.id || visited.includes(section.id)).map((section) => (
        <div key={section.id} className="settings-inner" data-section={section.id} data-settings-hidden={section.id !== active.id} hidden={section.id !== active.id} inert={section.id !== active.id}>
          <section aria-labelledby={`settings-${section.id}`}>
            <header className="settings-section-header">
              <h2 id={`settings-${section.id}`}>{section.title}</h2>
            </header>
            <section.Body />
          </section>
        </div>
        ))}
      </main>
    </div>
  )
}
