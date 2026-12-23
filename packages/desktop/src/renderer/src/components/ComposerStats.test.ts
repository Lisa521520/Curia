// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { generate, parse, walk, type Atrule, type Rule } from 'css-tree'
import { describe, expect, it } from 'vitest'

const css = parse(readFileSync(new URL('../styles.css', import.meta.url), 'utf8'))

function declarations(block: Rule['block'] | Atrule['block']): Record<string, string> {
  const found: Record<string, string> = {}
  if (!block) return found
  for (const node of block.children) {
    if (node.type === 'Declaration') found[node.property] = generate(node.value)
  }
  return found
}

// A selector may head several rules (the context reading does); merge them in source order.
function rule(selector: string): Record<string, string> {
  const found: Record<string, string> = {}
  let matched = false
  walk(css, {
    visit: 'Rule',
    enter(node) {
      if (node.prelude.type !== 'SelectorList') return
      if (!node.prelude.children.toArray().some((item) => generate(item) === selector)) return
      matched = true
      Object.assign(found, declarations(node.block))
    }
  })
  if (!matched) throw new Error(`missing rule: ${selector}`)
  return found
}

function tryRule(name: string): Record<string, string> {
  let found: Record<string, string> | null = null
  walk(css, {
    visit: 'Atrule',
    enter(node) {
      if (node.name !== 'position-try' || !node.prelude || generate(node.prelude) !== name) return
      found = declarations(node.block)
    }
  })
  if (!found) throw new Error(`missing @position-try ${name}`)
  return found
}

describe('composer statistics card placement', () => {
  it.each(['activity', 'usage', 'context'])('anchors the %s card to its own reading', (stat) => {
    const anchor = `--composer-stat-${stat}`
    expect(rule(`.composer-stat[data-composer-stat="${stat}"]`)['anchor-name']).toBe(anchor)
    expect(rule(`.composer-stat-dialog[data-composer-stat-dialog="${stat}"]`)['position-anchor']).toBe(anchor)
  })

  it('opens each card above its reading with the left edges aligned', () => {
    expect(rule('.composer-stat-dialog')).toMatchObject({
      position: 'fixed',
      left: 'anchor(left)',
      right: 'auto',
      bottom: 'calc(anchor(top) + 8px)'
    })
  })

  it('keeps a card that would cross the window edge inside the window', () => {
    const dialog = rule('.composer-stat-dialog')
    expect(dialog['min-width']).toBe('min(320px,calc(100vw - 24px))')
    expect(dialog['max-width']).toBe('min(380px,calc(100vw - 24px))')
    expect(dialog['position-try-fallbacks']).toBe('--composer-stat-window')
    expect(tryRule('--composer-stat-window')).toMatchObject({ left: 'auto', right: '12px' })
    expect(rule('.composer-context-dialog').width).toBe('min(310px,calc(100vw - 24px))')
  })
})
