// Runs before first paint so the startup skeleton follows the saved theme, palette, appearance,
// motion and sidebar layout. Utility windows (panels, the request card, the dev settings preview)
// use a hash and never wait for the main window's boot.
(function () {
  var root = document.documentElement
  if (location.hash) {
    root.setAttribute('data-boot-skip', '')
    return
  }
  root.setAttribute('data-booting', '')
  // Keep these in step with palettes.ts, backdrops.ts, sidebar-width.ts, preferences.ts and the
  // home page's data-width / card grid. Invalid stored values fall back the same way the
  // preferences do.
  var PALETTES = ['work', 'terracotta', 'indigo', 'nord', 'paper', 'catppuccin']
  var BACKDROPS = ['sea-glass', 'funky-fresh', 'aurora', 'sunset', 'nebula', 'forest']
  var NAVIGATION_WIDTH = 56
  var CONVERSATION_RAIL_WIDTH = 44
  var MIN_LIST_WIDTH = 240
  var MAX_LIST_WIDTH = 480
  var DEFAULT_LIST_WIDTH = 264
  var MIN_FONT_SIZE = 10
  var MAX_FONT_SIZE = 22
  var DEFAULT_FONT_SIZE = 16
  var CHAT_WIDTHS = { narrow: '800px', medium: '1200px', full: '100%' }
  // Written by appearance-boot.ts from the same colour/font/backdrop helpers the app applies.
  // Keeping the roles in sync with BOOT_COLOR_SOURCES there is what stops the skeleton drifting.
  var BOOT_APPEARANCE_KEY = 'antumi.bootAppearance'
  var BOOT_COLOR_VARIABLES = [
    '--boot-fallback-bg', '--boot-fallback-surface', '--boot-fallback-border', '--boot-fallback-fill',
    '--boot-fallback-fill-2', '--boot-fallback-input', '--boot-fallback-text', '--boot-fallback-accent'
  ]
  var savedTheme = 'light'
  var theme = 'light'
  var motion = 'on'
  var palette = 'work'
  var side = 'list'
  var listWidth = DEFAULT_LIST_WIDTH
  var chatWidth = 'narrow'
  var uiFontSize = DEFAULT_FONT_SIZE
  try {
    var saved = JSON.parse(localStorage.getItem('antumi.preferences') || '{}')
    if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) saved = {}
    if (saved.theme === 'dark' || saved.theme === 'system') savedTheme = saved.theme
    if (savedTheme === 'dark' || (savedTheme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)) theme = 'dark'
    if (saved.uiMotion === 'off' || ((saved.uiMotion === 'system' || saved.uiMotion === undefined) && matchMedia('(prefers-reduced-motion: reduce)').matches)) motion = 'off'
    if (PALETTES.indexOf(saved.palette) !== -1) palette = saved.palette
    if (saved.sidebarHidden === true) side = 'rail'
    else if (Number.isInteger(saved.conversationListWidth) && saved.conversationListWidth >= MIN_LIST_WIDTH && saved.conversationListWidth <= MAX_LIST_WIDTH) listWidth = saved.conversationListWidth
    // Before the icon rail was split out, the sidebar stored its whole width instead of the list's.
    else if (!('conversationListWidth' in saved) && Number.isFinite(saved.sidebarWidth)) listWidth = Math.round(Math.max(MIN_LIST_WIDTH, Math.min(MAX_LIST_WIDTH, saved.sidebarWidth - NAVIGATION_WIDTH)))
    if (saved.chatWidth === 'medium' || saved.chatWidth === 'full') chatWidth = saved.chatWidth
    if (Number.isInteger(saved.uiFontSize) && saved.uiFontSize >= MIN_FONT_SIZE && saved.uiFontSize <= MAX_FONT_SIZE) uiFontSize = saved.uiFontSize
  } catch (e) { /* storage unavailable: use the light, animated work layout */ }
  // The summary only applies when it was written for these same saved preferences; a corrupt or
  // outdated one falls back to the palette blocks in boot.css, as before this summary existed.
  function validBootAppearance(candidate) {
    if (candidate === null || typeof candidate !== 'object' || Array.isArray(candidate)) return false
    if (candidate.version !== 1 || candidate.palette !== palette || candidate.theme !== savedTheme) return false
    if (typeof candidate.font !== 'string' || !candidate.font || candidate.font.length > 1000) return false
    if (candidate.colors === null || typeof candidate.colors !== 'object' || Array.isArray(candidate.colors)) return false
    if (candidate.custom === null || typeof candidate.custom !== 'object' || Array.isArray(candidate.custom)) return false
    for (var m = 0; m < 2; m++) {
      var mode = m ? 'dark' : 'light'
      var values = candidate.colors[mode]
      if (values === null || typeof values !== 'object' || Array.isArray(values)) return false
      if (typeof candidate.custom[mode] !== 'boolean') return false
      for (var v = 0; v < BOOT_COLOR_VARIABLES.length; v++) {
        var value = values[BOOT_COLOR_VARIABLES[v]]
        if (value !== undefined && (typeof value !== 'string' || !value || value.length > 1000)) return false
      }
    }
    if (typeof candidate.translucentSidebar !== 'boolean') return false
    if (!Number.isInteger(candidate.translucentSidebarOpacity) || candidate.translucentSidebarOpacity < 20 || candidate.translucentSidebarOpacity > 95) return false
    var backdrop = candidate.backdrop
    if (backdrop === null || typeof backdrop !== 'object' || typeof backdrop.active !== 'boolean') return false
    if (backdrop.kind !== 'none' && backdrop.kind !== 'preset' && backdrop.kind !== 'image') return false
    if (backdrop.kind !== 'none') {
      if (backdrop.scope !== 'full' && backdrop.scope !== 'frame') return false
      if (backdrop.kind === 'preset' && BACKDROPS.indexOf(backdrop.preset) === -1) return false
    }
    return true
  }
  var summary = null
  try {
    var storedAppearance = localStorage.getItem(BOOT_APPEARANCE_KEY)
    if (storedAppearance) {
      var candidate = JSON.parse(storedAppearance)
      if (validBootAppearance(candidate)) summary = candidate
    }
  } catch (e) { /* unreadable summary: keep the palette fallback */ }
  if (summary) {
    var colorValues = summary.colors[theme]
    var appliedColors = 0
    for (var c = 0; c < BOOT_COLOR_VARIABLES.length; c++) {
      var name = BOOT_COLOR_VARIABLES[c]
      if (typeof colorValues[name] === 'string') {
        root.style.setProperty(name, colorValues[name])
        appliedColors += 1
      }
    }
    // The interface font is independent of colours, so the slow-boot notice uses the user's stack.
    root.style.setProperty('--boot-ui-font-family', summary.font)
    // boot.css holds these summary colours against stock tokens styles.css defines before
    // appearance.ts paints; once it paints, data-boot-paint hands the skeleton back to --bg etc.
    if (summary.custom[theme] && appliedColors > 0) root.setAttribute('data-boot-appearance-colors', '')
    // Native acrylic cannot be reproduced here; the marker lets boot.css keep the opaque, tinted
    // fallback stage translucent-sidebar.css draws without a native material.
    if (summary.translucentSidebar) root.setAttribute('data-boot-translucent', '')
    // A gradient or wallpaper is not loaded before the app (no extra file/protocol request); the
    // skeleton keeps the theme-derived colours above, and this records which backdrop will follow.
    if (summary.backdrop.active) {
      root.setAttribute('data-boot-backdrop', summary.backdrop.kind === 'preset' ? 'preset:' + summary.backdrop.preset : 'image')
      root.setAttribute('data-boot-backdrop-scope', summary.backdrop.scope)
    }
  }
  // The sidebar is the 56px navigation rail plus the conversation drawer (44px when collapsed),
  // clamped the same way styles.css caps it and the app rounds it. The main pane follows the home
  // page: its reading width and the card grid's 13.5em minimum both come from saved preferences.
  var drawerWidth = side === 'rail' ? CONVERSATION_RAIL_WIDTH : Math.min(listWidth, Math.max(MIN_LIST_WIDTH, Math.floor(window.innerWidth * 0.4) - NAVIGATION_WIDTH))
  root.style.setProperty('--boot-side-width', (NAVIGATION_WIDTH + drawerWidth) + 'px')
  root.style.setProperty('--boot-chat-width', CHAT_WIDTHS[chatWidth])
  root.style.setProperty('--boot-ui-font-size', uiFontSize + 'px')
  root.setAttribute('data-palette', palette)
  root.setAttribute('data-boot-theme', theme)
  root.setAttribute('data-boot-motion', motion)
  root.setAttribute('data-boot-side', side)
  root.setAttribute('data-boot-chat-width', chatWidth)
  window.__boot = [['boot:html', Math.round(performance.now())]]
  // If the app bundle never starts, the skeleton would otherwise breathe forever. The app's own
  // 8s reveal has run by now, so say what is happening and offer a reload; the button is wired
  // here because React may never load.
  setTimeout(function () {
    var boot = document.getElementById('boot')
    if (!boot || boot.hasAttribute('data-hidden')) return
    boot.setAttribute('data-boot-stalled', '')
    var notice = document.getElementById('boot-slow')
    if (notice) notice.hidden = false
    var retry = document.getElementById('boot-slow-retry')
    if (retry) retry.addEventListener('click', function () { location.reload() })
  }, 9000)
})()
