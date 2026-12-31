import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, RpcError, type GitProject, type RpcConnection } from '@antumi/protocol'
vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})
// Read the live store when rendering on the server, as the other component tests do.
vi.mock('zustand', async (original) => {
  const zustand = await original<typeof import('zustand')>()
  const make = <T>(initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector?: (state: T) => unknown) => (selector ? selector(store.getState()) : store.getState()), store)
  }
  return { ...zustand, create: <T>(initializer?: StateCreator<T>) => (initializer ? make(initializer) : make) }
})
const { gitPanelBody, gitPanelFailure, GitPanel } = await import('./GitPanel')
const { useCore } = await import('../core-store')
const { usePreferences } = await import('../preferences')

it('does not suggest filing a product issue for a non-Git directory', () => {
  expect(gitPanelFailure(new RpcError('这个目录不是 Git 工作区。', -32000, 'repo-not-git'))).toEqual({
    message: '这个目录不是 Git 工作区。', reportable: false
  })
  expect(gitPanelFailure(new Error('unexpected'))).toEqual({ message: 'unexpected', reportable: true })
})

const project: GitProject = {
  project: '/repo',
  directory: '/repo',
  workspaces: [{ path: '/repo', branch: 'main', detached: false, locked: false, missing: false, conversationIds: [], planning: false }]
}

type PanelState = {
  supported: boolean
  selected: string
  project: GitProject | null
  active: string | undefined
  error: { message: string; reportable: boolean } | null
  recent: { loaded: boolean; error: { message: string; reportable: boolean } | null }
}

const opening: PanelState = {
  supported: true,
  selected: '',
  project: null,
  active: undefined,
  error: null,
  recent: { loaded: false, error: null }
}

const body = (patch: Partial<PanelState> = {}) => gitPanelBody({ ...opening, ...patch })

describe('what the Git panel shows while it finds a project', () => {
  it('loads until the recent list answers, and shows the empty state only for a settled empty list', () => {
    // No last project, no location and the recent list not answered yet: not an empty panel.
    expect(body()).toEqual({ kind: 'loading' })
    expect(body({ recent: { loaded: true, error: null } })).toEqual({ kind: 'empty' })
    // A failed list read is not an account of no projects: it offers a retry instead.
    expect(body({ recent: { loaded: false, error: { message: 'offline', reportable: false } } }))
      .toEqual({ kind: 'failed', failure: { message: 'offline', reportable: false } })
  })

  it('keeps a remembered or cached project on its fast path while the list is pending', () => {
    // lastProject or gitLocation already selected: the project is read, not the empty state.
    expect(body({ selected: '/repo' })).toEqual({ kind: 'loading' })
    // In the opened cache: shown at once, without waiting for the list.
    expect(body({ selected: '/repo', project, active: '/repo' })).toEqual({ kind: 'repository', project: '/repo' })
    expect(body({ selected: '/repo', project })).toEqual({ kind: 'workspace-gone' })
  })

  it('reports a read failure rather than an empty panel, and keeps the unsupported message', () => {
    expect(body({ selected: '/repo', error: { message: 'not git', reportable: false } }))
      .toEqual({ kind: 'failed', failure: { message: 'not git', reportable: false } })
    expect(body({ supported: false })).toEqual({ kind: 'unsupported' })
  })
})

describe('the first render of the Git panel', () => {
  const rpc = (): RpcConnection => ({ ...createRpcClient(() => {}), features: ['git-projects'], close() {}, closed: new Promise(() => {}) })
  const render = () => renderToStaticMarkup(createElement(GitPanel))

  it('shows the loading line, not the empty state, before any project is known', () => {
    useCore.setState(useCore.getInitialState(), true)
    useCore.setState({ rpc: rpc(), connection: 'connected' })
    usePreferences.setState({ gitLastProject: '' })
    const html = render()
    expect(html).toContain('正在读取项目…')
    expect(html).not.toContain('管理项目的分支与历史')
  })

  it('reads a remembered project straight away and never claims there are none', () => {
    useCore.setState(useCore.getInitialState(), true)
    useCore.setState({ rpc: rpc(), connection: 'connected' })
    usePreferences.setState({ gitLastProject: '/repo' })
    const html = render()
    expect(html).toContain('正在读取项目…')
    expect(html).not.toContain('管理项目的分支与历史')
  })
})
