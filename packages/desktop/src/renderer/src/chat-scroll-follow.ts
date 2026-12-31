// Only a list actually at its end follows new output. A generous threshold used to treat a
// small upward scroll as still pinned, so the next delta pulled the reader back down.
const BOTTOM_SLACK = 2

type Metrics = Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'>

export function bottomGap(element: Metrics): number {
  return Math.max(0, element.scrollHeight - element.clientHeight - element.scrollTop)
}

// The same threshold observe() uses: a list this close to its end counts as there.
export function atBottom(element: Metrics): boolean {
  return bottomGap(element) <= BOTTOM_SLACK
}

// What closing chat find should do to following. Find pauses the list while it is open; a reader
// who was following before it opened resumes only if the list is still at its end. One who was
// following but now reads an older match keeps their place: releasing the hold (without
// following) lets a later scroll to the end resume. One who had already left the end stays paused.
export type FindCloseRestore = 'resume' | 'release' | 'stay'

export function restoreAfterFind(wasFollowing: boolean, atEnd: boolean): FindCloseRestore {
  if (!wasFollowing) return 'stay'
  return atEnd ? 'resume' : 'release'
}

// Explicit history navigation or disclosure pauses following even if layout/scroll anchoring
// happens to put the list at the bottom. The user can still resume by scrolling down to the
// end, sending, or selecting "Jump to latest".
export class ChatScrollFollow {
  following = true
  private held = false
  private last: Metrics | null = null

  pause(): void {
    this.following = false
    this.held = true
  }

  resume(): void {
    this.following = true
    this.held = false
  }

  scrollIntent(upward = false): void {
    this.held = false
    if (upward) this.following = false
  }

  rememberLayout(element: Metrics): void {
    const { scrollTop, scrollHeight, clientHeight } = element
    this.last = { scrollTop, scrollHeight, clientHeight }
  }

  observe(element: Metrics, blocked = false): number {
    const { scrollTop, scrollHeight, clientHeight } = element
    const previous = this.last
    this.last = { scrollTop, scrollHeight, clientHeight }
    const gap = bottomGap(element)
    // Native scrollbar drags need not produce a wheel event. Moving down with unchanged list
    // geometry is also a deliberate scroll, unlike the adjustment after expanding a record.
    const movedDown = previous && scrollHeight === previous.scrollHeight && clientHeight === previous.clientHeight && scrollTop > previous.scrollTop + 0.5
    if (blocked) this.pause()
    else if (!atBottom(element)) this.pause()
    else if (!this.held || movedDown) this.resume()
    return gap
  }
}

export function opensHistoryDisclosure(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('summary, button[aria-expanded]'))
}

export function scrollKeyIntent(key: string): 'up' | 'down' | null {
  if (key === 'ArrowUp' || key === 'PageUp' || key === 'Home') return 'up'
  if (key === 'ArrowDown' || key === 'PageDown' || key === 'End') return 'down'
  return null
}
