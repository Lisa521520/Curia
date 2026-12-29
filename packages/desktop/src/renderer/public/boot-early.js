// Runs before first paint so the startup skeleton follows the saved theme and motion preference.
// Utility windows (panels, the request card, the dev settings preview) use a hash and never wait
// for the main window's boot.
(function () {
  var root = document.documentElement
  if (location.hash) {
    root.setAttribute('data-boot-skip', '')
    return
  }
  root.setAttribute('data-booting', '')
  var theme = 'light'
  var motion = 'on'
  try {
    var saved = JSON.parse(localStorage.getItem('antumi.preferences') || '{}')
    if (saved.theme === 'dark' || (saved.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)) theme = 'dark'
    if (saved.uiMotion === 'off' || ((saved.uiMotion === 'system' || saved.uiMotion === undefined) && matchMedia('(prefers-reduced-motion: reduce)').matches)) motion = 'off'
  } catch (e) { /* storage unavailable: use the light, animated skeleton */ }
  root.setAttribute('data-boot-theme', theme)
  root.setAttribute('data-boot-motion', motion)
  window.__boot = [['boot:html', Math.round(performance.now())]]
})()
