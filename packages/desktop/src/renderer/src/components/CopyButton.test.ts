import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { copyWithFeedback } from '../clipboard-copy'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { CopyButton } from './CopyButton'

describe('copy button', () => {
  it('shows the value it copies before its icon, where given one', () => {
    const html = renderToStaticMarkup(createElement(CopyButton, { text: '841ff28f0c', label: '复制完整 SHA' }, createElement('span', { className: 'mono' }, '841ff28f')))
    expect(html).toContain('class="copy-button copy-button-text"')
    expect(html).toContain('title="复制完整 SHA"')
    expect(html).toContain('<span class="mono">841ff28f</span><svg')
  })

  it('stays an icon alone otherwise', () => {
    expect(renderToStaticMarkup(createElement(CopyButton, { text: 'x' }))).toContain('class="copy-button"')
  })
})

describe('copy feedback', () => {
  const writeText = vi.fn()

  beforeEach(() => {
    writeText.mockReset()
    useCore.setState({ error: null })
    vi.stubGlobal('navigator', { clipboard: { writeText } })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports a refused copy instead of showing it as copied', async () => {
    writeText.mockRejectedValueOnce(new Error('clipboard denied'))
    const copied = vi.fn()

    await expect(copyWithFeedback('841ff28f0c', copied)).resolves.toBe(false)

    expect(copied).not.toHaveBeenCalled()
    expect(useCore.getState().error).toBe(t('fileActions.copyFailedTryAgain'))
  })

  it('shows copied only after the clipboard accepted the text', async () => {
    writeText.mockResolvedValueOnce(undefined)
    const copied = vi.fn()

    await expect(copyWithFeedback('841ff28f0c', copied)).resolves.toBe(true)

    expect(writeText).toHaveBeenCalledWith('841ff28f0c')
    expect(copied).toHaveBeenCalledOnce()
    expect(useCore.getState().error).toBeNull()
  })
})
