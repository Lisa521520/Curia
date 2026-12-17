// Where the comment box sits beside a selected passage: over it, covering what was read already
// rather than what comes next, unless the window has no room there; centred on the selection and
// kept inside the panel it is in.

export type Bounds = { left: number; top: number; right: number; bottom: number }

// The widest the box grows as a comment is written, and its height, a tool row's.
export const PLAN_COMMENT_BOX = { width: 360, height: 32 } as const

const GAP = 8
const EDGE = 8

export type CommentBoxPlace = { left: number; top: number }

function beside(passage: Bounds, above: boolean, height: number): number {
  return above ? passage.top - height - GAP : passage.bottom + GAP
}

function fits(top: number, viewportHeight: number, height: number): boolean {
  return top >= EDGE && top + height <= viewportHeight - EDGE
}

export function placeCommentBox({ passage, anchorX, panel, viewport, box = PLAN_COMMENT_BOX }: {
  passage: Bounds
  anchorX: number
  panel: { left: number; right: number } | null
  viewport: { width: number; height: number }
  box?: { width: number; height: number }
}): CommentBoxPlace {
  const half = box.width / 2 + EDGE
  const min = Math.max(0, panel?.left ?? 0) + half
  const max = Math.min(viewport.width, panel?.right ?? viewport.width) - half
  return {
    left: max < min ? (min + max) / 2 : Math.min(Math.max(anchorX, min), max),
    top: beside(passage, fits(beside(passage, true, box.height), viewport.height, box.height), box.height)
  }
}
