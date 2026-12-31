// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { generate, parse, walk, type Atrule, type Rule } from 'css-tree'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { BranchStatus, shouldReserveBranchSlot } from './BranchStatus'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

// Read the live store instead of Zustand's fixed SSR hydration snapshot.
vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const target = { kind: 'conversation', id: '11111111-1111-4111-8111-111111111111' } as const
const connected = (): RpcConnection => ({ ...createRpcClient(() => {}), features: [], close() {}, closed: new Promise<void>(() => {}) })
const render = (compact = true) => renderToStaticMarkup(createElement(BranchStatus, { target, updatedAt: 1, compact }))

beforeEach(() => {
  useCore.setState({ ...useCore.getInitialState(), rpc: null }, true)
})

describe('the header branch chip while its read is in flight', () => {
  it('holds a quiet toolbar-sized slot from the first frame, before any branch read returns', () => {
    const html = render()
    expect(html).toContain('class="conversation-branch-placeholder"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('style="display:inline-grid;place-items:center;width:30px;height:30px;flex:none"')
    expect(html).toContain('<span class="chat-skeleton-row" style="width:24px;height:24px;border-radius:999px"></span>')
    // Only a reserved slot: no chip, tooltip or handler yet.
    expect(html).not.toContain('<button')
    expect(html).not.toContain('conversation-branch-control')
    expect(html).not.toContain('aria-haspopup')
    expect(html).not.toContain(t('BranchStatus.gitStatus'))
    // The fill and pulse come from the shared skeleton class and its design tokens.
    expect(html).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })

  it('keeps the same slot while a connected client is still answering', () => {
    const first = render()
    useCore.setState({ rpc: connected() })
    expect(render()).toBe(first)
  })

  it('keeps the non-compact chip, whose width follows the branch name, out of the way', () => {
    useCore.setState({ rpc: connected() })
    expect(render(false)).toBe('')
  })
})

describe('shouldReserveBranchSlot', () => {
  it('holds the slot only for the compact chip while the first read is unsettled and no failure is known', () => {
    expect(shouldReserveBranchSlot({ compact: true, loading: true, error: null })).toBe(true)
    expect(shouldReserveBranchSlot({ compact: false, loading: true, error: null })).toBe(false)
    expect(shouldReserveBranchSlot({ compact: true, loading: false, error: null })).toBe(false)
    expect(shouldReserveBranchSlot({ compact: true, loading: false, error: t('labels.gitOperationFailed') })).toBe(false)
    expect(shouldReserveBranchSlot({ compact: true, loading: true, error: t('labels.gitOperationFailed') })).toBe(false)
  })
})

const css = parse(readFileSync(new URL('../styles.css', import.meta.url), 'utf8'))

function declarations(block: Rule['block'] | Atrule['block']): Record<string, string> {
  const found: Record<string, string> = {}
  if (!block) return found
  for (const node of block.children) {
    if (node.type === 'Declaration') found[node.property] = generate(node.value)
  }
  return found
}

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

describe('the placeholder mirrors the real chip', () => {
  it('uses the 30px box of the toolbar button the chip is drawn in', () => {
    expect(rule('.tool-button')).toMatchObject({ width: '30px', height: '30px' })
  })

  it('takes its fill, pulse and motion-off rest from the shared skeleton row', () => {
    const row = rule('.chat-skeleton-row')
    expect(row.background).toBe('var(--fill-2)')
    expect(row.animation).toContain('skeleton-breathe')
    let stilled = false
    walk(css, {
      visit: 'Rule',
      enter(node) {
        if (node.prelude.type !== 'SelectorList') return
        const selectors = node.prelude.children.toArray().map((item) => generate(item))
        if (selectors.some((item) => item.includes('data-ui-motion') && item.includes('.chat-skeleton-row'))) {
          stilled = declarations(node.block).animation === 'none'
        }
      }
    })
    expect(stilled).toBe(true)
  })
})
