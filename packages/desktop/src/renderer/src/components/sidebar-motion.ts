// Only a drawer that was actually visible and expanded can close like a curtain. When the list was
// already put away (the saved hide preference) and the drawer was simply unavailable on another
// page, coming back to conversations must show the icon rail at once instead of replaying a
// collapse from the expanded layout; that replay leaves icons with clipped first letters showing
// for the length of the tween every time the user switches back.
export function startsSidebarCollapse(active: boolean, wasActive: boolean, available: boolean, wasAvailable: boolean, motion: boolean): boolean {
  return active && !wasActive && available && wasAvailable && motion
}
