import { beforeEach, expect, it, vi } from 'vitest'
import { showError } from './core-store'
import { t } from './i18n'
import { typeWhenReady } from './terminal-typing'
import { terminalReady, typeIntoTerminal } from './components/terminal-surface'

vi.mock('./core-store', () => ({ showError: vi.fn() }))
vi.mock('./components/terminal-surface', () => ({ terminalReady: vi.fn(), typeIntoTerminal: vi.fn() }))

beforeEach(() => { vi.clearAllMocks() })

it('waits for the terminal prompt before typing a command that runs at once', async () => {
  vi.mocked(terminalReady).mockResolvedValue(true)
  vi.mocked(typeIntoTerminal).mockReturnValue(true)
  await typeWhenReady('session-1', 'pnpm test', true)
  expect(terminalReady).toHaveBeenCalledExactlyOnceWith('session-1')
  expect(typeIntoTerminal).toHaveBeenCalledExactlyOnceWith('session-1', 'pnpm test', true)
  expect(showError).not.toHaveBeenCalled()
})

it('keeps a paste-only block without Enter', async () => {
  vi.mocked(terminalReady).mockResolvedValue(true)
  vi.mocked(typeIntoTerminal).mockReturnValue(true)
  await typeWhenReady('session-1', 'cd web\nnpm test', false)
  expect(typeIntoTerminal).toHaveBeenCalledExactlyOnceWith('session-1', 'cd web\nnpm test', false)
  expect(showError).not.toHaveBeenCalled()
})

it('says the terminal is not ready when its prompt never appears', async () => {
  vi.mocked(terminalReady).mockResolvedValue(false)
  vi.mocked(typeIntoTerminal).mockReturnValue(true)
  await typeWhenReady('session-1', 'pnpm test', true)
  expect(typeIntoTerminal).not.toHaveBeenCalled()
  expect(showError).toHaveBeenCalledExactlyOnceWith(t('codeRun.terminalIsNotReadyTryAgainShortly'))
})

it('says the terminal is not ready when the shown terminal refuses input', async () => {
  vi.mocked(terminalReady).mockResolvedValue(true)
  vi.mocked(typeIntoTerminal).mockReturnValue(false)
  await typeWhenReady('session-1', 'pnpm test', true)
  expect(showError).toHaveBeenCalledExactlyOnceWith(t('codeRun.terminalIsNotReadyTryAgainShortly'))
})
