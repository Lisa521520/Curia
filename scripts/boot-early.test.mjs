// The startup skeleton reads the saved preferences before the app exists. Run its real script in a
// small DOM-less sandbox and check the attributes and boot variables it hands to boot.css.
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'

const source = readFileSync(new URL('../packages/desktop/src/renderer/public/boot-early.js', import.meta.url), 'utf8')

function runBoot({ saved, storageThrows = false, width = 1280, systemDark = false, reducedMotion = false, hash = '', bootHidden = false, bootGone = false } = {}) {
  const attrs = new Map()
  const props = new Map()
  const bootAttrs = new Map()
  const reads = []
  const writes = []
  const timers = []
  const retryListeners = []
  const notice = { hidden: true }
  let reloads = 0
  const root = {
    setAttribute(name, value) { attrs.set(name, String(value)) },
    style: { setProperty(name, value) { props.set(name, String(value)) } }
  }
  const boot = {
    setAttribute(name, value) { bootAttrs.set(name, String(value)) },
    hasAttribute(name) { return name === 'data-hidden' && bootHidden }
  }
  const elements = {
    boot: bootGone ? null : boot,
    'boot-slow': notice,
    'boot-slow-retry': { addEventListener(type, listener) { if (type === 'click') retryListeners.push(listener) } }
  }
  const localStorage = {
    getItem(key) {
      reads.push(key)
      if (storageThrows) throw new Error('storage unavailable')
      if (key !== 'antumi.preferences' || saved === undefined) return null
      return typeof saved === 'string' ? saved : JSON.stringify(saved)
    },
    setItem(key) { writes.push(key) }
  }
  const window = { innerWidth: width }
  const context = {
    document: { documentElement: root, getElementById(id) { return elements[id] ?? null } },
    location: { hash, reload() { reloads += 1 } },
    localStorage,
    matchMedia(query) {
      return { matches: query === '(prefers-color-scheme: dark)' ? systemDark : query === '(prefers-reduced-motion: reduce)' ? reducedMotion : false }
    },
    performance: { now: () => 42.6 },
    setTimeout(callback, ms) { timers.push({ callback, ms }); return timers.length },
    window
  }
  vm.runInNewContext(source, context, { filename: 'boot-early.js' })
  return {
    attrs: Object.fromEntries(attrs), props: Object.fromEntries(props), boot: window.__boot, reads, writes, timers, notice,
    get bootAttrs() { return Object.fromEntries(bootAttrs) },
    fireTimers() { for (const timer of timers) timer.callback() },
    clickRetry() { for (const listener of retryListeners) listener() },
    reloads: () => reloads
  }
}

const size = (side, chat = '800px', font = '16px') => ({
  '--boot-side-width': `${side}px`,
  '--boot-chat-width': chat,
  '--boot-ui-font-size': font
})

describe('boot-early preferences', () => {
  it('paints the default work, expanded home before any preference exists', () => {
    const boot = runBoot()
    expect(boot.attrs).toEqual({
      'data-booting': '',
      'data-palette': 'work',
      'data-boot-theme': 'light',
      'data-boot-motion': 'on',
      'data-boot-side': 'list',
      'data-boot-chat-width': 'narrow'
    })
    expect(boot.props).toEqual(size(320))
    expect(boot.boot).toEqual([['boot:html', 43]])
    // Preferences first, then the optional appearance summary the renderer saves for custom themes.
    expect(boot.reads).toEqual(['antumi.preferences', 'antumi.bootAppearance'])
    expect(boot.writes).toEqual([])
  })

  it('follows a saved palette, dark theme, collapsed list, reading width and interface font', () => {
    const boot = runBoot({
      saved: { theme: 'dark', palette: 'nord', sidebarHidden: true, conversationListWidth: 400, chatWidth: 'medium', uiFontSize: 18 }
    })
    expect(boot.attrs['data-palette']).toBe('nord')
    expect(boot.attrs['data-boot-theme']).toBe('dark')
    expect(boot.attrs['data-boot-side']).toBe('rail')
    expect(boot.attrs['data-boot-chat-width']).toBe('medium')
    // The collapsed list leaves only the 56px rail and the 44px icon column, whatever the saved width.
    expect(boot.props).toEqual(size(100, '1200px', '18px'))
  })

  it('uses the saved list width and clamps it to the window share like the sidebar does', () => {
    expect(runBoot({ saved: { conversationListWidth: 300 }, width: 1280 }).props['--boot-side-width']).toBe('356px')
    // 40vw at 800px leaves 264px for the list after the 56px navigation rail.
    expect(runBoot({ saved: { conversationListWidth: 400 }, width: 800 }).props['--boot-side-width']).toBe('320px')
    // Below that the sidebar keeps its 240px minimum.
    expect(runBoot({ saved: { conversationListWidth: 400 }, width: 700 }).props['--boot-side-width']).toBe('296px')
    expect(runBoot({ saved: {}, width: 700 }).props['--boot-side-width']).toBe('296px')
    // A wide window does not grow the list beyond the 480px preference maximum.
    expect(runBoot({ saved: { conversationListWidth: 480 }, width: 1920 }).props['--boot-side-width']).toBe('536px')
  })

  it('rounds invalid saved widths down to the preference defaults instead of stretching the skeleton', () => {
    for (const conversationListWidth of [200, 600, 250.5, '300', null, Number.NaN]) {
      const boot = runBoot({ saved: { conversationListWidth } })
      expect(boot.props['--boot-side-width'], String(conversationListWidth)).toBe('320px')
    }
  })

  it('migrates a legacy sidebarWidth only while conversationListWidth was never saved', () => {
    expect(runBoot({ saved: { sidebarWidth: 400 } }).props['--boot-side-width']).toBe('400px')
    expect(runBoot({ saved: { sidebarWidth: 100 } }).props['--boot-side-width']).toBe('296px')
    // 480px list width is still capped by 40vw at a 1280px window: 56 + min(480, 456).
    expect(runBoot({ saved: { sidebarWidth: 1000 } }).props['--boot-side-width']).toBe('512px')
    // A present but invalid conversationListWidth is not replaced by the legacy value.
    expect(runBoot({ saved: { conversationListWidth: 600, sidebarWidth: 400 } }).props['--boot-side-width']).toBe('320px')
  })

  it('falls back for an unknown palette, chat width or font size', () => {
    const boot = runBoot({ saved: { palette: 'solarized', chatWidth: 'wide', uiFontSize: 99 } })
    expect(boot.attrs['data-palette']).toBe('work')
    expect(boot.attrs['data-boot-chat-width']).toBe('narrow')
    expect(boot.props).toEqual(size(320))
    expect(runBoot({ saved: { palette: 'terracotta' } }).attrs['data-palette']).toBe('terracotta')
    expect(runBoot({ saved: { chatWidth: 'full' } }).props['--boot-chat-width']).toBe('100%')
    expect(runBoot({ saved: { chatWidth: 'full' } }).attrs['data-boot-chat-width']).toBe('full')
    expect(runBoot({ saved: { uiFontSize: 10 } }).props['--boot-ui-font-size']).toBe('10px')
    expect(runBoot({ saved: { uiFontSize: 22 } }).props['--boot-ui-font-size']).toBe('22px')
  })

  it('follows system dark and reduced motion, and lets explicit choices win', () => {
    expect(runBoot({ saved: { theme: 'system' }, systemDark: true }).attrs['data-boot-theme']).toBe('dark')
    expect(runBoot({ saved: { theme: 'system' }, systemDark: false }).attrs['data-boot-theme']).toBe('light')
    expect(runBoot({ saved: { theme: 'light' }, systemDark: true }).attrs['data-boot-theme']).toBe('light')
    expect(runBoot({ saved: { theme: 'dark' }, systemDark: false }).attrs['data-boot-theme']).toBe('dark')

    expect(runBoot({ saved: { uiMotion: 'system' }, reducedMotion: true }).attrs['data-boot-motion']).toBe('off')
    expect(runBoot({ saved: {}, reducedMotion: true }).attrs['data-boot-motion']).toBe('off')
    expect(runBoot({ saved: { uiMotion: 'on' }, reducedMotion: true }).attrs['data-boot-motion']).toBe('on')
    expect(runBoot({ saved: { uiMotion: 'off' } }).attrs['data-boot-motion']).toBe('off')
  })

  it('skips utility windows that carry a hash', () => {
    const boot = runBoot({ hash: '#request-popup', saved: { palette: 'nord' } })
    expect(boot.attrs).toEqual({ 'data-boot-skip': '' })
    expect(boot.props).toEqual({})
    expect(boot.boot).toBeUndefined()
    expect(boot.reads).toEqual([])
  })

  it('keeps defaults when storage is unavailable, malformed or not an object', () => {
    for (const options of [
      { storageThrows: true },
      { saved: '{not json' },
      { saved: 'null' },
      { saved: '[]' }
    ]) {
      const boot = runBoot(options)
      expect(boot.attrs['data-palette']).toBe('work')
      expect(boot.attrs['data-boot-theme']).toBe('light')
      expect(boot.attrs['data-boot-side']).toBe('list')
      expect(boot.props).toEqual(size(320))
      expect(boot.boot).toEqual([['boot:html', 43]])
    }
  })
})

describe('boot-early stall notice', () => {
  it('reports a stalled startup and wires the reload button without the app', () => {
    const boot = runBoot()
    expect(boot.timers.map((timer) => timer.ms)).toEqual([9000])
    expect(boot.notice.hidden).toBe(true)
    boot.fireTimers()
    expect(boot.bootAttrs['data-boot-stalled']).toBe('')
    expect(boot.notice.hidden).toBe(false)
    boot.clickRetry()
    expect(boot.reloads()).toBe(1)
  })

  it('stays quiet when the shared skeleton is already hidden or gone', () => {
    const hidden = runBoot({ bootHidden: true })
    hidden.fireTimers()
    expect(hidden.notice.hidden).toBe(true)
    expect(hidden.bootAttrs).toEqual({})
    const gone = runBoot({ bootGone: true })
    gone.fireTimers()
    expect(gone.notice.hidden).toBe(true)
  })
})
