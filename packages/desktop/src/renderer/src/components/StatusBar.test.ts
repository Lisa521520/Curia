// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type ComputerAwakeStatus, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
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
})
