import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type RpcConnection } from '@antumi/protocol'
import { backendAccess } from '../desktop-bridge'
import { useCore } from '../core-store'
import { ChatFilesContext } from './ChatContextMenu'
import { TurnDeliverables } from './TurnDeliverables'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})
vi.mock('zustand', async (load) => {
  const zustand = await load<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const scope = { conversationId: '00000000-0000-4000-8000-000000000001', roots: ['/srv/repo'], inspector: 'conversation' as const }

async function useBackend(remote: boolean): Promise<void> {
  Reflect.set(window, 'antumi', remote
    ? { backendAccess: async () => ({ where: null, filesHere: false }), openFile: async () => '' }
    : { openFile: async () => '' })
  await backendAccess()
}

function render(): string {
  const rpc: RpcConnection = { ...createRpcClient(() => {}), features: ['file-preview'], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc })
  return renderToStaticMarkup(createElement(ChatFilesContext.Provider, { value: scope },
    createElement(TurnDeliverables, { files: [{ path: '/srv/repo/out.md' }], turnKey: 'turn-1' })))
}

afterEach(() => useBackend(false))

describe('TurnDeliverables external open', () => {
  it('offers to save a local copy for a deliverable on a remote backend', async () => {
    await useBackend(true)
    const html = render()
    expect(html).toContain('保存副本并打开')
    expect(html).not.toContain('用系统默认应用打开')
  })

  it('keeps the default-app wording for files this machine can reach', async () => {
    await useBackend(false)
    const html = render()
    expect(html).toContain('用系统默认应用打开')
    expect(html).not.toContain('保存副本并打开')
  })
})
