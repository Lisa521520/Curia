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
  var theme = 'light'
  var motion = 'on'
  var palette = 'work'
  var side = 'list'
  var listWidth = 264
  try {
    var saved = JSON.parse(localStorage.getItem('antumi.preferences') || '{}')
    if (saved.theme === 'dark' || (saved.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)) theme = 'dark'
    if (saved.uiMotion === 'off' || ((saved.uiMotion === 'system' || saved.uiMotion === undefined) && matchMedia('(prefers-reduced-motion: reduce)').matches)) motion = 'off'
    if (typeof saved.palette === 'string' && saved.palette) palette = saved.palette
    if (saved.sidebarHidden === true) side = 'rail'
    else if (Number.isFinite(Number(saved.conversationListWidth))) listWidth = Number(saved.conversationListWidth)
  } catch (e) { /* storage unavailable: use the light, animated work layout */ }
  // The sidebar is the 56px navigation rail plus the conversation drawer (44px when collapsed),
  // clamped the same way styles.css caps it; matching it keeps the reveal from sliding the columns.
  var navigationWidth = 56
  var drawerWidth = side === 'rail' ? 44 : Math.min(listWidth, Math.max(240, Math.floor(window.innerWidth * 0.4) - navigationWidth))
  root.style.setProperty('--boot-side-width', (navigationWidth + drawerWidth) + 'px')
  root.setAttribute('data-palette', palette)
  root.setAttribute('data-boot-theme', theme)
  root.setAttribute('data-boot-motion', motion)
  root.setAttribute('data-boot-side', side)
  window.__boot = [['boot:html', Math.round(performance.now())]]
})()
