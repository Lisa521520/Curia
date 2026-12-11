type SidebarMaterialTransition = {
  paint(enabled: boolean, native: boolean): void
  queryNative?: () => Promise<boolean>
}

// Native Mica is initialized once before the main window becomes visible. Query
// capability once, then toggle only the renderer's cover, never the native HWND.
// A chosen app wallpaper takes priority. No intermediate CSS substitute is shown
// while the initial capability query is pending.
export function createSidebarMaterialTransition({ paint, queryNative }: SidebarMaterialTransition) {
  let native: boolean | undefined = queryNative ? undefined : false
  let queried = false
  let current = { enabled: false, hasBackdrop: false }

  function render(): void {
    const nativeWanted = current.enabled && !current.hasBackdrop
    if (nativeWanted && native === undefined) {
      paint(false, false)
      return
    }
    paint(current.enabled, nativeWanted && native === true)
  }

  return (enabled: boolean, hasBackdrop: boolean): void => {
    current = { enabled, hasBackdrop }
    render()
    if (!queried && queryNative) {
      queried = true
      void queryNative().catch(() => false).then((available) => {
        native = available
        render() // use the latest intent, including switches made while awaiting the query
      })
    }
  }
}
