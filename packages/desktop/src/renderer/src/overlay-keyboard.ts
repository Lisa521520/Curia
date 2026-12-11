// Top-layer menus may be lifted and portalled through different DOM ancestors.
// Their order of appearance, rather than listener registration at document bubble, owns Escape.
type Overlay = { element: HTMLElement; onEscape: () => void }
const layers: Overlay[] = []

export function topKeyboardOverlay(): HTMLElement | undefined {
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i]!
    if (layer.element.isConnected) return layer.element
  }
  return undefined
}

export function hasKeyboardOverlay(): boolean {
  return topKeyboardOverlay() !== undefined
}

function escapeTop(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
  const element = topKeyboardOverlay()
  const layer = layers.findLast((entry) => entry.element === element)
  if (!layer) return
  event.preventDefault()
  event.stopImmediatePropagation()
  layer.onEscape()
}

export function registerKeyboardOverlay(element: HTMLElement, onEscape: () => void): () => void {
  const layer = { element, onEscape }
  layers.push(layer)
  if (layers.length === 1) document.addEventListener('keydown', escapeTop, true)
  return () => {
    const index = layers.indexOf(layer)
    if (index !== -1) layers.splice(index, 1)
    if (layers.length === 0) document.removeEventListener('keydown', escapeTop, true)
  }
}
