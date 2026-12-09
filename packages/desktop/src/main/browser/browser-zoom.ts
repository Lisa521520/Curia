import type { WebContents } from 'electron'

// Ctrl+wheel (and ctrl + / - / 0) zoom for the built-in browser. The factor lives in the page's
// sessionStorage so a reload keeps it; the script is re-injected on every load because a navigation
// replaces the document. CSS zoom on the root reflows like the browser's own page zoom.
const SCRIPT = `(function () {
  var KEY = 'antumi-browser-zoom'
  var mem = 1
  var read = function () {
    try { var v = parseFloat(sessionStorage.getItem(KEY) || '1'); if (isFinite(v) && v > 0) return v } catch (e) {}
    return mem
  }
  var apply = function (f) {
    mem = f
    try { sessionStorage.setItem(KEY, String(f)) } catch (e) {}
    document.documentElement.style.zoom = String(f)
  }
  apply(read())
  window.__antumiZoom = function (dir) {
    var cur = read()
    var next = dir === 'reset' ? 1 : dir === 'in' ? cur * 1.1 : cur / 1.1
    apply(Math.round(Math.min(3, Math.max(0.5, next)) * 100) / 100)
  }
  if (window.__antumiZoomBound) return
  window.__antumiZoomBound = true
  window.addEventListener('wheel', function (e) {
    if (!e.ctrlKey) return
    e.preventDefault()
    window.__antumiZoom(e.deltaY < 0 ? 'in' : 'out')
  }, { passive: false })
})()`

export function bindBrowserZoom(contents: WebContents): void {
  contents.on('did-finish-load', () => {
    void contents.executeJavaScript(SCRIPT).catch(() => {})
  })
}

export function adjustBrowserZoom(contents: WebContents, dir: 'in' | 'out' | 'reset'): void {
  void contents.executeJavaScript(`window.__antumiZoom && window.__antumiZoom('${dir}')`).catch(() => {})
}