import { describe, expect, it } from 'vitest'
import { atBottom, ChatScrollFollow, restoreAfterFind, scrollKeyIntent } from './chat-scroll-follow'

const metrics = (scrollTop: number, scrollHeight = 1000, clientHeight = 100) => ({ scrollTop, scrollHeight, clientHeight })

describe('following new chat output', () => {
  it('leaves the tail even for a small upward scroll and resumes when the user reaches the end', () => {
    const follow = new ChatScrollFollow()
    follow.observe(metrics(900))
    expect(follow.following).toBe(true)
    expect(follow.observe(metrics(880))).toBe(20)
    expect(follow.following).toBe(false)
    // Appending output does not move the reading position or restart following.
    follow.rememberLayout(metrics(880, 1100))
    expect(follow.following).toBe(false)
    expect(follow.observe(metrics(1000, 1100))).toBe(0)
    expect(follow.following).toBe(true)
  })

  it('does not restart after a history disclosure that causes layout-driven scrolling', () => {
    const follow = new ChatScrollFollow()
    follow.observe(metrics(900))
    follow.pause()
    // Browser scroll anchoring/clamping while the details are expanded is not a request
    // to resume following, even if the new layout ends up at the bottom.
    follow.observe(metrics(1100, 1200))
    expect(follow.following).toBe(false)
    follow.scrollIntent()
    follow.observe(metrics(1100, 1200))
    expect(follow.following).toBe(true)
  })

  it('a scroll-up intent pauses before its scroll event; explicit latest or send resumes', () => {
    const follow = new ChatScrollFollow()
    follow.scrollIntent(true)
    expect(follow.following).toBe(false)
    follow.resume()
    expect(follow.following).toBe(true)
    follow.pause()
    follow.resume()
    expect(follow.following).toBe(true)
  })

  it('does not follow while finding, even at the bottom', () => {
    const follow = new ChatScrollFollow()
    follow.observe(metrics(900), true)
    expect(follow.following).toBe(false)
  })

  it('allows subpixel rounding but not a deliberate 20px upward scroll', () => {
    const follow = new ChatScrollFollow()
    follow.observe(metrics(899.5))
    expect(follow.following).toBe(true)
    follow.observe(metrics(880))
    expect(follow.following).toBe(false)
  })

  it('recognizes ordinary navigation keys without intercepting other shortcuts', () => {
    expect(scrollKeyIntent('PageUp')).toBe('up')
    expect(scrollKeyIntent('End')).toBe('down')
    expect(scrollKeyIntent('Enter')).toBeNull()
  })
})

describe('following again after chat find closes', () => {
  it('resumes a reader who was following before find and is still at the end', () => {
    const follow = new ChatScrollFollow()
    follow.observe(metrics(900))
    expect(follow.following).toBe(true)
    // Find opened and paused the list while it was still at the end.
    follow.pause()
    expect(follow.observe(metrics(900), true)).toBe(0)
    expect(follow.following).toBe(false)
    expect(restoreAfterFind(true, atBottom(metrics(900)))).toBe('resume')
    follow.resume()
    expect(follow.following).toBe(true)
    // Closing find scrolls the list to the end; the scroll event carries no downward move, and
    // following must survive it instead of being held paused again.
    follow.observe(metrics(1000, 1100))
    expect(follow.following).toBe(true)
  })

  it('leaves a reader who was following at an older match there, and resumes once they reach the end', () => {
    const follow = new ChatScrollFollow()
    follow.observe(metrics(900))
    follow.pause()
    // Find scrolled up to an older match, so closing must not pull the reader to the end.
    expect(follow.observe(metrics(400), true)).toBe(500)
    expect(follow.following).toBe(false)
    expect(restoreAfterFind(true, atBottom(metrics(400)))).toBe('release')
    follow.scrollIntent()
    expect(follow.following).toBe(false)
    // The reader later reaches the end; appended output changed the geometry, so no downward
    // move was recorded, but the released hold lets the end resume following.
    follow.observe(metrics(1000, 1100))
    expect(follow.following).toBe(true)
  })

  it('keeps a reader who had already left the end paused when find closes', () => {
    const follow = new ChatScrollFollow()
    follow.observe(metrics(900))
    follow.observe(metrics(500))
    expect(follow.following).toBe(false)
    follow.pause()
    expect(follow.observe(metrics(500), true)).toBe(400)
    expect(restoreAfterFind(false, atBottom(metrics(500)))).toBe('stay')
    // Even if layout ends up at the end, a reader who was not following stays paused.
    follow.observe(metrics(1000, 1100))
    expect(follow.following).toBe(false)
  })

  it('only resumes when the reader was following and the list is within the end slack', () => {
    expect(restoreAfterFind(true, true)).toBe('resume')
    expect(restoreAfterFind(true, false)).toBe('release')
    expect(restoreAfterFind(false, true)).toBe('stay')
    expect(restoreAfterFind(false, false)).toBe('stay')
    expect(atBottom(metrics(900))).toBe(true)
    expect(atBottom(metrics(899.5))).toBe(true)
    expect(atBottom(metrics(880))).toBe(false)
  })
})
