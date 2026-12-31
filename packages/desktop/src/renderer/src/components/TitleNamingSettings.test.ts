import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type RpcConnection, type TitleNaming } from '@antumi/protocol'
import { useCore } from '../core-store'
import { setLocale } from '../i18n'
import { TitleNamingSettings } from './TitleNamingSettings'

const controls = vi.hoisted(() => ({ select: (_mode: TitleNaming) => {} }))
vi.mock('./SettingsControls', async (original) => {
  const actual = await original<typeof import('./SettingsControls')>()
  return { ...actual, Segmented: (props: Parameters<typeof actual.Segmented<TitleNaming>>[0]) => {
    controls.select = props.onChange
    return createElement(actual.Segmented<TitleNaming>, props)
  } }
})

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('window', { antumi: undefined, matchMedia, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Windows', platform: 'Win32' })
})

vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector?: (state: T) => unknown) => selector ? selector(store.getState()) : store.getState(), store)
  } }
})

const render = () => renderToStaticMarkup(createElement(TitleNamingSettings))

let sent: Array<{ id: number; method: string; params: unknown }>
let rpc: RpcConnection

beforeEach(() => {
  sent = []
  rpc = { ...createRpcClient((frame) => sent.push(JSON.parse(frame))), features: [], close() {}, closed: Promise.resolve() }
  useCore.setState({
    ...useCore.getInitialState(),
    connection: 'connected',
    rpc,
    chatSettings: { promptSuggestions: true, titleNaming: 'off' }
  }, true)
  setLocale('zh-CN')
})

afterEach(() => setLocale('zh-CN'))

describe('title naming settings', () => {
  it('is hidden for older cores', () => {
    useCore.setState({ chatSettings: { promptSuggestions: true } })
    expect(render()).toBe('')
  })

  it.each(['off', 'first', 'latest'] as const)('shows %s selected and explains usage, manual priority and the DSH limit', (mode) => {
    useCore.setState({ chatSettings: { promptSuggestions: true, titleNaming: mode } })
    const html = render()
    expect(html).toContain('会话标题命名')
    expect(html).toContain('手动重命名优先')
    expect(html).toContain('每次计入用量')
    expect(html).toContain('DeepSeek Harness 仅首轮生成')
    for (const label of ['关闭', '首轮总结', '每轮更新']) expect(html).toContain(`>${label}<`)
    const selected = { off: '关闭', first: '首轮总结', latest: '每轮更新' }[mode]
    expect(html).toMatch(new RegExp(`aria-checked="true"[^>]*>${selected}<`))
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1)
  })

  it('saves the chosen mode through the chat settings RPC and applies the returned settings', async () => {
    render()
    controls.select('latest')
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ method: 'system.setChatSettings', params: { titleNaming: 'latest' } })
    expect(sent[0]?.params).toEqual({ titleNaming: 'latest' })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: { promptSuggestions: true, titleNaming: 'latest' } }))
    await vi.waitFor(() => expect(useCore.getState().chatSettings?.titleNaming).toBe('latest'))
    expect(useCore.getState().error).toBeNull()
    expect(render()).toMatch(/aria-checked="true"[^>]*>每轮更新/)
  })

  it('does not write when the current mode is picked again', () => {
    render()
    controls.select('off')
    expect(sent).toHaveLength(0)
  })

  it('keeps the current mode and shows the failure when saving is rejected', async () => {
    render()
    controls.select('first')
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, error: { code: -32000, message: 'write failed' } }))
    await vi.waitFor(() => expect(useCore.getState().error).toBe('write failed'))
    expect(useCore.getState().chatSettings?.titleNaming).toBe('off')
    expect(render()).toMatch(/aria-checked="true"[^>]*>关闭/)
  })

  it('uses English labels and explanation in English mode', () => {
    setLocale('en')
    useCore.setState({ chatSettings: { promptSuggestions: true, titleNaming: 'first' } })
    const html = render()
    expect(html).toContain('Conversation title naming')
    expect(html).toContain('manual names win')
    expect(html).toContain('DeepSeek Harness titles only the first turn')
    for (const label of ['Off', 'Summarize first turn', 'Update every turn']) expect(html).toContain(`>${label}<`)
    expect(html).toMatch(/aria-checked="true"[^>]*>Summarize first turn/)
  })
})
