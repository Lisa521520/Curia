// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { PairingQrCode } from './PairingQrCode'
import { SlidingSegments } from './SlidingSegments'
import { WechatRemoteSettings } from './WechatRemoteSettings'
import {
  MOBILE_BRIDGE_DEFAULT_PORT, MOBILE_DEFAULT_PORT, MOBILE_EXTRA_HOSTS_MAX, MOBILE_RELAY_DEFAULT_PORT, MobileBridgeAddress, MobileExtraHost, PROJECT_GITHUB_URL,
  type MobileAccess, type MobileBridge, type MobileDevice, type MobilePairing, type MobileRelay, type MobileRelaySetup, type MobileStatus, type RpcConnection
} from '@antumi/protocol'
import { askConfirm } from '../confirm-dialog'
import { perform, rpcErrorMessage, useCore } from '../core-store'
import { t } from '../i18n'
import { agoText } from '../labels'
import { CopyButton } from './CopyButton'
import { Segmented, SettingsGroup, SettingsRow, Toggle } from './SettingsControls'

// 设置 → 手机 (docs/MOBILE.md): connection methods, with device pairing shared by Antumi Mobile.

export function useMobileSupported(): boolean {
  return useCore((s) => s.rpc?.features.some((feature) => feature === 'mobile' || feature === 'wechat-remote') ?? false)
}

export type MobileStatusState =
  | { phase: 'loading' }
  | { phase: 'failed'; error: string }
  | { phase: 'ready'; status: MobileStatus }

const MOBILE_STATUS_LOADING: MobileStatusState = { phase: 'loading' }

// A failed read is an answer of its own: the phone page says what failed and offers a retry instead
// of keeping the loading line for as long as the page stays mounted.
export async function readMobileStatus(rpc: RpcConnection): Promise<MobileStatusState> {
  try {
    return { phase: 'ready', status: await rpc.call('mobile.status', {}) }
  } catch (error) {
    return { phase: 'failed', error: rpcErrorMessage(error) }
  }
}

// One attempt at reading the status: the answer settles it unless a change was announced first,
// which is authoritative whether the read had failed or was still on its way.
export function followMobileStatus(rpc: RpcConnection, onChange: (state: MobileStatusState) => void): () => void {
  let live = true
  let changed = false
  const off = rpc.on('mobile.changed', ({ status }) => {
    if (!live) return
    changed = true
    onChange({ phase: 'ready', status })
  })
  void readMobileStatus(rpc).then((next) => { if (live && !changed) onChange(next) })
  return () => {
    live = false
    off()
  }
}

function useMobileStatus(supported: boolean) {
  const rpc = useCore((s) => s.rpc)
  const [state, setState] = useState<MobileStatusState>(MOBILE_STATUS_LOADING)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!rpc || !supported) return
    // A new connection or a retry starts from loading again; an old answer must not land on it.
    setState(MOBILE_STATUS_LOADING)
    return followMobileStatus(rpc, setState)
  }, [rpc, supported, attempt])
  const retry = () => {
    setState(MOBILE_STATUS_LOADING)
    setAttempt((count) => count + 1)
  }
  const update = (status: MobileStatus | null) => { if (status) setState({ phase: 'ready', status }) }
  return { state, retry, update }
}

function stateText(status: MobileStatus): string {
  if (status.state === 'running') return t('MobileSettings.running', { port: status.port })
  if (status.state === 'starting') return t('MobileSettings.starting')
  if (status.state === 'failed') return status.error === 'port-in-use' ? t('MobileSettings.portInUse', { port: status.port }) : t('MobileSettings.failed', { error: status.error ?? '' })
  return t('MobileSettings.off')
}

type ConnectionTab = {
  id: 'wifi' | 'tailscale' | 'wireguard' | 'bridge' | 'wechat'
  label: string
  panel: ReactNode
}

function MobileStatusFailure({ reason, onRetry }: { reason: string; onRetry: () => void }) {
  return (
    <div className="mobile-relay-step mobile-empty" role="alert">
      <p className="settings-row-description mobile-field-error">{t('MobileSettings.loadFailed', { reason })}</p>
      <div className="mobile-pairing-actions">
        <button type="button" className="button" onClick={onRetry}>{t('Common.retry')}</button>
      </div>
    </div>
  )
}

// The status is passed in, so the loading, failed and ready panels render the same on the server.
export function MobileSettingsView({ phones, wechat, state, onRetry, onStatus }: {
  phones: boolean
  wechat: boolean
  state: MobileStatusState
  onRetry: () => void
  onStatus: (status: MobileStatus | null) => void
}) {
  const [selected, setSelected] = useState<ConnectionTab['id']>('wifi')
  const id = useId()
  const status = state.phase === 'ready' ? state.status : null
  const waiting = state.phase === 'failed'
    ? <MobileStatusFailure reason={state.error} onRetry={onRetry} />
    : state.phase === 'loading' ? <p className="muted mobile-empty">{t('MobileSettings.loading')}</p> : null
  const tabs: ConnectionTab[] = []
  if (phones) {
    tabs.push(
      { id: 'wifi', label: t('MobileSettings.wifiTab'), panel: status ? <WifiRow status={status} /> : waiting },
      { id: 'tailscale', label: t('MobileSettings.tailscale'), panel: status ? <TailscaleRow status={status} /> : waiting }
    )
    if (status?.relay !== undefined) tabs.push({ id: 'wireguard', label: 'WireGuard', panel: <RelayRow relay={status.relay} onStatus={onStatus} /> })
    if (status?.bridge !== undefined) tabs.push({ id: 'bridge', label: t('MobileSettings.bridgeTab'), panel: <BridgeRow bridge={status.bridge} onStatus={onStatus} /> })
  }
  if (wechat) tabs.push({ id: 'wechat', label: t('WechatRemote.title'), panel: <WechatRemoteSettings /> })
  const active = tabs.find((tab) => tab.id === selected) ?? tabs[0]
  if (!active) return <p className="settings-subsection-note">{t('MobileSettings.loading')}</p>

  const onTabsKey = (event: KeyboardEvent<HTMLElement>) => {
    const index = tabs.indexOf(active)
    let next: number
    switch (event.key) {
      case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break
      case 'ArrowRight': next = (index + 1) % tabs.length; break
      case 'Home': next = 0; break
      case 'End': next = tabs.length - 1; break
      default: return
    }
    const tab = tabs[next]
    if (!tab) return
    event.preventDefault()
    setSelected(tab.id)
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return (
    <>
      <SettingsGroup title={t('MobileSettings.ways')}>
        <SlidingSegments className="segmented mobile-connection-tabs" selection={active.id} role="tablist" aria-label={t('MobileSettings.ways')} onKeyDown={onTabsKey}>
          {tabs.map((tab) => (
            <button key={tab.id} id={`${id}-tab-${tab.id}`} type="button" role="tab" data-segment-value={tab.id} aria-selected={tab === active}
              aria-controls={`${id}-panel-${tab.id}`} tabIndex={tab === active ? 0 : -1} onClick={() => setSelected(tab.id)}>
              {tab.label}
            </button>
          ))}
        </SlidingSegments>
        {tabs.map((tab) => (
          <div key={tab.id} id={`${id}-panel-${tab.id}`} role="tabpanel" aria-labelledby={`${id}-tab-${tab.id}`} hidden={tab !== active} tabIndex={0}>
            {tab.panel}
          </div>
        ))}
      </SettingsGroup>
      {phones && status && (
        <div className="mobile-app-settings" hidden={active.id === 'wechat'}>
          <AntumiMobileSettings status={status} onStatus={onStatus} />
        </div>
      )}
    </>
  )
}

export function MobileSettings() {
  const phones = useCore((s) => s.rpc?.features.includes('mobile') ?? false)
  const wechat = useCore((s) => s.rpc?.features.includes('wechat-remote') ?? false)
  const { state, retry, update } = useMobileStatus(phones)
  return <MobileSettingsView phones={phones} wechat={wechat} state={state} onRetry={retry} onStatus={update} />
}

function AntumiMobileSettings({ status, onStatus }: { status: MobileStatus; onStatus: (status: MobileStatus | null) => void }) {
  return (
    <>
      <SettingsGroup title={t('MobileSettings.app')}>
        <SettingsRow
          label={t('MobileSettings.allow')}
          control={(labelId) => <Toggle labelId={labelId} checked={status.enabled} onChange={(enabled) => void perform((rpc) => rpc.call('mobile.setEnabled', { enabled })).then(onStatus)} />}
        />
        {status.enabled && (
          <SettingsRow
            label={t('MobileSettings.state')}
            description={status.addresses.length > 0 ? t('MobileSettings.addresses', { addresses: status.addresses.join('、') }) : t('MobileSettings.noAddresses')}
            control={() => <span className={status.state === 'failed' ? 'mobile-state-failed' : 'muted'} role="status">{stateText(status)}</span>}
          />
        )}
        <PortRow status={status} onStatus={onStatus} />
        {status.extraHosts && <ExtraHostsRow saved={status.extraHosts} onStatus={onStatus} />}
        <SettingsRow
          label={t('MobileSettings.guide')}
          control={() => <button type="button" className="button" onClick={() => window.open(`${PROJECT_GITHUB_URL}/blob/main/docs/MOBILE.md`, '_blank', 'noopener,noreferrer')}>{t('MobileSettings.openGuide')}</button>}
        />
      </SettingsGroup>
      {status.enabled && (
        <SettingsGroup title={t('MobileSettings.devices')}>
          <SettingsRow
            label={t('MobileSettings.addPhone')}
            control={() => (
              <button type="button" className="button" disabled={status.state !== 'running'} onClick={() => void perform((rpc) => rpc.call('mobile.beginPairing', {}))}>
                {status.pairing ? t('MobileSettings.newCode') : t('MobileSettings.addPhone')}
              </button>
            )}
          />
          {status.pairing && <PairingPanel key={status.pairing.id} pairing={status.pairing} onStatus={onStatus} />}
          {status.devices.length === 0 && !status.pairing && <p className="settings-row-description mobile-empty">{t('MobileSettings.noDevices')}</p>}
          {status.devices.map((device) => <DeviceRow key={device.id} device={device} onStatus={onStatus} />)}
        </SettingsGroup>
      )}
      <SettingsGroup title={t('MobileSettings.push')}>
        <PushRow status={status} onStatus={onStatus} />
      </SettingsGroup>
      <SettingsGroup title={t('MobileSettings.download')}>
        <SettingsRow
          label={t('MobileSettings.android')}
          control={() => <a className="button" href={`${PROJECT_GITHUB_URL}/tree/main/packages/mobile`} target="_blank" rel="noreferrer">{t('MobileSettings.clientSource')}</a>}
        />
        <SettingsRow
          label={t('MobileSettings.harmony')}
          description={t('MobileSettings.harmonyBuildDescription')}
          control={() => <a className="button" href={`${PROJECT_GITHUB_URL}/tree/main/packages/harmony`} target="_blank" rel="noreferrer">{t('MobileSettings.clientSource')}</a>}
        />
      </SettingsGroup>
    </>
  )
}

function PortRow({ status, onStatus }: { status: MobileStatus; onStatus: (status: MobileStatus | null) => void }) {
  const [draft, setDraft] = useState(String(status.port))
  useEffect(() => setDraft(String(status.port)), [status.port])
  const value = Number(draft)
  const valid = Number.isInteger(value) && value >= 1024 && value <= 65535
  return (
    <SettingsRow
      label={t('MobileSettings.port')}
      description={t('MobileSettings.portDescription', { port: MOBILE_DEFAULT_PORT })}
      control={(labelId) => (
        <form className="mobile-inline-form" onSubmit={(event) => {
          event.preventDefault()
          if (valid && value !== status.port) void perform((rpc) => rpc.call('mobile.setPort', { port: value })).then(onStatus)
        }}>
          <input className="input mobile-port" aria-labelledby={labelId} inputMode="numeric" value={draft} onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))} />
          <button type="submit" className="button" disabled={!valid || value === status.port}>{t('MobileSettings.save')}</button>
        </form>
      )}
    />
  )
}

// Addresses of this machine's own networks: not Tailscale's, the relay's or ones the user added.
// 100.64/10 is left out too, being Tailscale's and other VPNs'.
function localAddresses(status: MobileStatus): string[] {
  const added = new Set([status.relay?.address, ...(status.extraHosts ?? [])])
  return status.addresses.filter((address) => !address.endsWith('.ts.net') && !added.has(address) && !/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(address))
}

function WifiRow({ status }: { status: MobileStatus }) {
  const local = localAddresses(status)
  return (
    <SettingsRow
      label={t('MobileSettings.wifi')}
      control={() => <span className="muted">{local.length > 0 ? local.join('、') : t('MobileSettings.wifiNone')}</span>}
    />
  )
}

function TailscaleRow({ status }: { status: MobileStatus }) {
  const name = status.addresses.find((address) => address.endsWith('.ts.net'))
  return (
    <SettingsRow
      label={t('MobileSettings.tailscale')}
      description={t('MobileSettings.tailscaleDescription')}
      control={() => name
        ? <span className="mobile-ready">{t('MobileSettings.tailscaleReady', { name })}</span>
        : <a className="button" href="https://tailscale.com/download" target="_blank" rel="noreferrer">{t('MobileSettings.tailscaleDownload')}</a>}
    />
  )
}

function relayStateText(relay: MobileRelay): string {
  if (relay.state === 'off') return t('MobileSettings.relayOff')
  if (relay.state === 'downloading') return t('MobileSettings.relayDownloading')
  if (relay.state === 'connected') return t('MobileSettings.relayConnected', { ago: relay.handshakeAt ? agoText(relay.handshakeAt) : '' })
  if (relay.state === 'waiting') return t('MobileSettings.relayWaiting', { port: relay.port })
  if (relay.error === 'unsupported-platform') return t('MobileSettings.relayUnsupported')
  if (relay.error === 'download-failed') return t('MobileSettings.relayDownloadFailed')
  return t('MobileSettings.relayExited', { error: relay.error ?? '' })
}

function RelayRow({ relay, onStatus }: { relay: MobileRelay | null; onStatus: (status: MobileStatus | null) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <SettingsRow
        label={t('MobileSettings.relay')}
        description={relay && !open
          ? <span className={relay.state === 'failed' ? 'mobile-field-error' : relay.state === 'connected' ? 'mobile-ready' : undefined}>{relayStateText(relay)}</span>
          : t('MobileSettings.relayDescription')}
        control={() => (
          <button type="button" className="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? t('MobileSettings.relayHide') : relay ? t('MobileSettings.relayShow') : t('MobileSettings.relaySetUp')}
          </button>
        )}
      />
      {open && <RelayPanel relay={relay} onStatus={onStatus} />}
    </>
  )
}

function RelayForm({ relay, onStatus, onDone }: { relay: MobileRelay | null; onStatus: (status: MobileStatus | null) => void; onDone: () => void }) {
  const [server, setServer] = useState(relay?.server ?? '')
  const [port, setPort] = useState(String(relay?.port ?? MOBILE_RELAY_DEFAULT_PORT))
  const [bandwidth, setBandwidth] = useState(relay?.bandwidth ? String(relay.bandwidth) : '')
  const host = MobileExtraHost.safeParse(server)
  const portNumber = Number(port)
  const portValid = Number.isInteger(portNumber) && portNumber >= 1 && portNumber <= 65535
  const mbps = bandwidth.trim() ? Number(bandwidth) : null
  const bandwidthValid = mbps === null || (Number.isFinite(mbps) && mbps > 0 && mbps <= 100_000)
  const problem = server.trim() && !host.success ? t('MobileSettings.extraHostsInvalid', { host: server.trim() }) : null
  return (
    <form className="mobile-relay-step" onSubmit={(event) => {
      event.preventDefault()
      if (!host.success || !portValid || !bandwidthValid) return
      void perform((rpc) => rpc.call('mobile.setRelay', { server: host.data, port: portNumber, bandwidth: mbps })).then((next) => {
        onStatus(next)
        if (next) onDone()
      })
    }}>
      <p className="settings-row-label">{t('MobileSettings.relayServer')}</p>
      <p className="settings-row-description">{problem ? <span className="mobile-field-error" role="alert">{problem}</span> : t('MobileSettings.relayServerDescription')}</p>
      <div className="mobile-inline-form">
        <input className="input mobile-hosts" aria-label={t('MobileSettings.relayServer')} placeholder="8.8.8.8" value={server} onChange={(event) => setServer(event.target.value)} />
        <label className="mobile-inline-form">
          <span className="settings-row-description">{t('MobileSettings.relayPort')}</span>
          <input className="input mobile-port" aria-label={t('MobileSettings.relayPort')} title={t('MobileSettings.relayPort')} placeholder={String(MOBILE_RELAY_DEFAULT_PORT)} inputMode="numeric" value={port} onChange={(event) => setPort(event.target.value.replace(/\D/g, ''))} />
        </label>
        <label className="mobile-inline-form">
          <span className="settings-row-description">{t('MobileSettings.relayBandwidth')}</span>
          <input className="input mobile-port" aria-label={t('MobileSettings.relayBandwidth')} title={t('MobileSettings.relayBandwidth')} placeholder={t('MobileSettings.relayBandwidthPlaceholder')} inputMode="decimal" value={bandwidth} onChange={(event) => setBandwidth(event.target.value.replace(/[^\d.]/g, ''))} />
        </label>
        <button type="submit" className="button primary" disabled={!host.success || !portValid || !bandwidthValid}>{relay ? t('MobileSettings.save') : t('MobileSettings.relayCreate')}</button>
        {relay && <button type="button" className="button ghost" onClick={onDone}>{t('MobileSettings.cancel')}</button>}
      </div>
    </form>
  )
}

// The server script is built from the relay's server, port and bandwidth. Saving only the bandwidth
// leaves server and port as they were, so the key has to include it for the panel to read the script again.
export function relaySetupKey(relay: Pick<MobileRelay, 'server' | 'port' | 'bandwidth'> | null): string | null {
  return relay ? JSON.stringify([relay.server, relay.port, relay.bandwidth ?? null]) : null
}

// Applies the setup only while `current` still names the relay that asked for it, so a slow answer
// for an older server, port or bandwidth never replaces the newer script.
export async function loadRelaySetup(rpc: RpcConnection, current: () => string | null, apply: (setup: MobileRelaySetup) => void): Promise<void> {
  const key = current()
  if (!key) return
  const setup = await rpc.call('mobile.relaySetup', {})
  if (current() === key) apply(setup)
}

function RelayPanel({ relay, onStatus }: { relay: MobileRelay | null; onStatus: (status: MobileStatus | null) => void }) {
  const [editing, setEditing] = useState(false)
  const [setup, setSetup] = useState<MobileRelaySetup | null>(null)
  const [showConfig, setShowConfig] = useState(false)
  const setupKey = relaySetupKey(relay)
  useEffect(() => {
    if (!setupKey) return
    let live = true
    void perform((rpc) => loadRelaySetup(rpc, () => (live ? setupKey : null), setSetup))
    return () => { live = false }
  }, [setupKey])
  if (!relay || editing) return <div className="mobile-relay"><RelayForm relay={relay} onStatus={onStatus} onDone={() => setEditing(false)} /></div>
  const stop = async () => {
    const confirmed = await askConfirm({ message: t('MobileSettings.relayRemoveConfirm'), confirm: t('MobileSettings.relayRemove'), danger: true })
    if (confirmed) onStatus(await perform((rpc) => rpc.call('mobile.removeRelay', {})))
  }
  return (
    <div className="mobile-relay">
      <div className="mobile-relay-step">
        <p className="settings-row-label">{t('MobileSettings.relayStep1', { server: relay.server })}</p>
        <p className="settings-row-description">{t('MobileSettings.relayStep1Description', { port: relay.port })}</p>
        <div className="mobile-pairing-actions">
          {setup && <CopyButton text={setup.serverScript} label={t('MobileSettings.relayCopyScript')}>{t('MobileSettings.relayCopyScript')}</CopyButton>}
        </div>
      </div>
      <div className="mobile-relay-step">
        <p className="settings-row-label">{t('MobileSettings.relayStep2')}</p>
        <p className="settings-row-description" role="status">{relayStateText(relay)}</p>
        {relay.state === 'failed' && (
          <div className="mobile-pairing-actions">
            <button type="button" className="button" onClick={() => void perform((rpc) => rpc.call('mobile.setRelay', { server: relay.server, port: relay.port, bandwidth: relay.bandwidth ?? null })).then(onStatus)}>{t('MobileSettings.relayRetry')}</button>
          </div>
        )}
      </div>
      <div className="mobile-relay-step">
        <p className="settings-row-label">{t('MobileSettings.relayStep3')}</p>
        <p className="settings-row-description">{t('MobileSettings.relayStep3Description')}</p>
        <div className="mobile-relay-codes">
          <figure>
            <PairingQrCode text={WIREGUARD_INSTALL_URL} label={t('MobileSettings.relayInstallCode')} />
            <figcaption className="settings-row-description">{t('MobileSettings.relayInstallCode')}</figcaption>
          </figure>
          <figure>
            {showConfig && setup
              ? <PairingQrCode text={setup.phoneConfig} label={t('MobileSettings.relayConfigCode')} />
              : <button type="button" className="button mobile-relay-reveal" onClick={() => setShowConfig(true)}>{t('MobileSettings.relayShowConfig')}</button>}
            <figcaption className="settings-row-description">{t('MobileSettings.relayConfigCode')}</figcaption>
          </figure>
        </div>
      </div>
      <div className="mobile-pairing-actions">
        <button type="button" className="button" onClick={() => setEditing(true)}>{t('MobileSettings.relayChangeServer')}</button>
        <button type="button" className="button ghost" onClick={() => void stop()}>{t('MobileSettings.relayRemove')}</button>
      </div>
    </div>
  )
}

const WIREGUARD_INSTALL_URL = 'https://www.wireguard.com/install/'


function bridgeStateText(bridge: MobileBridge): string {
  if (bridge.state === 'off') return t('MobileSettings.bridgeOff')
  if (bridge.state === 'connecting') return t('MobileSettings.bridgeConnecting')
  if (bridge.state === 'connected') return t('MobileSettings.bridgeConnected', { address: bridge.address })
  if (bridge.error === 'wrong-secret') return t('MobileSettings.bridgeWrongSecret')
  return t('MobileSettings.bridgeFailed', { error: bridge.error ?? '' })
}

function BridgeRow({ bridge, onStatus }: { bridge: MobileBridge | null; onStatus: (status: MobileStatus | null) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <SettingsRow
        label={t('MobileSettings.bridge')}
        description={bridge && !open
          ? <span className={bridge.state === 'failed' ? 'mobile-field-error' : bridge.state === 'connected' ? 'mobile-ready' : undefined}>{bridgeStateText(bridge)}</span>
          : t('MobileSettings.bridgeDescription')}
        control={() => (
          <button type="button" className="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? t('MobileSettings.relayHide') : bridge ? t('MobileSettings.relayShow') : t('MobileSettings.relaySetUp')}
          </button>
        )}
      />
      {open && <BridgePanel bridge={bridge} onStatus={onStatus} />}
    </>
  )
}

function BridgePanel({ bridge, onStatus }: { bridge: MobileBridge | null; onStatus: (status: MobileStatus | null) => void }) {
  const [script, setScript] = useState<string | null>(null)
  const [address, setAddress] = useState(bridge?.address ?? '')
  useEffect(() => setAddress(bridge?.address ?? ''), [bridge?.address])
  useEffect(() => {
    let live = true
    void perform((rpc) => rpc.call('mobile.bridgeInstallScript', {})).then((next) => { if (live && next) setScript(next.script) })
    return () => { live = false }
  }, [])
  const parsed = MobileBridgeAddress.safeParse(address)
  const changed = address.trim() !== (bridge?.address ?? '')
  const stop = async () => {
    const confirmed = await askConfirm({ message: t('MobileSettings.bridgeRemoveConfirm'), confirm: t('MobileSettings.relayRemove'), danger: true })
    if (confirmed) onStatus(await perform((rpc) => rpc.call('mobile.removeBridge', {})))
  }
  return (
    <div className="mobile-relay">
      <div className="mobile-relay-step">
        <p className="settings-row-label">{t('MobileSettings.bridgeStep1')}</p>
        <p className="settings-row-description">{t('MobileSettings.bridgeStep1Description', { port: MOBILE_BRIDGE_DEFAULT_PORT })}</p>
        <div className="mobile-pairing-actions">
          {script && <CopyButton text={script} label={t('MobileSettings.bridgeCopyScript')}>{t('MobileSettings.bridgeCopyScript')}</CopyButton>}
        </div>
      </div>
      <form className="mobile-relay-step" onSubmit={(event) => {
        event.preventDefault()
        if (parsed.success && changed) void perform((rpc) => rpc.call('mobile.setBridge', { address: parsed.data })).then(onStatus)
      }}>
        <p className="settings-row-label">{t('MobileSettings.bridgeStep2')}</p>
        <p className="settings-row-description">{address.trim() && !parsed.success
          ? <span className="mobile-field-error" role="alert">{t('MobileSettings.bridgeInvalid', { address: address.trim() })}</span>
          : t('MobileSettings.bridgeStep2Description', { port: MOBILE_BRIDGE_DEFAULT_PORT })}</p>
        <div className="mobile-inline-form">
          <input className="input mobile-hosts" aria-label={t('MobileSettings.bridgeStep2')} placeholder="8.8.8.8" value={address} onChange={(event) => setAddress(event.target.value)} />
          <button type="submit" className="button primary" disabled={!parsed.success || !changed}>{t('MobileSettings.save')}</button>
        </div>
      </form>
      {bridge && (
        <div className="mobile-relay-step">
          <p className="settings-row-label">{t('MobileSettings.bridgeStep3')}</p>
          <p className="settings-row-description" role="status">{bridgeStateText(bridge)}</p>
          <p className="settings-row-description">{t('MobileSettings.bridgeStep3Description')}</p>
        </div>
      )}
      {bridge && (
        <div className="mobile-pairing-actions">
          <button type="button" className="button ghost" onClick={() => void stop()}>{t('MobileSettings.relayRemove')}</button>
        </div>
      )}
    </div>
  )
}

// Typed as one line: commas, spaces or 、 between them.
function hostsOf(text: string): string[] {
  return text.split(/[\s,，、]+/).filter(Boolean)
}

function ExtraHostsRow({ saved, onStatus }: { saved: readonly string[]; onStatus: (status: MobileStatus | null) => void }) {
  const joined = saved.join(', ')
  const [draft, setDraft] = useState(joined)
  useEffect(() => setDraft(joined), [joined])
  const hosts = hostsOf(draft)
  const wrong = hosts.find((host) => !MobileExtraHost.safeParse(host).success)
  const tooMany = hosts.length > MOBILE_EXTRA_HOSTS_MAX
  const problem = wrong !== undefined ? t('MobileSettings.extraHostsInvalid', { host: wrong }) : tooMany ? t('MobileSettings.extraHostsTooMany', { max: MOBILE_EXTRA_HOSTS_MAX }) : null
  const changed = hosts.join(', ') !== joined
  return (
    <SettingsRow
      label={t('MobileSettings.extraHosts')}
      description={problem ? <span className="mobile-field-error" role="alert">{problem}</span> : t('MobileSettings.extraHostsDescription')}
      control={(labelId) => (
        <form className="mobile-inline-form" onSubmit={(event) => {
          event.preventDefault()
          if (!problem && changed) void perform((rpc) => rpc.call('mobile.setExtraHosts', { hosts })).then(onStatus)
        }}>
          <input className="input mobile-hosts" aria-labelledby={labelId} placeholder="10.77.0.2" value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className="button" disabled={problem !== null || !changed}>{t('MobileSettings.save')}</button>
        </form>
      )}
    />
  )
}

function useNow(every: number): number {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(timer)
  }, [every])
  return now
}

// Runs at most one action at a time and reports while it is running, so a repeated click is
// dropped instead of sending a second RPC after the first already took effect.
export function createSingleFlight(onBusy: (busy: boolean) => void = () => {}) {
  let running = false
  const run = async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
    if (running) return undefined
    running = true
    onBusy(true)
    try {
      return await action()
    } finally {
      running = false
      onBusy(false)
    }
  }
  return { run, busy: () => running }
}

function useSingleFlight() {
  const [busy, setBusy] = useState(false)
  const [flight] = useState(() => createSingleFlight(setBusy))
  return { busy, run: flight.run }
}

export type PairingActions = {
  answer: (access: MobileAccess | null) => Promise<void>
  cancel: () => Promise<void>
  busy: () => boolean
}

// Confirm, refuse and cancel share this lock: while a pairing RPC is in flight every button is
// inert, so a second click cannot send another request after the first already ended the pairing.
export function createPairingActions(
  pairingId: string,
  onStatus: (status: MobileStatus | null) => void,
  onBusy: (busy: boolean) => void = () => {}
): PairingActions {
  const flight = createSingleFlight(onBusy)
  return {
    answer: async (access) => {
      await flight.run(async () => {
        onStatus(await perform((rpc) => rpc.call('mobile.confirmPairing', { pairingId, access })))
      })
    },
    cancel: async () => {
      await flight.run(async () => {
        onStatus(await perform((rpc) => rpc.call('mobile.cancelPairing', {})))
      })
    },
    busy: flight.busy
  }
}

// The status is passed in, so the busy state renders the same on the server.
export function MobilePairingView({ pairing, busy, now, onAnswer, onCancel }: {
  pairing: MobilePairing
  busy: boolean
  now: number
  onAnswer: (access: MobileAccess | null) => void
  onCancel: () => void
}) {
  const left = Math.max(0, Math.round((pairing.expiresAt - now) / 1000))
  if (pairing.request) {
    const { request } = pairing
    return (
      <div className="mobile-pairing" role="alertdialog" aria-labelledby="mobile-confirm-title">
        <p id="mobile-confirm-title" className="settings-row-label">{t('MobileSettings.confirmTitle', { name: request.name })}</p>
        <p className="mobile-code" aria-label={t('MobileSettings.codeLabel')}>{request.code.slice(0, 3)} {request.code.slice(3)}</p>
        <p className="settings-row-description">{t('MobileSettings.confirmHint')}</p>
        <p className="settings-row-description">{t('MobileSettings.operateWarning')}</p>
        <div className="mobile-pairing-actions">
          <button type="button" className="button" disabled={busy} onClick={() => onAnswer('view')}>{t('MobileSettings.allowView')}</button>
          <button type="button" className="button primary" disabled={busy} onClick={() => onAnswer('operate')}>{t('MobileSettings.allowOperate')}</button>
          <button type="button" className="button ghost" disabled={busy} onClick={() => onAnswer(null)}>{t('MobileSettings.refuse')}</button>
        </div>
      </div>
    )
  }
  return (
    <div className="mobile-pairing">
      <PairingQrCode text={pairing.uri} />
      <div className="mobile-pairing-text">
        <p className="settings-row-label">{t('MobileSettings.scan')}</p>
        <p className="settings-row-description">{t('MobileSettings.scanHint', { minutes: Math.floor(left / 60), seconds: String(left % 60).padStart(2, '0') })}</p>
        <div className="mobile-pairing-actions">
          <CopyButton text={pairing.uri} label={t('MobileSettings.copyLink')}>{t('MobileSettings.copyLink')}</CopyButton>
          <button type="button" className="button ghost" disabled={busy} onClick={onCancel}>{t('MobileSettings.cancel')}</button>
        </div>
      </div>
    </div>
  )
}

function PairingPanel({ pairing, onStatus }: { pairing: MobilePairing; onStatus: (status: MobileStatus | null) => void }) {
  const now = useNow(1000)
  const [busy, setBusy] = useState(false)
  const onStatusRef = useRef(onStatus)
  onStatusRef.current = onStatus
  const [actions] = useState(() => createPairingActions(pairing.id, (status) => onStatusRef.current(status), setBusy))
  return (
    <MobilePairingView
      pairing={pairing}
      busy={busy}
      now={now}
      onAnswer={(access) => void actions.answer(access)}
      onCancel={() => void actions.cancel()}
    />
  )
}

function DeviceRow({ device, onStatus }: { device: MobileDevice; onStatus: (status: MobileStatus | null) => void }) {
  const { busy, run } = useSingleFlight()
  const seen = device.online ? t('MobileSettings.online') : device.lastSeenAt ? t('MobileSettings.lastSeen', { ago: agoText(device.lastSeenAt) }) : t('MobileSettings.neverSeen')
  const revoke = () => void run(async () => {
    const confirmed = await askConfirm({ message: t('MobileSettings.revokeConfirm', { name: device.name }), confirm: t('MobileSettings.revoke'), danger: true })
    if (confirmed) onStatus(await perform((rpc) => rpc.call('mobile.revoke', { deviceId: device.id })))
  })
  const changeAccess = (access: MobileAccess) => void run(async () => {
    onStatus(await perform((rpc) => rpc.call('mobile.setAccess', { deviceId: device.id, access })))
  })
  return (
    <SettingsRow
      // The dot only adds to the words, which still say it is online.
      label={<span className="mobile-device-name">{device.online ? <span className="mobile-device-online" aria-hidden="true" /> : null}{device.name}</span>}
      description={`${platformName(device.platform)} · ${seen} · ${t('MobileSettings.pairedAgo', { ago: agoText(device.pairedAt) })}${device.push ? ` · ${t('MobileSettings.devicePush')}` : ''}`}
      control={(labelId) => (
        <div className="mobile-device-controls">
          <Segmented
            sliding
            labelId={labelId}
            value={device.access}
            options={[{ value: 'view', label: t('MobileSettings.view') }, { value: 'operate', label: t('MobileSettings.operate') }]}
            onChange={changeAccess}
          />
          <button type="button" className="button small" disabled={busy} onClick={revoke}>{t('MobileSettings.revoke')}</button>
        </div>
      )}
    />
  )
}

function platformName(platform: MobileDevice['platform']): string {
  return platform === 'android' ? 'Android' : platform === 'ios' ? 'iOS' : platform === 'web' ? t('MobileSettings.web') : t('MobileSettings.otherPlatform')
}

function PushRow({ status, onStatus }: { status: MobileStatus; onStatus: (status: MobileStatus | null) => void }) {
  const [draft, setDraft] = useState(status.pushUrl ?? '')
  useEffect(() => setDraft(status.pushUrl ?? ''), [status.pushUrl])
  const trimmed = draft.trim()
  const valid = trimmed === '' || /^https?:\/\/\S+$/i.test(trimmed)
  return (
    <SettingsRow
      label={t('MobileSettings.pushUrl')}
      control={(labelId) => (
        <form className="mobile-inline-form" onSubmit={(event) => {
          event.preventDefault()
          if (valid) void perform((rpc) => rpc.call('mobile.setPushUrl', { url: trimmed || null })).then(onStatus)
        }}>
          <input className="input mobile-push" aria-labelledby={labelId} placeholder="https://ntfy.sh/…" value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className="button" disabled={!valid || trimmed === (status.pushUrl ?? '')}>{t('MobileSettings.save')}</button>
        </form>
      )}
    />
  )
}
