// Modified for Curia; see MODIFICATIONS.md.
import { useLayoutEffect } from 'react'
import { SlidingSegments } from './SlidingSegments'
import { t } from '../i18n'
import { switchDraftMode, useDiscussionsSupported, type DraftCarry, type DraftMode } from '../core-store'

let carrySlide: { from: DraftMode; to: DraftMode } | null = null

// The top of the new page: one agent, or several discussing. Switching takes along what was
// written and the projects. `blocked` says why the page cannot become a group chat now.
export function DraftModeSwitch({ mode, carry, blocked = null, disabled = false }: { mode: DraftMode; carry: () => DraftCarry; blocked?: string | null; disabled?: boolean }) {
  const supported = useDiscussionsSupported()
  const from = carrySlide?.to === mode ? carrySlide.from : undefined
  useLayoutEffect(() => { if (carrySlide?.to === mode) carrySlide = null }, [mode])
  if (!supported) return null
  const choose = (next: DraftMode) => {
    if (next === mode || disabled || (next !== 'single' && blocked)) return
    carrySlide = { from: mode, to: next }
    switchDraftMode(next, carry())
  }
  return (
    <div className="chat-draft-mode-bar">
      <SlidingSegments className="segmented chat-draft-mode" selection={mode} initialFrom={from} role="radiogroup" aria-label={t('DraftModeSwitch.label')}>
        <button type="button" role="radio" data-segment-value="single" aria-checked={mode === 'single'} disabled={disabled} onClick={() => choose('single')}>{t('DraftModeSwitch.single')}</button>
        {supported && <button type="button" role="radio" data-segment-value="group" aria-checked={mode === 'group'} aria-disabled={Boolean(blocked) || undefined} disabled={disabled} data-tooltip={blocked ?? undefined} onClick={() => choose('group')}>{t('DraftModeSwitch.group')}</button>}
      </SlidingSegments>
    </div>
  )
}
