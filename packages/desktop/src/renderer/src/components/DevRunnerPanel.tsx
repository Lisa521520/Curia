import * as React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import { loadDshDevRunnerClient } from '../local-adapters/dsh-dev-runner-client'
import { useOccludesBrowser } from '../browser-occlusion'
import { getLocale } from '../i18n'
import { usePreferences } from '../preferences'
import { CloseIcon, PulseIcon } from './icons'
import './dev-runner-panel.css'

type DevRunnerClient = { component: React.ComponentType<Record<string, unknown>>; props: Record<string, unknown> }
let client: DevRunnerClient | undefined

const aborted = () => new DOMException('The operation was aborted', 'AbortError')

// Honour the plugin's own request deadline. IPC is not a cancellable fetch:
// abort only stops waiting in the client, not the host-side operation.
function waitForReply<T>(request: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return request
  return new Promise((resolve, reject) => {
    const clear = () => signal.removeEventListener('abort', abort)
    const abort = () => { clear(); reject(aborted()) }
    signal.addEventListener('abort', abort, { once: true })
    // Keep both handlers attached even on abort so a late failure is handled.
    request.then((reply) => { clear(); resolve(reply) }, (error) => { clear(); reject(error) })
    if (signal.aborted) abort()
  })
}

function getClient() {
  if (client) return client
  const dictionaries: Record<string, Record<string, string>> = {}
  const slots = new Map<string, DevRunnerClient>()
  const context = {
    effect: (fn: () => unknown) => fn(),
    locale: {
      register: (_: string, maps: Record<string, Record<string, string>>) => { Object.assign(dictionaries, maps); return () => {} },
      bind: () => (key: string, values: Record<string, unknown> = {}) => (dictionaries[getLocale() === 'en' ? 'en' : 'zh']?.[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''))
    },
    sidebarRightTabs: { register: () => () => {} },
    slots: {
      inject: (_: string, fn: () => unknown) => fn(),
      register: (slot: { name: string; inject: (value: string) => Record<string, unknown> }, component: React.ComponentType<Record<string, unknown>>) => {
        slots.set(slot.name, { component, props: slot.inject('') }); return () => {}
      }
    },
    get: () => undefined
  }
  const loader = {
    load: (descriptor: { factory: (fn: (name: string) => unknown) => { apply: (ctx: typeof context) => void } }) => descriptor.factory(name => {
      if (name === 'react') return React
      if (name === 'react/jsx-runtime') return jsxRuntime
      throw Error('Unknown plugin dependency ' + name)
    }).apply(context)
  }
  const nativeFetch = async (target: string, init: { method?: string; body?: string; signal?: AbortSignal } = {}) => {
    if (init.signal?.aborted) throw aborted()
    const request = window.antumi?.devRunnerRequest?.(target, init.method ?? 'GET', init.body)
    if (!request) throw Error('Development runner is unavailable')
    const response = await waitForReply(request, init.signal)
    return { ok: response.status >= 200 && response.status < 300, status: response.status, json: async () => JSON.parse(response.body), text: async () => response.body }
  }
  loadDshDevRunnerClient(loader, nativeFetch)
  client = slots.get('sidebar.right.pane.tab')
  if (!client) throw Error('Development runner failed to load')
  return client
}

function DevRunnerPanel({ close }: { close: () => void }) {
  const ref = React.useRef<HTMLDialogElement>(null)
  useOccludesBrowser()
  React.useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  const plugin = React.useMemo(() => {
    try { return getClient() } catch { return null }
  }, [])
  return (
    <dialog className="modal dev-runner-modal" ref={ref} aria-label={getLocale() === 'en' ? 'Development services' : '开发服务'} onCancel={event => { event.preventDefault(); close() }}>
      <div className="dev-runner-modal-header">
        <strong>{getLocale() === 'en' ? 'Development services' : '开发服务'}</strong>
        <button type="button" className="tool-button" aria-label={getLocale() === 'en' ? 'Close' : '关闭'} onClick={close}><CloseIcon /></button>
      </div>
      <div className="dev-runner-modal-content">{plugin ? <plugin.component {...plugin.props} active /> : <p role="alert">{getLocale() === 'en' ? 'Development runner unavailable.' : '开发服务未加载。'}</p>}</div>
    </dialog>
  )
}

export function DevRunnerButton() {
  const [available, setAvailable] = React.useState(false)
  const [show, setShow] = React.useState(false)
  // The settings language change renders this button and its client again when opened.
  usePreferences(p => p.language)
  React.useEffect(() => {
    let live = true
    if (window.antumi?.platform === 'win32') void window.antumi.devRunnerAvailable?.().then(value => { if (live) setAvailable(value === true) }, () => {})
    return () => { live = false }
  }, [])
  if (!available) return null
  const title = getLocale() === 'en' ? 'Development services' : '开发服务'
  return <>
    <button type="button" className="tool-button utility-panel-button" aria-label={title} title={title} onClick={() => setShow(true)}><PulseIcon /><span className="statusbar-label">{title}</span></button>
    {show && <DevRunnerPanel close={() => setShow(false)} />}
  </>
}
