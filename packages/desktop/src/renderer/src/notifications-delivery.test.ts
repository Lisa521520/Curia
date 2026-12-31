import { afterEach, expect, it, vi } from 'vitest'
import type { Notice } from './attention'
import { notify } from './desktop-bridge'
import { startNotifications } from './notifications'
import { useCore } from './core-store'
import { usePreferences } from './preferences'

const notice: Notice = { title: 'Curia', body: 'Finished', target: { kind: 'conversation', id: '11111111-1111-4111-8111-111111111111' } }

afterEach(() => vi.unstubAllGlobals())

it('takes the system notification result from main and treats every other answer as not delivered', async () => {
  const send = vi.fn<(notice: unknown) => Promise<unknown>>()
  vi.stubGlobal('window', { antumi: { notify: send } })

  send.mockResolvedValue(true)
  expect(await notify(notice)).toBe(true)
  send.mockResolvedValue(false)
  expect(await notify(notice)).toBe(false)
  send.mockResolvedValue(undefined)
  expect(await notify(notice)).toBe(false)
  send.mockRejectedValue(new Error('main closed'))
  expect(await notify(notice)).toBe(false)

  vi.stubGlobal('window', {})
  expect(await notify(notice)).toBe(false)
})

it('tries a quota notice again when the system did not confirm showing it, leaving unread state alone', async () => {
  const send = vi.fn<(notice: unknown) => Promise<unknown>>()
  send.mockResolvedValueOnce(false).mockResolvedValue(true)
  vi.stubGlobal('window', { antumi: { notify: send, setBadge: vi.fn(async () => {}), onNotificationClick: vi.fn() } })
  vi.stubGlobal('document', { hasFocus: () => false })
  usePreferences.setState({ notifications: true, quotaAdvice: true })
  startNotifications()

  const now = Date.now()
  const weekly = { kind: 'weekly' as const, model: null, usedPercent: 30, windowMinutes: 10_080, resetsAt: now + 12 * 3_600_000 }
  const session = { kind: 'session' as const, model: null, usedPercent: 10, windowMinutes: 300, resetsAt: now + 2 * 3_600_000 }
  const usage = (used: number) => ({
    claude: { agent: 'claude' as const, status: 'ok' as const, windows: [{ ...session, usedPercent: used }, weekly], plan: null, error: null, updatedAt: now, resetCredits: null }
  })
  const unread = useCore.getState().unseen

  useCore.setState({ usage: usage(10) })
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1))
  await new Promise((resolve) => setTimeout(resolve, 0))
  // The failed attempt must not mark the advice as told: the next usage reading tells it again.
  useCore.setState({ usage: usage(11) })
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2))

  expect(send.mock.calls[0]?.[0]).toMatchObject({ target: { kind: 'usage', agent: 'claude' } })
  expect(send.mock.calls[1]?.[0]).toMatchObject({ target: { kind: 'usage', agent: 'claude' } })
  expect(useCore.getState().unseen).toBe(unread)
})
