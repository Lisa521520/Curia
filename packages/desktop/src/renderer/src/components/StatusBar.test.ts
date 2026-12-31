// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type ComputerAwakeStatus, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { setLocale } from '../i18n'
import { AwakeButton } from './StatusBar'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const awake: ComputerAwakeStatus = { mode: 'auto', active: true, workingAgents: 1, scheduledRuns: 0, supported: true, problem: null }
const rpc = (features: RpcConnection['features']): RpcConnection => ({ ...createRpcClient(() => {}), features, close() {}, closed: new Promise(() => {}) })
const render = () => renderToStaticMarkup(createElement(AwakeButton))

beforeEach(() => {
  setLocale('zh-CN')
  useCore.setState({ ...useCore.getInitialState(), rpc: rpc(['keep-awake']), awake: null }, true)
})

describe('keep-awake status slot', () => {
  it('holds the button slot while this connection status has not arrived', () => {
    const html = render()
    expect(html).toContain('statusbar-awake-placeholder')
    expect(html).toContain('aria-hidden="true"')
    expect(html).not.toContain('<button')
  })

  it('shows the button once status arrives', () => {
    useCore.setState({ awake })
    const html = render()
    expect(html).toContain('<button')
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).not.toContain('statusbar-awake-placeholder')
  })

  it('hides the slot when this connection could not read the status', () => {
    useCore.setState({ awakeSettled: true })
    expect(render()).toBe('')
  })

  it('leaves no slot on a core without keep-awake', () => {
    useCore.setState({ rpc: rpc([]) })
    expect(render()).toBe('')
  })

  it('keeps the Chinese wording and punctuation in Chinese mode', () => {
    useCore.setState({ awake: { ...awake, active: true, workingAgents: 2, scheduledRuns: 1 } })
    const html = render()
    expect(html).toContain('正在保持唤醒 · 2 个 Agent 工作中，1 个预约等着运行')
    useCore.setState({ awake: { ...awake, mode: 'off', active: false, workingAgents: 0, scheduledRuns: 0 } })
    expect(render()).toContain('保持唤醒：关闭')
  })

  it('names the off mode Off and separates awake reasons in English', () => {
    setLocale('en')
    useCore.setState({ awake: { ...awake, mode: 'auto', active: true, workingAgents: 2, scheduledRuns: 1 } })
    const html = render()
    expect(html).toContain('Keeping awake · 2 Agents working, 1 schedule pending')
    expect(html).not.toContain('Close')
    expect(html).not.toContain('，')
    expect(html).toContain(', ')
    useCore.setState({ awake: { ...awake, mode: 'off', active: false, workingAgents: 0, scheduledRuns: 0 } })
    const off = render()
    expect(off).toContain('Keep awake: Off')
    expect(off).not.toContain('Keep awake: Close')
  })
})
