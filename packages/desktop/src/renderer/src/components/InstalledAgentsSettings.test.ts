// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, initialAgentCliStatus, ModelProvider, type AgentCliStatus, type AgentKind, type Environment, type RpcConnection } from '@antumi/protocol'
import { cachedChatCatalog, invalidateChatCatalog } from '../agent-models'
import { useCore } from '../core-store'
import { setLocale, t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { isEnvironmentInstruction } from '../environment-text'
import { copyCommandAndOpenTerminal, InstalledAgentsSettings, verifyNativeModels } from './InstalledAgentsSettings'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('window', { antumi: undefined, matchMedia, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const check = (tool: AgentKind): Environment => ({ checks: [{ tool, status: 'ok', signedIn: null, version: '1.0.0', path: `/bin/${tool}` }], checkedAt: 0, searchPath: [] })
const render = () => renderToStaticMarkup(createElement(InstalledAgentsSettings))
const send = vi.fn()
const connection = (features: readonly string[]): RpcConnection => ({ ...createRpcClient(send), features, close() {}, closed: Promise.resolve() })

beforeEach(() => {
  invalidateChatCatalog()
  send.mockClear()
  const rpc = connection(['chat-catalog-refresh'])
  useCore.setState({ ...useCore.getInitialState(), connection: 'connected', environment: check('dsh'), rpc }, true)
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  setLocale('zh-CN')
})

describe('InstalledAgentsSettings', () => {
  it('shows the scan in progress instead of an empty list until the environment answers', () => {
    useCore.setState({ environment: null, environmentSettled: false, environmentError: null, rpc: connection(['environment']) })
    const html = render()
    expect(html).toContain('class="agent-list-loading"')
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain(t('InstalledAgentsSettings.scanningAgents'))
    expect(html).toMatch(/<button[^>]*agent-list-refresh[^>]*disabled=""/)
    expect(html).toContain(t('InstalledAgentsSettings.scanning'))
    expect(html).not.toContain(t('InstalledAgentsSettings.notScannedYet'))
    expect(html).not.toContain(t('InstalledAgentsSettings.noAgentsFound'))
    expect(html).not.toContain('class="agent-group"')
    expect(html).not.toContain('class="agent-list-count"')
    expect(html).not.toContain(t('InstalledAgentsSettings.guideNone'))
  })

  it('shows the empty prompt only after the environment scan returned nothing', () => {
    useCore.setState({ environment: { checks: [], searchPath: [], checkedAt: 0 }, environmentSettled: true, environmentError: null, rpc: connection(['environment']) })
    const html = render()
    expect(html).toContain(t('InstalledAgentsSettings.noAgentsFound'))
    expect(html).not.toContain('class="agent-list-loading"')
    expect(html).not.toContain(t('InstalledAgentsSettings.scanningAgents'))
    expect(html).not.toContain(t('InstalledAgentsSettings.notScannedYet'))
  })

  it('keeps cached groups visible while a fresh scan is in flight', () => {
    useCore.setState({ environment: check('dsh'), environmentSettled: false, environmentError: null, rpc: connection(['environment']) })
    const html = render()
    expect(html).toContain('class="agent-group"')
    expect(html).toContain(t('InstalledAgentsSettings.scanning'))
    expect(html).toMatch(/<button[^>]*agent-list-refresh[^>]*disabled=""/)
    expect(html).not.toContain('class="agent-list-loading"')
    expect(html).not.toContain(t('InstalledAgentsSettings.noAgentsFound'))
  })

  it('reports a failed environment scan with a way to scan again instead of loading forever', () => {
    useCore.setState({ environment: null, environmentSettled: true, environmentError: 'scan failed', rpc: connection(['environment']) })
    const html = render()
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('InstalledAgentsSettings.scanFailed', { reason: 'scan failed' }))
    expect(html).toContain(t('InstalledAgentsSettings.scanAgain'))
    expect(html).not.toContain('class="agent-list-loading"')
    expect(html).not.toContain(t('InstalledAgentsSettings.notScannedYet'))
    expect(html).not.toContain(t('InstalledAgentsSettings.noAgentsFound'))
  })

  it('keeps the not-scanned note for a core without environment scanning', () => {
    useCore.setState({ environment: null, environmentSettled: true, environmentError: null, rpc: connection([]) })
    const html = render()
    expect(html).toContain(t('InstalledAgentsSettings.notScannedYet'))
    expect(html).not.toContain('class="agent-list-loading"')
    expect(html).not.toContain(t('InstalledAgentsSettings.noAgentsFound'))
  })

  it('offers an explicit model check without labelling unverified DSH as signed out', () => {
    const html = render()
    expect(html).toContain('本机模型未验证')
    expect(html).toContain('验证本机模型')
    expect(html).not.toContain('尚未确认登录状态')
    expect(html).not.toContain('登录：')
    expect(send).not.toHaveBeenCalled()
  })

  it('does not offer the catalog check for a disabled agent', () => {
    usePreferences.setState({ disabledAgents: ['dsh'] })
    expect(render()).not.toContain('验证本机模型')
  })

  it('offers a model-picker fallback when the core cannot refresh catalogs', () => {
    useCore.setState({ rpc: connection([]) })
    const html = render()
    expect(html).toContain('本机模型未验证')
    expect(html).toContain('沿用本机配置')
    expect(html).toContain('检查 DeepSeek Harness 的模型设置')
    expect(html).not.toContain('验证本机模型')
  })

  it('keeps the native check available alongside an Curia provider', () => {
    const provider = ModelProvider.parse({ id: 'example', name: 'Example', preset: 'custom', anthropic: null,
      openai: { responsesUrl: 'https://example.com/v1', chatUrl: null },
      models: [{ id: 'model', label: null, contextWindow: null, maxOutput: null, efforts: [] }],
      defaultModel: 'model', smallModel: 'model', agents: ['dsh'], hasKey: true, revision: 1, createdAt: 0, updatedAt: 0 })
    useCore.setState({ modelProviders: [provider] })
    const html = render()
    expect(html).toContain('验证本机模型')
    expect(html).not.toContain('本机模型未验证')
  })

  it('offers a release Curia was not checked with, naming the way back', () => {
    const status = (compatibility: AgentCliStatus['compatibility']): AgentCliStatus => ({ ...initialAgentCliStatus('dsh'), currentVersion: '1.0.0', latestVersion: '1.1.0',
      path: '/bin/dsh', channel: 'npm', availability: 'available', canUpgrade: true, checkedAt: 1, compatibility })
    useCore.setState({ rpc: connection(['agent-cli-maintenance']), agentCli: { dsh: status({ checkedVersion: '1.0.0', newer: 'latest', rollbackCommand: 'npm install -g dsh@1.0.0' }) } })
    const html = render()
    expect(html).toContain('可更新至 1.1.0')
    expect(html).toContain('Curia 验证到 1.0.0，还没验证过 1.1.0。')
    expect(html).toContain('npm install -g dsh@1.0.0')
    expect(html).toContain('>升级<')
    useCore.setState({ agentCli: { dsh: status({ checkedVersion: '0.9.0', newer: 'current', rollbackCommand: null }) } })
  expect(render()).toContain('比已验证版本新。用不了可退回 0.9.0。')
    useCore.setState({ agentCli: { dsh: status(null) } })
    expect(render()).not.toContain('验证过')
  })

  it('keeps the account guidance for other agents', () => {
    useCore.setState({ environment: check('codex') })
    expect(render()).toContain('尚未确认登录状态')
    expect(render()).not.toContain('验证本机模型')
  })

  it('keeps prose install instructions out of the code font', () => {
    expect(isEnvironmentInstruction('\u5b89\u88c5 ZCode \u684c\u9762\u7248\uff0c\u6216 npm install -g zcode-app-cli')).toBe(true)
    expect(isEnvironmentInstruction('\u6309\u7167 cursor.com/docs/cli/installation \u5b89\u88c5\u6700\u65b0 Cursor CLI')).toBe(true)
    expect(isEnvironmentInstruction('Install the ZCode desktop app, or npm install -g zcode-app-cli')).toBe(true)
    expect(isEnvironmentInstruction('Download the Antigravity ACP server from Settings \u2192 Local agents')).toBe(true)
    expect(isEnvironmentInstruction('Run claude in a terminal and follow the sign-in steps')).toBe(true)
    expect(isEnvironmentInstruction('npm install -g @anthropic-ai/claude-code')).toBe(false)
    expect(isEnvironmentInstruction('irm https://trae.cn/trae-cli/install_v2.ps1 | iex')).toBe(false)
    expect(isEnvironmentInstruction('$d = \'C:\\\\temp\'; Invoke-WebRequest $d')).toBe(false)
    expect(isEnvironmentInstruction('xcode-select --install')).toBe(false)
  })
})

describe('native model verification', () => {
  const catalog = { models: [{ id: 'm1', label: 'Model 1', description: null, efforts: [], isDefault: true }] }
  function replies() {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: ['chat-catalog-refresh', 'chat-catalog-problem'], close() {}, closed: new Promise(() => {}) }
    return { rpc, client, sent }
  }

  it('writes a refreshed native catalog into the shared cache', async () => {
    const { rpc, client, sent } = replies()
    const checking = verifyNativeModels(rpc, 'dsh')
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ method: 'conversations.chatCatalog', params: { agent: 'dsh', refresh: true } })
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: catalog }))
    await expect(checking).resolves.toEqual({ state: 'listed', count: 1 })
    expect(cachedChatCatalog(rpc, 'dsh')).toEqual(catalog)
  })

  it('does not pin a catalog a refresh found unavailable, and asks again', async () => {
    const { rpc, client, sent } = replies()
    const first = verifyNativeModels(rpc, 'dsh')
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: null }))
    await vi.waitFor(() => expect(sent).toHaveLength(2))
    expect(sent[1]).toMatchObject({ method: 'conversations.chatCatalogProblem', params: { agent: 'dsh' } })
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1]?.id, result: null }))
    await expect(first).resolves.toEqual({ state: 'unavailable', detail: undefined })
    expect(cachedChatCatalog(rpc, 'dsh')).toBeNull()

    const second = verifyNativeModels(rpc, 'dsh')
    await vi.waitFor(() => expect(sent).toHaveLength(3))
    expect(sent[2]).toMatchObject({ method: 'conversations.chatCatalog', params: { agent: 'dsh', refresh: true } })
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[2]?.id, result: catalog }))
    await expect(second).resolves.toEqual({ state: 'listed', count: 1 })
    expect(cachedChatCatalog(rpc, 'dsh')).toEqual(catalog)
  })

  it('routes the row’s native check through the shared refresh helper', () => {
    const source = readFileSync(new URL('./InstalledAgentsSettings.tsx', import.meta.url), 'utf8')
    expect(source).toContain('await verifyNativeModels(rpc, kind)')
    expect(source).not.toContain("rpc.call('conversations.chatCatalog', { agent: kind, refresh: true })")
  })
})

describe('copy command and open terminal', () => {
  const writeText = vi.fn()

  beforeEach(() => {
    writeText.mockReset()
    useCore.setState({ error: null })
    vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel', clipboard: { writeText } })
  })

  it('reports a refused copy and neither claims it copied nor opens a terminal', async () => {
    writeText.mockRejectedValueOnce(new Error('clipboard denied'))
    const copied = vi.fn()
    const open = vi.fn(async () => null)

    await expect(copyCommandAndOpenTerminal('npm install -g example', copied, open)).resolves.toBe(false)

    expect(copied).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
    expect(useCore.getState().error).toBe(t('fileActions.copyFailedTryAgain'))
  })

  it('marks the command copied and opens the terminal only after the copy landed', async () => {
    writeText.mockResolvedValueOnce(undefined)
    const copied = vi.fn()
    const open = vi.fn(async () => null)

    await expect(copyCommandAndOpenTerminal('npm install -g example', copied, open)).resolves.toBe(true)

    expect(writeText).toHaveBeenCalledWith('npm install -g example')
    expect(copied).toHaveBeenCalledOnce()
    expect(open).toHaveBeenCalledOnce()
    expect(useCore.getState().error).toBeNull()
  })
})
