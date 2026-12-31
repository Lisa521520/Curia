// Modified for Curia; see MODIFICATIONS.md.
import { getLocale, t } from '../i18n'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { AGENT_KINDS, DEFAULT_ACCOUNT, accountUsage, accountsSupported, activeAccount, agentDescriptor, type AccountKey, type AgentAccount, type AgentKind } from '@antumi/protocol'
import { activateAccount, addAccount, showError, signInLink, useSignInLinkSupported, removeAccount, renameAccount, setAccountAutoSwitch, setAccountKey, setSettingsOpen, signInAccount, useAccountKeysSupported, useCore, refreshEnvironment } from '../core-store'
import { accountName, accountsOf } from '../agent-accounts'
import { filesHere } from '../desktop-bridge'
import { agentLabel, humanizeRpcError } from '../labels'
import { SettingsQuotaReadout } from './SettingsQuotaReadout'
import { accountDetail } from './AccountPicker'
import { SettingsEmptyState } from './SettingsEmptyState'
import { FIRST_LOOK_MS, SEARCH_MS, START as POLL_START, WATCH_MS, afterLook, type PollState } from './sign-in-link-poll'
import { ContextMenu, type MenuPoint } from './ContextMenu'
import { AgentIcon, MoreIcon, PersonIcon } from './icons'
import { SettingsGroup, SettingsRow, Toggle } from './SettingsControls'
import { ChatPicker } from './ChatPicker'
import './agents-account-settings.css'

function UsageSummary({ account }: { account: AgentAccount }) {
  const usage = useCore((s) => accountUsage(s.accountUsage, account.agent, account.id))
  // An agent whose usage core never reads (CodeBuddy's) has nothing to wait for.
  const read = useCore((s) => s.accountUsage.some((each) => each.agent === account.agent))
  if (!account.signedIn || (!usage && !read)) return null
  return <SettingsQuotaReadout usage={usage} />
}

// An API key and the edition it is for, with a name when adding: the key is sent once and never shown again.
function KeyForm({ agent, withLabel, edition: initial, submit, onCancel }: {
  agent: AgentKind
  withLabel: boolean
  edition?: string | null
  submit: (label: string | null, key: AccountKey) => Promise<boolean>
  onCancel: () => void
}) {
  const editions = agentDescriptor(agent, getLocale()).accountKeys?.editions ?? []
  const [label, setLabel] = useState('')
  const [edition, setEdition] = useState(initial ?? editions[0]?.id ?? '')
  const [apiKey, setApiKey] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!apiKey.trim() || !edition || busy) return
    setBusy(true)
    try {
      if (await submit(label.trim() || null, { apiKey: apiKey.trim(), edition })) onCancel()
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="account-form account-key-form" onSubmit={(event) => void save(event)}>
      {withLabel && <label className="account-form-field"><span>{t('AgentAccounts.optionalName')}</span><input className="input" autoFocus value={label} maxLength={60} placeholder={t('AgentAccounts.namePlaceholder')} onChange={(event) => setLabel(event.target.value)} /></label>}
      <div className="account-form-field"><span>{t('AgentAccounts.edition')}</span><ChatPicker label={t('AgentAccounts.edition')} value={edition} placeholder="" placement="below"
        options={editions.map((each) => ({ value: each.id, label: each.label }))} onChange={setEdition} /></div>
      <label className="account-form-field"><span>{t('AgentAccounts.apiKey')}</span><input className="input mono" type="password" autoComplete="new-password" spellCheck={false} aria-label={t('AgentAccounts.apiKey')} autoFocus={!withLabel} value={apiKey} onChange={(event) => setApiKey(event.target.value)} /></label>
      <div className="account-form-actions">
        <button type="button" className="button ghost" disabled={busy} onClick={onCancel}>{t('Common.cancel')}</button>
        <button type="submit" className="button primary" disabled={busy || !apiKey.trim()}>{withLabel ? t('AgentAccounts.addKey') : t('FileEditor.save')}</button>
      </div>
    </form>
  )
}

function AccountRow({ account, active }: { account: AgentAccount; active: boolean }) {
  const [renaming, setRenaming] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const [rekeying, setRekeying] = useState(false)
  const [busy, setBusy] = useState(false)
  const own = account.id === DEFAULT_ACCOUNT
  const keyed = Boolean(account.edition)
  const editing = renaming !== null || removing || rekeying
  // A key account signs in again by being given a key.
  const signIn = () => {
    if (keyed) {
      setRekeying(true)
      setRenaming(null)
      setRemoving(false)
    } else void act(() => signInAccount(account.agent, account.id))
  }
  const detail = [accountDetail(account), account.plan].filter(Boolean).join(' · ')
  const trigger = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState<MenuPoint | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const act = async (action: () => Promise<void>) => {
    setBusy(true)
    try { await action() } finally { setBusy(false) }
  }
  const rename = async (event: FormEvent) => {
    event.preventDefault()
    if (renaming === null || busy) return
    setBusy(true)
    try {
      if (await renameAccount(account.agent, account.id, renaming.trim() || null)) setRenaming(null)
    } finally {
      setBusy(false)
    }
  }
  return (
    <article className="account-entry">
      <div className="account-entry-main">
        <div className="settings-row-text">
          <div className="agent-row-head">
            <span className="settings-row-label">{accountName(account)}</span>
            {active && <span className="agent-row-pill">{t('AgentAccounts.active')}</span>}
            <span className="environment-pill" data-level={account.signedIn ? 'ok' : 'warning'}>{account.signedIn ? t('InstalledAgentsSettings.signedIn') : t('InstalledAgentsSettings.notSignedIn')}</span>
          </div>
          {detail ? <p className="settings-row-description">{detail}</p> : null}
          {account.unsharedConfig?.length ? <p className="settings-row-description" role="status">{t('AgentAccounts.unsharedConfig', { files: account.unsharedConfig.join(', ') })}</p> : null}

        </div>
        <div className="account-entry-actions">
          {!account.signedIn ? <button type="button" className="button" disabled={busy || editing} onClick={signIn}>{keyed ? t('AgentAccounts.changeKey') : t('AgentAccounts.signIn')}</button>
            : !active && <button type="button" className="button" disabled={busy || editing} onClick={() => void act(() => activateAccount(account.agent, account.id))}>{t('AgentAccounts.makeActive')}</button>}
          <button type="button" className="icon-button" ref={trigger} disabled={busy || editing} aria-label={t('SettingsPage.manageNamedAccount', { name: accountName(account) })} aria-haspopup="menu" aria-expanded={menu !== null} onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            setMenu(menu ? null : { x: box.right, y: box.bottom + 4 })
          }}><MoreIcon /></button>
          {menu && <ContextMenu at={menu} align="end" trigger={trigger.current} label={t('SettingsPage.manageNamedAccount', { name: accountName(account) })} onClose={closeMenu}>
            {account.signedIn && <button type="button" role="menuitem" className="menu-item" onClick={() => { closeMenu(); signIn() }}>{keyed ? t('AgentAccounts.changeKey') : t('AgentAccounts.signInAgain')}</button>}
            <button type="button" role="menuitem" className="menu-item" onClick={() => { closeMenu(); setRekeying(false); setRemoving(false); setRenaming(account.label ?? '') }}>{t('AgentAccounts.rename')}</button>
            {!own && <button type="button" role="menuitem" className="menu-item" onClick={() => { closeMenu(); setRekeying(false); setRenaming(null); setRemoving(true) }}>{t('Common.delete')}</button>}
          </ContextMenu>}
        </div>
      </div>
      <UsageSummary account={account} />
      {rekeying && <KeyForm agent={account.agent} withLabel={false} edition={account.edition} submit={(_label, key) => setAccountKey(account.agent, account.id, key)} onCancel={() => setRekeying(false)} />}
      {renaming !== null && (
        <form className="account-form" onSubmit={(event) => void rename(event)}>
          <label className="account-form-field"><span>{t('AgentAccounts.optionalName')}</span>
            <input className="input" autoFocus value={renaming} maxLength={60} placeholder={t('AgentAccounts.namePlaceholder')} onChange={(event) => setRenaming(event.target.value)} /></label>
          <div className="account-form-actions">
            <button type="button" className="button ghost" disabled={busy} onClick={() => setRenaming(null)}>{t('Common.cancel')}</button>
            <button type="submit" className="button primary" disabled={busy}>{t('FileEditor.save')}</button>
          </div>
        </form>
      )}
      {removing && <div className="account-remove-confirm">
        <p>{t('AgentAccounts.removeWarning')}</p>
        <button type="button" className="button ghost" disabled={busy} onClick={() => setRemoving(false)}>{t('Common.cancel')}</button>
        <button type="button" className="button danger" disabled={busy} onClick={() => void act(() => removeAccount(account.agent, account.id))}>{t('Common.confirmDeletion')}</button>
      </div>}
    </article>
  )
}

// Adding one signs it in right away: with an API key where the agent takes them, else in the
// terminal panel, which opens on it.
function AddAccount({ agent }: { agent: AgentKind }) {
  const keys = agentDescriptor(agent, getLocale()).accountKeys
  const keysSupported = useAccountKeysSupported()
  const [adding, setAdding] = useState(false)
  if (keys && keysSupported) {
    return adding
      ? <KeyForm agent={agent} withLabel submit={async (label, key) => (await addAccount(agent, label, key)) !== null} onCancel={() => setAdding(false)} />
      : <div className="chat-command-actions account-add"><button type="button" className="button" title={keys.hint} onClick={() => setAdding(true)}>{t('AgentAccounts.add', { value1: agentLabel(agent) })}</button></div>
  }
  // An older core adds none of an agent that takes only keys.
  if (keys?.only) return null
  return <TerminalAccount agent={agent} />
}

// The sign-in's web address as buttons, while the sign-in runs: the terminal prints it, but wrapped at its
// width and not to be clicked, so it is read from what was printed and offered here, to open or to copy (to
// open in a private window, since the browser's own window signs in the account it already holds). The same
// on every system: the browser is the system's own, and the copy goes to the system clipboard.
function SignInLink({ agent, id, onGone }: { agent: AgentKind; id: string; onGone: () => void }) {
  const supported = useSignInLinkSupported()
  const [url, setUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  // The rule for when to look again and when the buttons go is sign-in-link-poll.ts's.
  useEffect(() => {
    if (!supported) return
    let stopped = false
    let state: PollState = POLL_START
    let timer = setTimeout(() => void look(), FIRST_LOOK_MS)
    async function look() {
      const found = await signInLink(agent, id)
      if (stopped) return
      const step = afterLook(state, found)
      state = step.state
      setUrl(state.url)
      if (step.next === 'stop') { onGone(); return }
      timer = setTimeout(() => void look(), step.next === 'wait-long' ? WATCH_MS : SEARCH_MS)
    }
    return () => { stopped = true; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supported, agent, id])
  if (!supported || !url) return null
  return (
    <div className="account-sign-in-link">
      <a className="button" href={url} target="_blank" rel="noreferrer">{t('AgentAccounts.openSignInLink')}</a>
      <button type="button" className="button ghost" onClick={() => void navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) }, () => showError(t('fileActions.copyFailedTryAgain')))}>
        {copied ? t('AgentAccounts.signInLinkCopied') : t('AgentAccounts.copySignInLink')}
      </button>
    </div>
  )
}

// What the account is called where it is signed in to, in a browser: the service, not the command-line tool
// (TRAE CLI's accounts are TRAE accounts).
function accountServiceName(agent: AgentKind): string {
  return agentLabel(agent).replace(/\s+CLI$/i, '')
}

function TerminalAccount({ agent }: { agent: AgentKind }) {
  // An agent with several sites to sign in at (TRAE's China and international ones) asks which; the
  // first is the default. A core that does not know sites ignores the choice.
  const sites = agentDescriptor(agent, getLocale()).accountSites ?? []
  const [site, setSite] = useState(sites[0]?.id ?? '')
  const [label, setLabel] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [started, setStarted] = useState(false)
  // The account whose sign-in is running, whose address is offered as buttons.
  const [signingIn, setSigningIn] = useState<string | null>(null)
  const add = async (event: FormEvent) => {
    event.preventDefault()
    if (label === null || busy) return
    setBusy(true)
    try {
      const added = await addAccount(agent, label.trim() || null, undefined, site || undefined)
      if (!added) return
      setSigningIn(added.signingIn ? added.id : null)
      setStarted(added.signingIn)
      setLabel(null)
    } finally {
      setBusy(false)
    }
  }
  if (label === null) {
    return (
      <div className="chat-command-actions account-add">
        {started && <span className="settings-note">{t('AgentAccounts.signInHint')}</span>}
        {signingIn && <SignInLink agent={agent} id={signingIn} onGone={() => setSigningIn(null)} />}
        <button type="button" className="button" onClick={() => setLabel('')}>{t('AgentAccounts.add', { value1: agentLabel(agent) })}</button>
      </div>
    )
  }
  return (
    <form className="account-form account-add-form" onSubmit={(event) => void add(event)}>
      {sites.length > 1 && (
        <div className="account-form-field"><span>{t('AgentAccounts.site')}</span><ChatPicker label={t('AgentAccounts.site')} value={site} placeholder="" placement="below"
          options={sites.map((each) => ({ value: each.id, label: each.label }))} onChange={setSite} /></div>
      )}
      <label className="account-form-field"><span>{t('AgentAccounts.optionalName')}</span><input className="input" autoFocus value={label} maxLength={60} placeholder={t('AgentAccounts.namePlaceholder')} onChange={(event) => setLabel(event.target.value)} /></label>
      <div className="account-form-actions">
        <button type="button" className="button ghost" disabled={busy} onClick={() => setLabel(null)}>{t('Common.cancel')}</button>
        <button type="submit" className="button primary" disabled={busy}>{t('AgentAccounts.addAndSignIn')}</button>
      </div>
      {sites.length > 0 && <p className="settings-note account-add-note">{t('AgentAccounts.freshBrowserHint', { value1: accountServiceName(agent) })}</p>}
    </form>
  )
}

// Each agent's accounts, the one its next process starts on, and whether a usage limit moves it on.
export function AgentAccountSettings() {
  const connected = useCore((s) => s.connection === 'connected')
  const accounts = useCore((s) => s.accounts)
  const environment = useCore((s) => s.environment)
  const environmentSettled = useCore((s) => s.environmentSettled)
  const environmentError = useCore((s) => s.environmentError)
  const rpc = useCore((s) => s.rpc)
  const [checking, setChecking] = useState(false)
  // A scan that failed, or settled without an environment, is an answer of its own. A core that
  // cannot scan keeps the old waiting behavior, and a cached environment stays usable.
  const scansEnvironment = rpc ? rpc.features.includes('environment') : true
  const environmentFailed = environment === null && scansEnvironment && (environmentSettled || environmentError !== null)
  const recheck = async () => {
    if (checking) return
    setChecking(true)
    try { await refreshEnvironment() } finally { setChecking(false) }
  }
  if (!connected || !accounts) return <SettingsEmptyState icon={<PersonIcon />} title={connected ? t('SettingsPage.accountsLoading') : t('SettingsPage.accountsDisconnected')}>{connected ? t('SettingsPage.accountsLoadingHint') : t('Common.connectToCoreToView')}</SettingsEmptyState>
  if (environmentFailed) {
    return (
      <div className="account-settings">
        <div className="agent-list-note" role="alert">
          <p className="settings-row-description">{environmentError ? t('InstalledAgentsSettings.scanFailed', { reason: humanizeRpcError(environmentError) }) : t('ConversationDraft.agentsScanFailed')}</p>
          <div className="agent-install-actions">
            <button type="button" className="button" disabled={checking} onClick={() => void recheck()}>{t(checking ? 'InstalledAgentsSettings.scanning' : 'InstalledAgentsSettings.scanAgain')}</button>
          </div>
        </div>
      </div>
    )
  }
  if (!environment) return <SettingsEmptyState icon={<PersonIcon />} title={t('SettingsPage.accountsLoading')}>{t('SettingsPage.accountsLoadingHint')}</SettingsEmptyState>
  // Core supplies a default account even without a CLI; its account list also bounds older cores' support.
  const agents = AGENT_KINDS.filter((agent) => accountsSupported(agent)
    && environment.checks.some((check) => check.tool === agent && check.status !== 'missing')
    && accounts.accounts.some((account) => account.agent === agent))
  // Where accounts sign in, which on a machine this one has no path to (a server) is not this
  // computer: said before there are any too.
  const serverNote = !filesHere() ? <p className="settings-note">{t('AgentAccounts.onServer')}</p> : null
  if (!agents.length) return <>{serverNote}<SettingsEmptyState icon={<PersonIcon />} title={t('SettingsPage.noAccountAgents')} actions={<button type="button" className="button" onClick={() => setSettingsOpen(true, 'agents')}>{t('SettingsPage.viewAgents')}</button>}>{t('SettingsPage.noAccountAgentsHint')}</SettingsEmptyState></>
  return (
    <div className="account-settings">
      {serverNote}
      <SettingsGroup>
        <SettingsRow
          label={t('AgentAccounts.autoSwitch')}
          description={t('AgentAccounts.autoSwitchDescription')}
          control={(labelId) => <Toggle labelId={labelId} checked={accounts.autoSwitch} onChange={(next) => void setAccountAutoSwitch(next)} />}
        />
      </SettingsGroup>
      {agents.map((agent) => {
        const own = accountsOf(accounts, agent)
        const active = activeAccount(accounts, agent)
        return <section key={agent} className="account-agent-group" aria-label={agentLabel(agent)}>
          <header className="account-agent-heading">
            <h3><AgentIcon agent={agent} />{agentLabel(agent)}</h3>
            <AddAccount agent={agent} />
          </header>
          <div className="settings-card">
            {own.length ? own.sort((a, b) => Number(b.id === active) - Number(a.id === active)).map((account) => <AccountRow key={account.id} account={account} active={active === account.id} />)
              : <p className="settings-quota-note account-empty">{t('SettingsPage.accountEmptyHint')}</p>}
          </div>
        </section>
      })}
    </div>
  )
}
