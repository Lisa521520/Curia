// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Environment, ExternalSession, RpcConnection } from '@antumi/protocol'
import type { StateCreator } from 'zustand'
import { useCore } from '../core-store'
import { RESCAN_INTERVAL_MS, useExternalSessions } from '../external-sessions'
import { setLocale, t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { DraftHistorySessions, environmentScanState, HistorySessionsSettings } from './ResumableSessions'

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

const rpc: RpcConnection = { features: ['session-import'], call: async () => ({ sessions: [] }), close() {}, closed: new Promise(() => {}) } as unknown as RpcConnection
const otherRpc = { features: ['session-import'], call: async () => ({ sessions: [] }), close() {}, closed: new Promise(() => {}) } as unknown as RpcConnection
const session: ExternalSession = {
  agent: 'codex', sessionId: 'session-1', cwd: '/work', title: 'Curia notes', firstPrompt: 'notes',
  startedAt: 1, updatedAt: 2, status: 'new', conversationId: null, problem: null, continuation: 'native'
}
const stale = () => Date.now() - RESCAN_INTERVAL_MS - 1
const settledEmpty = (loadedAt = Date.now()) => {
  useCore.setState({ rpc })
  useExternalSessions.setState({ sessions: [], loading: false, failed: false, owner: rpc, loadedAt }, true)
}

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

describe('environment scan state', () => {
  const cached: Environment = { checks: [{ tool: 'codex', status: 'ok', version: null, path: null, signedIn: true }], searchPath: [], checkedAt: 0 }

  it('separates a pending scan from a failed one and keeps a cached environment usable', () => {
    expect(environmentScanState(false, null, 'scan failed', true)).toBe('unsupported')
    expect(environmentScanState(true, null, null, false)).toBe('pending')
    expect(environmentScanState(true, null, 'scan failed', false)).toBe('failed')
    expect(environmentScanState(true, null, null, true)).toBe('failed')
    expect(environmentScanState(true, cached, null, false)).toBe('ready')
    expect(environmentScanState(true, cached, 'scan failed', true)).toBe('cached-failed')
  })
})

describe('environment scan failure', () => {
  const cached: Environment = { checks: [{ tool: 'codex', status: 'ok', version: null, path: null, signedIn: true }], searchPath: [], checkedAt: 0 }
  const environmentRpc = { ...rpc, features: ['session-import', 'environment'] } as unknown as RpcConnection
  function settledEnvironment(environment: Environment | null, error: string | null, sessions: ExternalSession[] = [], environmentSettled = true): void {
    useCore.setState({ rpc: environmentRpc, environment, environmentSettled, environmentError: error })
    useExternalSessions.setState({ sessions, loading: false, failed: false, owner: environmentRpc, loadedAt: Date.now() }, true)
  }

  it('waits while the environment scan is pending, then reports a failure instead of an endless skeleton', () => {
    settledEnvironment(null, null, [], false)
    const pending = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(pending).toContain('chat-draft-history-skeleton')
    expect(pending).not.toContain(t('ResumableSessions.environmentFailed'))
    expect(pending).not.toContain(t('ResumableSessions.empty'))

    useCore.setState({ environmentSettled: true, environmentError: 'scan failed' })
    const failed = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(failed).not.toContain('chat-draft-history-skeleton')
    expect(failed).toContain(t('ResumableSessions.environmentFailed'))
    expect(failed).toContain(t('InstalledAgentsSettings.scanAgain'))
    expect(failed).not.toContain(t('ResumableSessions.empty'))
    expect(failed).not.toContain(t('SetupGuide.findingSessions'))
  })

  it('reports the environment failure without waiting for the history read', () => {
    useCore.setState({ rpc: environmentRpc, environment: null, environmentSettled: true, environmentError: 'scan failed' })
    useExternalSessions.setState({ sessions: null, loading: false, failed: false }, true)
    const draft = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(draft).toContain(t('ResumableSessions.environmentFailed'))
    expect(draft).not.toContain('chat-draft-history-skeleton')
    expect(draft).not.toContain(t('ResumableSessions.empty'))

    useCore.setState({ settingsOpen: true })
    const settings = renderToStaticMarkup(createElement(HistorySessionsSettings))
    expect(settings).toContain(t('ResumableSessions.environmentFailed'))
    expect(settings).not.toContain(t('SetupGuide.findingSessions'))
    expect(settings).not.toContain(t('ResumableSessions.empty'))
  })

  it('does not call history empty or list sessions it cannot judge when the environment scan failed', () => {
    settledEnvironment(null, 'scan failed', [session])
    useCore.setState({ settingsOpen: true })
    const page = renderToStaticMarkup(createElement(HistorySessionsSettings))
    expect(page).toContain(t('ResumableSessions.environmentFailed'))
    expect(page).toContain(t('InstalledAgentsSettings.scanAgain'))
    expect(page).not.toContain(t('ResumableSessions.empty'))
    expect(page).not.toContain(t('SetupGuide.findingSessions'))
    expect(page).not.toContain(session.title)
  })

  it('reports a failure when the scan settled without a result', () => {
    settledEnvironment(null, null)
    const draft = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(draft).toContain(t('ResumableSessions.environmentFailed'))
    expect(draft).not.toContain('chat-draft-history-skeleton')
    expect(draft).not.toContain(t('ResumableSessions.empty'))

    useCore.setState({ settingsOpen: true })
    const settings = renderToStaticMarkup(createElement(HistorySessionsSettings))
    expect(settings).toContain(t('ResumableSessions.environmentFailed'))
    expect(settings).not.toContain(t('ResumableSessions.empty'))
  })

  it('keeps cached history rows in settings and reports a failed refresh', () => {
    settledEnvironment(cached, 'scan failed', [session])
    useCore.setState({ settingsOpen: true })
    const page = renderToStaticMarkup(createElement(HistorySessionsSettings))
    expect(page).toContain(session.title)
    expect(page).toContain(t('ResumableSessions.environmentRefreshFailed'))
    expect(page).toContain(t('InstalledAgentsSettings.scanAgain'))
    expect(page).not.toContain(t('ResumableSessions.loadFailed'))
    expect(page).not.toContain(t('ResumableSessions.empty'))
  })

  it('reports a failed refresh beside an empty cached history in settings', () => {
    settledEnvironment({ checks: [{ tool: 'codex', status: 'missing', version: null, path: null, signedIn: null }], searchPath: [], checkedAt: 0 }, 'scan failed', [session])
    useCore.setState({ settingsOpen: true })
    const page = renderToStaticMarkup(createElement(HistorySessionsSettings))
    expect(page).toContain(t('ResumableSessions.environmentRefreshFailed'))
    expect(page).toContain(t('InstalledAgentsSettings.scanAgain'))
    expect(page).toContain(t('ResumableSessions.empty'))
    expect(page).not.toContain(t('ResumableSessions.loadFailed'))
    expect(page).not.toContain(session.title)
  })

  it('keeps cached history rows in the draft history when a refresh fails', () => {
    settledEnvironment(cached, 'scan failed', [session])
    const page = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(page).toContain(session.title)
    expect(page).not.toContain('chat-draft-history-skeleton')
    expect(page).not.toContain(t('ResumableSessions.loadFailed'))
    expect(page).not.toContain(t('ResumableSessions.empty'))
  })
})

describe('history scan freshness', () => {
  it('keeps a cached empty history pending until the overdue refresh has answered', () => {
    settledEmpty(stale())
    const overdue = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(overdue).toContain('chat-draft-history-skeleton')
    expect(overdue).not.toContain(t('ResumableSessions.empty'))

    useExternalSessions.setState({ loading: true })
    const refreshing = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(refreshing).toContain('chat-draft-history-skeleton')
    expect(refreshing).not.toContain(t('ResumableSessions.empty'))

    useExternalSessions.setState({ loading: false, loadedAt: Date.now() })
    const answered = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(answered).not.toContain('chat-draft-history-skeleton')
    expect(answered).toContain(t('ResumableSessions.empty'))
  })

  it('shows an empty history directly when this connection has a fresh scan', () => {
    settledEmpty()
    const page = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(page).toContain(t('ResumableSessions.empty'))
    expect(page).not.toContain('chat-draft-history-skeleton')
  })

  it('waits for an overdue refresh in settings instead of calling the cached empty list empty', () => {
    settledEmpty(stale())
    useCore.setState({ settingsOpen: true })
    const overdue = renderToStaticMarkup(createElement(HistorySessionsSettings))
    expect(overdue).toContain(t('SetupGuide.findingSessions'))
    expect(overdue).not.toContain(t('ResumableSessions.empty'))

    useExternalSessions.setState({ loadedAt: Date.now() })
    const answered = renderToStaticMarkup(createElement(HistorySessionsSettings))
    expect(answered).toContain(t('ResumableSessions.empty'))
    expect(answered).not.toContain(t('SetupGuide.findingSessions'))
  })

  it('keeps cached rows visible during a refresh and reports a failed refresh beside them', () => {
    useCore.setState({ rpc })
    useExternalSessions.setState({ sessions: [session], loading: true, failed: false, owner: rpc, loadedAt: undefined }, true)
    const refreshing = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(refreshing).toContain(session.title)
    expect(refreshing).not.toContain('chat-draft-history-skeleton')
    expect(refreshing).not.toContain(t('ResumableSessions.loadFailed'))

    useExternalSessions.setState({ loading: false, failed: true, loadedAt: Date.now() })
    const failed = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(failed).toContain(session.title)
    expect(failed).toContain(t('ResumableSessions.loadFailed'))
    expect(failed).toContain(t('Common.retry'))
    expect(failed).not.toContain(t('ResumableSessions.empty'))
  })

  it('reports a failed refresh beside cached rows in settings', () => {
    useCore.setState({ rpc, settingsOpen: true })
    useExternalSessions.setState({ sessions: [session], loading: false, failed: true, owner: rpc, loadedAt: Date.now() }, true)
    const page = renderToStaticMarkup(createElement(HistorySessionsSettings))
    expect(page).toContain(session.title)
    expect(page).toContain(t('ResumableSessions.loadFailed'))
    expect(page).toContain(t('Common.retry'))
    expect(page).not.toContain(t('ResumableSessions.empty'))
  })

  it('waits for the new connection instead of reporting the previous connection’s failure', () => {
    useCore.setState({ rpc })
    useExternalSessions.setState({ sessions: [], loading: false, failed: true, owner: otherRpc, loadedAt: Date.now() }, true)
    const page = renderToStaticMarkup(createElement(DraftHistorySessions))
    expect(page).toContain('chat-draft-history-skeleton')
    expect(page).not.toContain(t('ResumableSessions.loadFailed'))
  })
})
