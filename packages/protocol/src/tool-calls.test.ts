import { describe, expect, it } from 'vitest'
import { diffContentLines, diffCounts } from './tool-calls'

describe('chat diff content and counts', () => {
  it('keeps SQL comments in a hunk even when both lines look like a second file header', () => {
    const body = ['@@ -1,2 +1,2 @@', ' context', '--- old comment', '+++ new comment', '@@ -7 +7 @@', '--- old', '+-- new']
    const patch = ['diff --git a/a.sql b/a.sql', 'index 111..222', '--- a/a.sql', '+++ b/a.sql', ...body].join('\r\n')
    expect(diffContentLines(patch)).toEqual(body)
    expect(diffCounts([{ patch }])).toEqual({ added: 2, removed: 2 })
  })

  it('recognizes the next file after a hunk, including creation and deletion', () => {
    const patch = '--- /dev/null\n+++ b/a\n@@ -0,0 +1 @@\n+++ first\n--- a/b\n+++ /dev/null\n@@ -1 +0,0 @@\n--- last'
    expect(diffContentLines(patch)).toEqual(['@@ -0,0 +1 @@', '+++ first', '@@ -1 +0,0 @@', '--- last'])
    expect(diffCounts([{ patch }])).toEqual({ added: 1, removed: 1 })
  })

  it('accepts provider patches with bare @@ or no header', () => {
    const change = '--- old comment\n+++ new comment'
    expect(diffContentLines('--- x\n+++ x\n@@\n' + change)).toEqual(['@@', '--- old comment', '+++ new comment'])
    expect(diffContentLines(change)).toEqual(['--- old comment', '+++ new comment'])
    expect(diffCounts([{ patch: change }, { patch: '-before\n+after\n+more' }])).toEqual({ added: 3, removed: 2 })
  })
})
