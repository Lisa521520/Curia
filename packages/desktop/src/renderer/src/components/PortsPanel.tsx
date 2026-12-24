// Modified for Curia; see MODIFICATIONS.md.
import { t, tr } from '../i18n'
import { agentLabel } from '../labels'
import { useCallback, useEffect, useState } from 'react'
import type { ListeningPort } from '@antumi/protocol'
import { setPortsMaximized, showTerminal, togglePortsPanel, useCore } from '../core-store'
import { openPort, portGroups, portKey, portUrl, refreshPortsNow, stopPort, usePorts } from '../port-state'
import { ChatPicker } from './ChatPicker'
import { CopyButton } from './CopyButton'
import { Popover } from './Popover'
import { focusPanelToggle } from '../panel-focus'
import { AgentIcon, CloseIcon, GlobeIcon, MaximizeIcon, PortsIcon, RestoreIcon, TerminalIcon } from './icons'
import './ports-panel.css'

function PortRow({ port }: { port: ListeningPort }) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const browserSupported = useCore((s) => s.rpc?.features.includes('browser') ?? false)
  const connected = useCore((s) => s.connection === 'connected')
  const processName = port.command.split(/[\\/]/).at(-1) ?? port.command
  const terminalExists = useCore((s) => s.terminals.some((each) => each.id === port.terminalId))
  const hasTerminal = Boolean(port.terminalId && terminalExists)
  // Stable, as Popover re-binds its outside-click listener whenever onClose changes.
  const closeConfirm = useCallback(() => setConfirm(false), [])
  const stop = async () => {
    setBusy(true)
    try {
      if (await stopPort(port)) {
        setConfirm(false)
        // The stopped row (and the button that had focus) goes away; keep the keyboard in the
        // panel instead of letting focus fall back to the page body.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const panel = document.querySelector('.ports-panel')
          if (!panel || panel.contains(document.activeElement)) return
          const next = panel.querySelector<HTMLElement>('.port-row .port-stop:not(:disabled), .port-row .port-actions button:not(:disabled), .ports-toolbar button:not(:disabled), .ports-panel-header button:not(:disabled)')
          next?.focus()
        }))
      }
    } finally { setBusy(false) }
  }
  return (
    <div className="port-row">
      <div className="port-row-title"><span className="port-listening-dot" aria-hidden="true" /><span className="port-number">{port.port}</span><span>{port.label ?? processName}</span><span className="port-state">{t('PortsPanel.listening')}</span></div>
      <div className="port-process" data-tooltip={port.command}>{portUrl(port).replace(/\/$/, '')} · PID {port.pid} · {processName}</div>
      <div className="port-actions">
        {browserSupported && <button type="button" className="link-button" disabled={busy || !connected} onClick={() => void openPort(port)}>{tr('PortsPanel.openPage', { value1: <GlobeIcon /> })}</button>}
        <CopyButton text={portUrl(port)} label={t('PortsPanel.copyAddress')} />
        {port.terminalId && <button type="button" className="link-button" disabled={busy || !terminalExists} onClick={() => port.terminalId && showTerminal(port.terminalId)}>{tr('PortsPanel.terminal', { value1: <TerminalIcon /> })}</button>}
        <span className="menu-anchor">
          <button type="button" className="link-button port-stop" aria-haspopup="dialog" aria-expanded={confirm} disabled={busy || !connected || !port.canStop} data-tooltip={!port.canStop ? t('PortsPanel.thisIsAnAgentProcessAndCannotBe') : undefined} onClick={() => setConfirm(!confirm)}>{busy ? t('ConversationChat.stopping') : t('DiscussionView.stop')}</button>
          {confirm && <Popover label={t('PortsPanel.stopServiceOnPort', { value1: port.port })} onClose={closeConfirm} side="above"><div className="port-confirm"><span>{tr('PortsPanel.stop', { value1: port.label ?? t('PortsPanel.service'), value2: port.port })}</span>{hasTerminal && <span className="muted">{t('PortsPanel.theTerminalTabWillBeKept')}</span>}<div><button type="button" className="button ghost small" disabled={busy} onClick={closeConfirm}>{t('Common.cancel')}</button><button type="button" className="button danger small" disabled={busy} onClick={() => void stop()}>{t('PortsPanel.stopService')}</button></div></div></Popover>}
        </span>
      </div>
    </div>
  )
}

export function PortsPanel() {
  const { list, loading } = usePorts()
  const tasks = useCore((s) => s.tasks)
  const conversations = useCore((s) => s.conversations)
  const terminals = useCore((s) => s.terminals)
  const section = useCore((s) => s.section)
  const selectedTask = useCore((s) => s.selectedId)
  const selectedConversation = useCore((s) => s.selectedConversationId)
  const rpc = useCore((s) => s.rpc)
  const supported = rpc?.features.includes('ports') ?? false
  const maximized = useCore((s) => s.portsMaximized)
  const [scope, setScope] = useState('all')
  // Only conversations and tasks have a "current" one; on squads, discussions or plugin pages the
  // last visited conversation is not current, so the scope falls back to everything.
  const current = section === 'tasks' ? selectedTask : section === 'conversations' ? selectedConversation : null
  useEffect(() => { if (!current) setScope('all') }, [current])
  const ports = list.ports.filter((port) => scope === 'all' || (section === 'tasks' ? port.taskId === selectedTask : port.conversationId === selectedConversation))
  const groups = portGroups(ports, tasks, conversations, terminals)
  const shown = scope === 'all' ? list.ports.length : ports.length
  const scopedEmpty = scope === 'current' && !loading && list.ports.length > 0 && ports.length === 0
  return (
    <aside className="side-panel ports-panel" aria-label={t('PortsPanel.ports')} data-maximized={maximized || undefined}>
      <header className="terminal-panel-header ports-panel-header"><h2 className="port-panel-title">{tr('PortsPanel.port', { value1: <PortsIcon />, value2: <span className="count">{shown}</span> })}</h2><button type="button" className="tool-button" aria-label={maximized ? t('BrowserSidePanel.restore') : t('BrowserSidePanel.maximize')} data-tooltip={maximized ? t('BrowserSidePanel.restore') : t('BrowserSidePanel.maximize')} onClick={() => setPortsMaximized(!maximized)}>{maximized ? <RestoreIcon /> : <MaximizeIcon />}</button><button type="button" className="tool-button" aria-label={t('PortsPanel.hidePorts')} data-tooltip={t('PortsPanel.hidePorts')} onClick={() => { togglePortsPanel(); focusPanelToggle('ports') }}><CloseIcon /></button></header>
      <div className="ports-panel-body"><div className="ports-toolbar"><ChatPicker label={t('PortsPanel.portScope')} placement="below" value={scope} placeholder={t('PortsPanel.allTasksAndConversations')} onChange={setScope} options={[{ value: 'all', label: t('PortsPanel.allTasksAndConversations') }, { value: 'current', label: section === 'tasks' ? t('PortsPanel.currentTask') : t('PortsPanel.currentConversation'), disabled: !current }]} />{loading && supported && <span className="muted">{t('PortsPanel.discovering')}</span>}</div>
        {!rpc ? <p className="inspector-empty muted">{t('PortsPanel.notConnected')}</p>
          : !supported ? <p className="inspector-empty muted">{t('PortsPanel.unsupported')}</p>
            : <>{list.problem && <p className="port-problem" role="alert">{list.problem}<button type="button" className="link-button" disabled={loading} onClick={() => void refreshPortsNow()}>{t('Common.retry')}</button></p>}
              {groups.length === 0
                ? !list.problem && <><p className="inspector-empty muted">{loading ? t('PortsPanel.findingListeningPorts') : scopedEmpty ? t('PortsPanel.noPortsInScope') : t('PortsPanel.noListeningPortsFoundStartADevelopmentService')}</p>{scopedEmpty && <button type="button" className="link-button ports-show-all" onClick={() => setScope('all')}>{t('PortsPanel.showAllPorts')}</button>}</>
                : groups.map((group) => <section key={group.id} className="port-group"><div className="port-group-title"><span>{group.title}</span>{group.conversation && <span className="port-owner"><AgentIcon agent={group.conversation.agent} />{agentLabel(group.conversation.agent)}</span>}</div>{group.ports.map((port) => <PortRow key={portKey(port)} port={port} />)}</section>)}</>
            }
      </div>
    </aside>
  )
}
