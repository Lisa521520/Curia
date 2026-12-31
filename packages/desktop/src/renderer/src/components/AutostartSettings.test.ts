import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { CloseBehavior, CloseBehaviorState } from '../../../shared/close-behavior'
import { retryCloseBehavior, startCloseBehavior, updateCloseBehavior } from '../close-behavior'
import { setLocale, t } from '../i18n'
import { AutostartSettings, AutostartSettingsView, type AutostartSettingsViewProps } from './AutostartSettings'

const bridge = vi.hoisted(() => ({
  getCloseBehavior: vi.fn<() => Promise<CloseBehaviorState>>(),
  setCloseBehavior: vi.fn<(behavior: CloseBehavior) => Promise<CloseBehaviorState>>(),
  onCloseBehaviorChanged: vi.fn<(listener: (behavior: CloseBehavior) => void) => () => void>(() => () => {}),
  onCloseConfirmRequest: vi.fn<(listener: () => void) => () => void>(() => () => {}),
  respondCloseConfirm: vi.fn<() => Promise<void>>(async () => {})
}))

vi.mock('../desktop-bridge', () => ({
  getAutostartState: async () => ({ supported: false, enabled: false }),
  setAutostartEnabled: async (enabled: boolean) => ({ supported: false, enabled }),
  getCloseBehavior: () => bridge.getCloseBehavior(),
  setCloseBehavior: (behavior: CloseBehavior) => bridge.setCloseBehavior(behavior),
  respondCloseConfirm: () => bridge.respondCloseConfirm(),
  onCloseBehaviorChanged: (listener: (behavior: CloseBehavior) => void) => bridge.onCloseBehaviorChanged(listener),
  onCloseConfirmRequest: (listener: () => void) => bridge.onCloseConfirmRequest(listener)
}))

// Read the live stores when rendering on the server, as the other component tests do.
vi.mock('zustand', async (original) => {
  const actual = await original<typeof import('zustand')>()
  return {
    ...actual,
    create: <T>() => (initializer: StateCreator<T>) => {
      const store = actual.create(initializer)
      return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
    }
  }
})

const baseProps: AutostartSettingsViewProps = {
  english: false,
  state: { supported: true, enabled: false },
  busy: false,
  failed: false,
  closeSupported: true,
  closeBehavior: 'ask',
  closeSaving: false,
  closeFailed: false,
  onUpdate: () => {},
  onChooseClose: () => {},
  onRetryClose: () => {}
}

const closeLabels = ['最小化到托盘', '每次询问', '直接退出'] as const
const renderView = (props: Partial<AutostartSettingsViewProps> = {}) =>
  renderToStaticMarkup(createElement(AutostartSettingsView, { ...baseProps, ...props }))
const renderSettings = () => renderToStaticMarkup(createElement(AutostartSettings))
const optionButton = (html: string, label: string) => new RegExp(`<button[^>]*>${label}</button>`).exec(html)?.[0] ?? ''

beforeEach(() => {
  setLocale('zh-CN')
  bridge.getCloseBehavior.mockReset().mockResolvedValue({ supported: true, behavior: 'ask' })
  bridge.setCloseBehavior.mockReset().mockImplementation(async (behavior) => ({ supported: true, behavior }))
  bridge.onCloseBehaviorChanged.mockClear()
  bridge.onCloseConfirmRequest.mockClear()
  bridge.respondCloseConfirm.mockReset().mockResolvedValue(undefined)
})

describe('close behavior settings view', () => {
  it('shows the choices with the saved behavior selected and no failure', () => {
    const html = renderView()
    expect(html).toContain('关闭窗口时')
    for (const label of closeLabels) expect(html).toContain(`>${label}<`)
    expect(html).toMatch(/aria-checked="true"[^>]*>每次询问</)
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('Common.retry'))
    for (const label of closeLabels) expect(optionButton(html, label)).not.toContain('disabled=""')
  })

  it('shows a readable failure with a retry after the save rolled back, keeping the choices usable', () => {
    const html = renderView({ closeFailed: true })
    expect(html).toContain('role="alert"')
    expect(html).toContain('修改关闭窗口时的行为失败，请重试。')
    expect(html).toContain(`>${t('Common.retry')}</button>`)
    expect(html).toMatch(/aria-checked="true"[^>]*>每次询问</)
    for (const label of closeLabels) {
      expect(optionButton(html, label)).not.toContain('disabled=""')
    }
    expect(html).not.toContain('修改开机自启动失败')
  })

  it('uses English failure copy and retry label in English mode', () => {
    setLocale('en')
    const html = renderView({ english: true, closeFailed: true })
    expect(html).toContain('Could not change what happens when the window closes. Try again.')
    expect(html).toContain(`>${t('Common.retry')}</button>`)
    expect(html).toContain('>Retry</button>')
    expect(html).not.toContain('修改关闭窗口时的行为失败')
  })

  it('disables every choice and marks the group busy while a save is in flight', () => {
    const html = renderView({ closeSaving: true, closeBehavior: 'quit' })
    expect(html).toContain('aria-busy="true"')
    expect(html).toMatch(/aria-checked="true"[^>]*>直接退出</)
    for (const label of closeLabels) {
      expect(optionButton(html, label)).toContain('disabled=""')
    }
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('Common.retry'))
  })

  it('keeps the startup failure copy separate and hides the close row when unsupported', () => {
    const startupFailed = renderView({ failed: true })
    expect(startupFailed).toContain('role="alert"')
    expect(startupFailed).toContain('修改开机自启动失败，请重试。')
    expect(startupFailed).not.toContain('修改关闭窗口时的行为失败')

    const unsupported = renderView({ closeSupported: false })
    expect(unsupported).not.toContain('关闭窗口时')
    expect(unsupported).not.toContain(t('Common.retry'))
  })
})

describe('AutostartSettings close behavior wiring', () => {
  it('surfaces a failed save, retries it, and disables the choices while the retry is in flight', async () => {
    startCloseBehavior()
    await vi.waitFor(() => expect(renderSettings()).toContain('关闭窗口时'))
    expect(renderSettings()).toMatch(/aria-checked="true"[^>]*>每次询问</)

    bridge.setCloseBehavior.mockResolvedValueOnce({ supported: false, behavior: 'ask' })
    await expect(updateCloseBehavior('tray')).resolves.toEqual({ ok: false, error: 'failed' })
    const failedHtml = renderSettings()
    expect(failedHtml).toContain('role="alert"')
    expect(failedHtml).toContain('修改关闭窗口时的行为失败，请重试。')
    expect(failedHtml).toContain(`>${t('Common.retry')}</button>`)
    expect(failedHtml).toMatch(/aria-checked="true"[^>]*>每次询问</)
    for (const label of closeLabels) {
      expect(optionButton(failedHtml, label)).not.toContain('disabled=""')
    }

    bridge.setCloseBehavior.mockResolvedValueOnce({ supported: true, behavior: 'tray' })
    await expect(retryCloseBehavior()).resolves.toEqual({ ok: true })
    const recoveredHtml = renderSettings()
    expect(recoveredHtml).not.toContain('role="alert"')
    expect(recoveredHtml).not.toContain('修改关闭窗口时的行为失败')
    expect(recoveredHtml).toMatch(/aria-checked="true"[^>]*>最小化到托盘</)

    let settle: ((state: CloseBehaviorState) => void) | undefined
    bridge.setCloseBehavior.mockImplementationOnce(() => new Promise((resolve) => { settle = resolve }))
    const pending = updateCloseBehavior('quit')
    const busyHtml = renderSettings()
    expect(busyHtml).toContain('aria-busy="true"')
    expect(busyHtml).toMatch(/aria-checked="true"[^>]*>直接退出</)
    for (const label of closeLabels) {
      expect(optionButton(busyHtml, label)).toContain('disabled=""')
    }
    expect(busyHtml).not.toContain('role="alert"')
    settle?.({ supported: true, behavior: 'quit' })
    await expect(pending).resolves.toEqual({ ok: true })
    expect(renderSettings()).not.toContain('aria-busy="true"')
  })
})
