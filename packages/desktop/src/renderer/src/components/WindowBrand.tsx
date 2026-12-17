// Modified for Curia; see MODIFICATIONS.md.
// The app's name in the title bar beside the traffic lights. The sidebar is always the icon rail
// beside the conversation list, so there is no switch here.
export function WindowBrand() {
  return (
    <div className="window-brand">
      <span className="window-brand-mark" aria-hidden="true" />
      <span className="window-brand-name">Curia</span>
    </div>
  )
}
