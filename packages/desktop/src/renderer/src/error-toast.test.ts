// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ErrorToast, ERROR_TOAST_DURATION_MS, scheduleErrorToastDismiss } from './components/ErrorToast'
import { humanizeRpcError, reasonText } from './labels'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const ZOD_ISSUES = '[{"origin":"string","inclusive":true,"path":["text"],"message":"Too small: expected string to have >=1 characters"}]'

it('humanizes a raw zod invalid-params payload instead of showing the machine JSON', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const html = renderToStaticMarkup(createElement(ErrorToast, { message: ZOD_ISSUES }))
  expect(html).toContain('提交内容有空项或格式不符')
  expect(html).not.toContain('Too small')
  expect(html).not.toContain('&quot;origin&quot;')
  // The raw issues stay available for debugging, in the console rather than the main text.
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('zod'), ZOD_ISSUES)
})

it('reasonText turns invalid-params into human text and leaves other reasons untouched', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  expect(reasonText('invalid-params', ZOD_ISSUES)).toContain('提交内容有空项或格式不符')
  expect(reasonText('invalid-params', ZOD_ISSUES)).not.toContain('Too small')
  expect(humanizeRpcError('磁盘空间不足')).toBe('磁盘空间不足')
  expect(humanizeRpcError('[not json')).toBe('[not json')
})

it('humanizes machine stacks and infra failures instead of dumping them on the user', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const plugin = 'Agent 没能以聊天界面启动: at async Entry.init (file:///C:/x/node_modules/@dsh-ssh/dsh-ssh/src/settings.js:9) import { settingsNamespace } does not provide an export named'
  expect(humanizeRpcError(plugin)).toContain('@dsh-ssh/dsh-ssh')
  expect(humanizeRpcError(plugin)).not.toContain('file:///')
  expect(humanizeRpcError('session/resume: Invalid params: session cwd does not match: C:/old')).toContain('工作目录已变更')
  expect(humanizeRpcError('TypeError: fetch failed: ECONNRESET')).toContain('网络或代理连接失败')
  const stack = 'Agent 没能以聊天界面启动: at async Entry.init (file:///C:/x/a.js:1:2)\n at async Promise.all (index 99)'
  expect(humanizeRpcError(stack)).toBe('Agent 没能以聊天界面启动')
})

it('shows private error details without an author contact or prefilled issue link', () => {
  const message = '私人项目 /repo/private 发送失败'
  const html = renderToStaticMarkup(createElement(ErrorToast, { message }))
  expect(html).toContain(message)
  expect(html).not.toContain('support-actions')
  expect(html).not.toContain('找作者')
  expect(html).not.toContain('GitHub Issue')
})

it('dismisses an error toast without user interaction', () => {
  vi.useFakeTimers()
  const dismiss = vi.fn()
  scheduleErrorToastDismiss(dismiss)

  vi.advanceTimersByTime(ERROR_TOAST_DURATION_MS - 1)
  expect(dismiss).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(dismiss).toHaveBeenCalledOnce()
})

it('cancels dismissal when a toast is replaced', () => {
  vi.useFakeTimers()
  const dismiss = vi.fn()
  const countdown = scheduleErrorToastDismiss(dismiss)

  countdown.cancel()
  vi.advanceTimersByTime(ERROR_TOAST_DURATION_MS)
  expect(dismiss).not.toHaveBeenCalled()
})

it('resumes the remaining time after interaction instead of restarting it', () => {
  vi.useFakeTimers()
  const dismiss = vi.fn()
  const countdown = scheduleErrorToastDismiss(dismiss)
  vi.advanceTimersByTime(2_000)
  countdown.pause()
  countdown.pause()
  vi.advanceTimersByTime(10_000)
  expect(dismiss).not.toHaveBeenCalled()
  countdown.resume()
  countdown.resume()
  vi.advanceTimersByTime(999)
  expect(dismiss).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(dismiss).toHaveBeenCalledOnce()
})
