// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { RotateLeftIcon } from './icons'
import { SlidingSegments } from './SlidingSegments'

export function SettingsRow({
  label,
  description,
  control
}: {
  label: ReactNode
  description?: ReactNode
  control: (labelId: string) => ReactNode
}) {
  const labelId = useId()
  return (
    <div className="settings-row">
      <div className="settings-row-text">
        <div id={labelId} className="settings-row-label">
          {label}
        </div>
        {description && <p className="settings-row-description">{description}</p>}
      </div>
      <div className="settings-row-control">{control(labelId)}</div>
    </div>
  )
}

// A card of rows, for a section that splits its settings by what they shape; untitled where the
// card heads itself.
export function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <section className="settings-subsection" aria-labelledby={title ? titleId : undefined}>
      {title && <h3 id={titleId} className="settings-subsection-title">{title}</h3>}
      <div className="settings-card">{children}</div>
    </section>
  )
}

// Only the selected radio is a tab stop; arrow keys move both focus and selection.
export function handleRadioKeys(event: KeyboardEvent<HTMLElement>) {
  const radios = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]:not(:disabled)'))
  const current = radios.findIndex(radio => radio === event.target)
  if (current < 0) return
  let next: number
  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowUp': next = (current - 1 + radios.length) % radios.length; break
    case 'ArrowRight':
    case 'ArrowDown': next = (current + 1) % radios.length; break
    case 'Home': next = 0; break
    case 'End': next = radios.length - 1; break
    default: return
  }
  event.preventDefault()
  radios[next]?.focus()
  radios[next]?.click()
}

export function Segmented<T extends string>({
  labelId,
  value,
  options,
  onChange,
  sliding = false
}: {
  labelId: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  sliding?: boolean
}) {
  const buttons = options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          tabIndex={option.value === value || (!options.some(item => item.value === value) && option === options[0]) ? 0 : -1}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))
  return sliding
    ? <SlidingSegments className="segmented" selection={value} role="radiogroup" aria-labelledby={labelId} onKeyDown={handleRadioKeys}>{buttons}</SlidingSegments>
    : <div className="segmented" role="radiogroup" aria-labelledby={labelId} onKeyDown={handleRadioKeys}>{buttons}</div>
}

export function Toggle({
  labelId,
  checked,
  onChange,
  disabled = false,
  title
}: {
  labelId: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  title?: string
}) {
  return (
    <label className="switch" title={title}>
      <input
        type="checkbox"
        role="switch"
        aria-labelledby={labelId}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="switch-track" aria-hidden="true" />
    </label>
  )
}

export function Stepper({
  labelId,
  value,
  min,
  max,
  unit,
  step = 1,
  onChange
}: {
  labelId: string
  value: number
  min: number
  max: number
  unit: string
  step?: number
  onChange: (value: number) => void | Promise<unknown>
}) {
  const pendingRef = useRef(false)
  const [pending, setPending] = useState(false)
  const change = (next: number) => {
    if (pendingRef.current) return
    const result = onChange(next)
    if (!result) return
    pendingRef.current = true
    setPending(true)
    const settle = () => { pendingRef.current = false; setPending(false) }
    void result.then(settle, settle)
  }
  return (
    <div className="stepper" role="group" aria-labelledby={labelId} aria-busy={pending}>
      <button type="button" aria-label={t('SettingsControls.decrease')} disabled={pending || value <= min} onClick={() => change(Math.max(min, Number((value - step).toFixed(2))))}>
        −
      </button>
      <output aria-live="polite">
        {value} {unit}
      </output>
      <button type="button" aria-label={t('SettingsControls.increase')} disabled={pending || value >= max} onClick={() => change(Math.min(max, Number((value + step).toFixed(2))))}>
        +
      </button>
    </div>
  )
}

// A control with a way back to its default beside it, shown once it is off the default; its room is
// kept meanwhile, so the control does not shift as it comes and goes.
export function Resettable({ changed, label, onReset, children }: { changed: boolean; label: string; onReset: () => void; children: ReactNode }) {
  return (
    <span className="settings-resettable">
      <button
        type="button"
        className="icon-button settings-reset"
        aria-label={t('SettingsControls.resetToDefault', { label: label })}
        data-tooltip={t('SettingsControls.resetToDefault_1523')}
        hidden={!changed}
        onClick={onReset}
      >
        <RotateLeftIcon />
      </button>
      {children}
    </span>
  )
}
