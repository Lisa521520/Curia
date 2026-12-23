// Native popovers sit in the browser's top layer, outside scroll containers and stacking contexts.
// The old CSS tooltips remain a fallback if the runtime does not support popovers.
type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number }
type Size = { width: number; height: number }

type DescribedElement = Pick<HTMLElement, 'getAttribute' | 'setAttribute' | 'removeAttribute'>

export function addTooltipDescription(tooltipId: string, target: DescribedElement): void {
  const ids = new Set((target.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean))
  ids.add(tooltipId)
  target.setAttribute('aria-describedby', [...ids].join(' '))
}

export function removeTooltipDescription(tooltipId: string, target: DescribedElement): void {
  const ids = (target.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== tooltipId)
  if (ids.length) target.setAttribute('aria-describedby', ids.join(' '))
  else target.removeAttribute('aria-describedby')
}

export function tooltipPosition(anchor: Rect, tip: Size, viewport: Size, side = '', align = ''): { left: number; top: number } {
  const gap = 6
  const margin = 4
  if (side === 'right') {
    const right = anchor.right + 8
    const left = right + tip.width <= viewport.width - margin ? right : anchor.left - tip.width - 8
    return { left: clamp(left, tip.width, viewport.width, margin), top: clamp(anchor.top + (anchor.height - tip.height) / 2, tip.height, viewport.height, margin) }
  }
  const above = side === 'top' || side === 'top-end'
  const preferred = above ? anchor.top - tip.height - gap : anchor.bottom + gap
  const alternative = above ? anchor.bottom + gap : anchor.top - tip.height - gap
  const fits = (y: number) => y >= margin && y + tip.height <= viewport.height - margin
  const top = fits(preferred) || !fits(alternative) ? preferred : alternative
  const left = side === 'top' || align === 'start' ? anchor.left : anchor.right - tip.width
  return { left: clamp(left, tip.width, viewport.width, margin), top: clamp(top, tip.height, viewport.height, margin) }
}
function clamp(value: number, size: number, extent: number, margin: number): number {
  return Math.max(margin, Math.min(value, extent - size - margin))
}

export function startTooltipLayer(): () => void {
  if (typeof document === 'undefined' || typeof HTMLElement.prototype.showPopover !== 'function') return () => {}
  const root = document.documentElement
  if (root.hasAttribute('data-tooltip-layer')) return () => {}
  const tooltip = document.createElement('div')
  tooltip.className = 'global-tooltip'
  tooltip.setAttribute('popover', 'manual')
  tooltip.setAttribute('role', 'tooltip')
  tooltip.id = 'curia-global-tooltip'
  tooltip.setAttribute('aria-hidden', 'true')
  document.body.append(tooltip)
  root.setAttribute('data-tooltip-layer', '')
  let active: HTMLElement | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let keyboard = false
  let watch: MutationObserver | null = null
  let detachWatch: MutationObserver | null = null

  function allowed(target: HTMLElement): boolean {
    if (!target.isConnected || !target.dataset.tooltip?.trim()) return false
    if (target.getAttribute('aria-expanded') === 'true' && !target.closest('.sidebar-navigation-footer')) return false
    if (target.classList.contains('sidebar-search-toggle') && target.getAttribute('aria-pressed') === 'true') return false
    return true
  }
  function find(target: EventTarget | null): HTMLElement | null {
    const found = target instanceof Element ? target.closest<HTMLElement>('[data-tooltip]') : null
    return found && allowed(found) ? found : null
  }
  function hide() {
    if (timer !== null) clearTimeout(timer)
    timer = null
    watch?.disconnect()
    watch = null
    detachWatch?.disconnect()
    detachWatch = null
    if (active) removeTooltipDescription(tooltip.id, active)
    active = null
    keyboard = false
    tooltip.setAttribute('aria-hidden', 'true')
    if (tooltip.matches(':popover-open')) tooltip.hidePopover()
  }
  function update() {
    const target = active
    if (!target || !allowed(target)) { hide(); return }
    const rect = target.getBoundingClientRect()
    if (!rect.width || !rect.height) { hide(); return }
    tooltip.textContent = target.dataset.tooltip!
    tooltip.dataset.multiline = target.classList.contains('chat-pinned-command') ? 'true' : 'false'
    const side = target.closest('.browser-address') ? 'top-end' : target.dataset.tooltipSide
    const { width, height } = tooltip.getBoundingClientRect()
    const { left, top } = tooltipPosition(rect, { width, height }, { width: window.innerWidth, height: window.innerHeight }, side, target.dataset.tooltipAlign)
    tooltip.style.left = `${left}px`
    tooltip.style.top = `${top}px`
  }
  function schedule(target: HTMLElement, byKeyboard = false) {
    if (target === active && keyboard === byKeyboard) return
    hide()
    active = target
    keyboard = byKeyboard
    timer = setTimeout(() => {
      timer = null
      if (active !== target || !allowed(target) || !(byKeyboard ? target.matches(':focus-visible') : target.matches(':hover'))) { hide(); return }
      // Populate before measuring the shown popover. The browser's top layer clips only at the viewport.
      tooltip.textContent = target.dataset.tooltip!
      tooltip.dataset.multiline = target.classList.contains('chat-pinned-command') ? 'true' : 'false'
      try { tooltip.showPopover() } catch { hide(); return }
      addTooltipDescription(tooltip.id, target)
      tooltip.setAttribute('aria-hidden', 'false')
      update()
      if (active !== target || !tooltip.matches(':popover-open')) return
      watch = new MutationObserver(update)
      watch.observe(target, { attributes: true, attributeFilter: ['data-tooltip', 'aria-expanded', 'aria-pressed'] })
      // Removing the hovered control, or an ancestor holding it, must release the tooltip even
      // when the browser does not synthesize a pointerover for whatever is left underneath.
      detachWatch = new MutationObserver(() => {
        if (active === target && !target.isConnected) hide()
      })
      detachWatch.observe(document.body, { childList: true, subtree: true })
    }, 300)
  }
  const over = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    const target = find(event.target)
    if (target) schedule(target)
    else if (!keyboard) hide()
  }
  const out = (event: PointerEvent) => {
    if (keyboard || !active) return
    const next = find(event.relatedTarget)
    if (next === active) return
    hide()
  }
  const focus = (event: FocusEvent) => {
    const target = find(event.target)
    if (target?.matches(':focus-visible')) schedule(target, true)
  }
  const blur = (event: FocusEvent) => {
    if (keyboard && active && event.target instanceof Node && active.contains(event.target)) hide()
  }
  const key = (event: KeyboardEvent) => { if (event.key === 'Escape') hide() }
  document.addEventListener('pointerover', over, true)
  document.addEventListener('pointerout', out, true)
  document.addEventListener('pointerdown', hide, true)
  document.addEventListener('focusin', focus, true)
  document.addEventListener('focusout', blur, true)
  document.addEventListener('keydown', key, true)
  document.addEventListener('scroll', hide, true)
  window.addEventListener('resize', hide)
  window.addEventListener('blur', hide)
  return () => {
    hide()
    tooltip.remove()
    root.removeAttribute('data-tooltip-layer')
    document.removeEventListener('pointerover', over, true)
    document.removeEventListener('pointerout', out, true)
    document.removeEventListener('pointerdown', hide, true)
    document.removeEventListener('focusin', focus, true)
    document.removeEventListener('focusout', blur, true)
    document.removeEventListener('keydown', key, true)
    document.removeEventListener('scroll', hide, true)
    window.removeEventListener('resize', hide)
    window.removeEventListener('blur', hide)
  }
}
