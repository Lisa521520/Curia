// Runs before first paint so the startup skeleton follows the saved theme, palette, motion and
// sidebar layout. Utility windows (panels, the request card, the dev settings preview) use a hash
// and never wait for the main window's boot.
(function () {
  var root = document.documentElement
  if (location.hash) {
    root.setAttribute('data-boot-skip', '')
    return
  }
  root.setAttribute('data-booting', '')
  // Keep these in step with palettes.ts, sidebar-width.ts, preferences.ts and the home page's
  // data-width / card grid. Invalid stored values fall back the same way the preferences do.
  var PALETTES = ['work', 'terracotta', 'indigo', 'nord', 'paper', 'catppuccin']
  var NAVIGATION_WIDTH = 56
  var CONVERSATION_RAIL_WIDTH = 44
  var MIN_LIST_WIDTH = 240
  var MAX_LIST_WIDTH = 480
  var DEFAULT_LIST_WIDTH = 264
  var MIN_FONT_SIZE = 10
  var MAX_FONT_SIZE = 22
  var DEFAULT_FONT_SIZE = 16
  var CHAT_WIDTHS = { narrow: '800px', medium: '1200px', full: '100%' }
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
    if (saved.theme === 'dark' || (saved.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)) theme = 'dark'
    if (saved.uiMotion === 'off' || ((saved.uiMotion === 'system' || saved.uiMotion === undefined) && matchMedia('(prefers-reduced-motion: reduce)').matches)) motion = 'off'
    if (PALETTES.indexOf(saved.palette) !== -1) palette = saved.palette
    if (saved.sidebarHidden === true) side = 'rail'
    else if (Number.isInteger(saved.conversationListWidth) && saved.conversationListWidth >= MIN_LIST_WIDTH && saved.conversationListWidth <= MAX_LIST_WIDTH) listWidth = saved.conversationListWidth
    // Before the icon rail was split out, the sidebar stored its whole width instead of the list's.
    else if (!('conversationListWidth' in saved) && Number.isFinite(saved.sidebarWidth)) listWidth = Math.round(Math.max(MIN_LIST_WIDTH, Math.min(MAX_LIST_WIDTH, saved.sidebarWidth - NAVIGATION_WIDTH)))
    if (saved.chatWidth === 'medium' || saved.chatWidth === 'full') chatWidth = saved.chatWidth
    if (Number.isInteger(saved.uiFontSize) && saved.uiFontSize >= MIN_FONT_SIZE && saved.uiFontSize <= MAX_FONT_SIZE) uiFontSize = saved.uiFontSize
  } catch (e) { /* storage unavailable: use the light, animated work layout */ }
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
