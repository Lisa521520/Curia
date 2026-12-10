import { useEffect, useRef, useState, type ReactElement } from 'react'
import type { BrowserSite } from '@antumi/protocol'
import packageJson from '../../../../package.json'
import { localized, t, useLocale } from '../i18n'
import { perform, setChatSettings, setSettingsOpen, useCore } from '../core-store'
import { usePreferences } from '../preferences'
import { detectedAgents } from '../installed-agents'
import { agentLabel, agoText } from '../labels'
import { ArrowLeftIcon, BellIcon, CloudIcon, ContrastIcon, LockIcon, PersonIcon, ProxyIcon, PulseIcon, RobotIcon } from './icons'
import { InstalledAgentsSettings } from './InstalledAgentsSettings'
import { ModelProviderSettings } from './ModelProviderSettings'
import { AgentAccountSettings } from './AgentAccountSettings'
import { AgentProxySettings } from './AgentProxySettings'
import { CopyButton } from './CopyButton'
import { checkStatusText, GIT_INSTALL_HINT } from '../environment-text'
import { SettingsGroup, SettingsRow, Stepper, Toggle } from './SettingsControls'
import { useOccludesBrowser } from '../browser-occlusion'
import { SettingsUpdateCount } from './SettingsUpdateCount'
import { LiteAppearanceSettings, useAppearanceDescription } from './LiteAppearanceSettings'
import { SessionBellSettings } from './SessionBellSettings'
import { ComposerPredictionSetting } from './ComposerPredictionSetting'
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
  // Turned off still counts: its limit holds once it is back on.
  const found = detectedAgents(useCore((s) => s.environment))
  const [perAgentOpen, setPerAgentOpen] = useState(false)
  const concurrency = chatSettings?.agentConcurrency
  return (
    <>
      <ComposerPredictionSetting />
      {chatSettings?.maxConcurrentAgents !== undefined && (
        <SettingsRow
          label={t('SettingsPage.maximumConcurrentAgents')}
          description={t('SettingsPage.atTheLimitNewConversationsMustWaitAnd')}
          control={(labelId) => (
            <Stepper labelId={labelId} value={chatSettings.maxConcurrentAgents ?? 20} min={1} max={50} unit={t('SettingsPage.items')} onChange={(maxConcurrentAgents) => void setChatSettings({ maxConcurrentAgents })} />
          )}
        />
      )}
      {/* One row per agent makes a long page; folded, the current limits still read at a glance. */}
      {concurrency && found.length > 0 && (
        <SettingsRow
          label={t('SettingsPage.perAgentLimits')}
          description={found.map((agent) => `${agentLabel(agent)} ${concurrency[agent] ?? 6}`).join(' · ')}
          control={() => (
            <button type="button" className="button ghost" aria-expanded={perAgentOpen} onClick={() => setPerAgentOpen(!perAgentOpen)}>
              {t(perAgentOpen ? 'ChatPlan.collapse' : 'SettingsPage.adjust')}
            </button>
          )}
        />
      )}
      {concurrency && perAgentOpen && found.map((agent) => (
        <SettingsRow
          key={agent}
          label={t('SettingsPage.concurrency', { value1: agentLabel(agent) })}
          control={(labelId) => (
            <Stepper labelId={labelId} value={concurrency[agent] ?? 6} min={1} max={50} unit={t('SettingsPage.items')} onChange={(count) => void setChatSettings({ agentConcurrency: { [agent]: count } })} />
          )}
        />
      ))}
    </>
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
  return (
    <>
      <SettingsGroup title={t('ChatCodeRun.run')} icon={<PulseIcon />}><RunSettings /></SettingsGroup>
      <SettingsGroup title={t('SettingsPage.permissions')} icon={<LockIcon />}><PermissionSettings /><AlwaysAllowedSites /></SettingsGroup>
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
    <>
      <SettingsRow
        label={t('SettingsPage.alwaysAllowedSites')}
        description={t('SettingsPage.alwaysAllowedSitesDescription')}
        control={() => sites?.length === 0 ? <span className="muted">{t('SettingsPage.noAlwaysAllowedSites')}</span> : null}
      />
      {sites?.map((site) => (
        <SettingsRow
          key={site.host}
          label={site.host}
          description={t('SettingsPage.siteAllowedAgo', { ago: agoText(site.allowedAt) })}
          control={() => <button type="button" className="button small" onClick={() => void forget(site.host)}>{t('SettingsPage.removeSite')}</button>}
        />
      ))}
    </>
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

type Section = {
  id: string
  title: string
  group: 'app' | 'integrations' | 'permissions'
  Icon: () => ReactElement
  Body: () => ReactElement
}

const SECTIONS: readonly Section[] = localized(() => ([
  { id: 'appearance', title: t('SettingsPage.appearance'), group: 'app', Icon: ContrastIcon, Body: LiteAppearanceSettings },
  { id: 'session-bell', title: t('SessionBell.title'), group: 'app', Icon: BellIcon, Body: SessionBellSettings },
  { id: 'model-providers', title: t('SettingsPage.modelProviders'), group: 'integrations', Icon: CloudIcon, Body: ModelProviderSettings },
  { id: 'agents', title: t('SettingsPage.localAgents'), group: 'integrations', Icon: RobotIcon, Body: AgentSettings },
  { id: 'accounts', title: t('AgentAccounts.title'), group: 'integrations', Icon: PersonIcon, Body: AgentAccountSettings },
  { id: 'agent-proxy', title: t('AgentProxy.title'), group: 'integrations', Icon: ProxyIcon, Body: AgentProxySettings },
  { id: 'permissions', title: t('SettingsPage.runAndPermissions'), group: 'permissions', Icon: PulseIcon, Body: RunPermissionSettings }
]))

export function SettingsPage() {
  useOccludesBrowser()
  useLocale((state) => state.locale)
  const appearanceDescription = useAppearanceDescription()
  const sidebarWidth = usePreferences((p) => p.sidebarWidth)
  const content = useRef<HTMLElement>(null)
  const requestedId = useCore((state) => state.settingsSection)
  const activeId = requestedId === 'run' ? 'permissions' : requestedId === 'about' ? 'agents' : requestedId
  const active = SECTIONS.find((section) => section.id === activeId) ?? SECTIONS.find((section) => section.id === 'model-providers') ?? SECTIONS[0]!
  useEffect(() => { content.current?.scrollTo({ top: 0 }) }, [active.id])

  return (
    <div className="settings">
      <aside className="settings-nav" aria-label={t('SettingsPage.settingsCategories')} style={{ '--sidebar-width': `${sidebarWidth}px` }}>
        <div className="settings-nav-top">
          <h1>{t('StatusBar.settings')}</h1>
          <button type="button" className="settings-back" aria-label={t('SettingsPage.backLabel')} title={t('SettingsPage.backLabel')} onClick={() => setSettingsOpen(false)}><ArrowLeftIcon /></button>
        </div>
        <nav className="settings-groups">
          {([
            ['app', t('SettingsPage.groupApp')],
            ['integrations', t('SettingsPage.groupIntegrations')],
            ['permissions', t('SettingsPage.groupPermissions')]
          ] as const).map(([group, label]) => (
            <div className="settings-nav-group" key={group}>
              <div className="settings-nav-group-label">{label}</div>
              {SECTIONS.filter((section) => section.group === group).map((section) => (
                <button
                  key={section.id}
                  type="button"
                  className="settings-nav-item"
                  aria-current={section.id === active.id ? 'page' : undefined}
                  onClick={() => useCore.setState({ settingsSection: section.id })}
                >
                  <section.Icon />
                  {section.title}
                  {section.id === 'agents' && <SettingsUpdateCount section={section.id} />}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <footer className="settings-nav-footer"><span>{packageJson.productName}</span><span>v{packageJson.version}</span></footer>
      </aside>

      <main className="settings-content" ref={content}>
        <div className="titlebar-drag" aria-hidden="true" />
        <div key={active.id} className="settings-inner" data-section={active.id}>
          <section aria-labelledby={`settings-${active.id}`}>
            <header className="settings-section-header">
              <h2 id={`settings-${active.id}`}>{active.title}</h2>
              {active.id === 'appearance' && <p>{appearanceDescription}</p>}
            </header>
            <active.Body />
          </section>
        </div>
      </main>
    </div>
  )
}
