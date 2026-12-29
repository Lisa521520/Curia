// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RpcConnection } from '@antumi/protocol'
import type { StateCreator } from 'zustand'
import { useCore } from '../core-store'
import { useExternalSessions } from '../external-sessions'
import { setLocale, t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { DraftHistorySessions, HistorySessionsSettings } from './ResumableSessions'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  const values = new Map<string, string>()
  const localStorage = {
    get length() { return values.size },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, String(value)) },
    removeItem: (key: string) => { values.delete(key) },
    clear: () => { values.clear() }
  }
  vi.stubGlobal('window', { antumi: undefined, matchMedia, localStorage, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Windows', platform: 'Win32', languages: ['en-US'] })
})

vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

beforeEach(() => {
  setLocale('en')
  useCore.setState({
    ...useCore.getInitialState(),
    connection: 'connected',
    environment: { checks: [{ tool: 'codex', status: 'ok', version: null, path: null, signedIn: true }], searchPath: [], checkedAt: 0 }
  }, true)
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  useExternalSessions.setState({ sessions: [], loading: false, failed: true }, true)
})

describe('history scan failure', () => {
  it('says the scan failed and offers a retry in settings instead of an empty history', () => {
    const page = renderToStaticMarkup(createElement(HistorySessionsSettings))
    expect(page).toContain(t('ResumableSessions.loadFailed'))
    expect(page).toContain(t('Common.retry'))
    expect(page).not.toContain(t('ResumableSessions.empty'))
  })

  it('says the scan failed and offers a retry in the draft history', () => {
    const page = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(page).toContain(t('ResumableSessions.loadFailed'))
    expect(page).toContain(t('Common.retry'))
    expect(page).not.toContain(t('ResumableSessions.empty'))
  })

  it('reports a failed scan in settings even when no cached sessions exist', () => {
    useExternalSessions.setState({ sessions: null, loading: false, failed: true }, true)
    const page = renderToStaticMarkup(createElement(HistorySessionsSettings))
    expect(page).toContain(t('ResumableSessions.loadFailed'))
    expect(page).toContain(t('Common.retry'))
    expect(page).not.toContain(t('SetupGuide.findingSessions'))
  })

  it('uses history wording rather than setup-guide progress when disconnected', () => {
    useCore.setState({ connection: 'connecting' })
    useExternalSessions.setState({ sessions: null, loading: false, failed: false }, true)
    const page = renderToStaticMarkup(createElement(HistorySessionsSettings))
    expect(page).toContain(t('ResumableSessions.disconnected'))
    expect(page).not.toContain(t('SetupGuide.disconnected'))
  })

  it('holds an empty history until this connection has finished its scan', () => {
    const rpc = { features: ['session-import'], call: async () => ({ sessions: [] }), close() {}, closed: new Promise(() => {}) } as unknown as RpcConnection
    useCore.setState({ rpc })
    useExternalSessions.setState({ sessions: [], loading: false, failed: false }, true)
    const pending = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(pending).toContain('chat-draft-history-skeleton')
    expect(pending).not.toContain(t('ResumableSessions.empty'))

    useExternalSessions.setState({ owner: rpc })
    const settled = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(settled).toContain(t('ResumableSessions.empty'))
  })
})
