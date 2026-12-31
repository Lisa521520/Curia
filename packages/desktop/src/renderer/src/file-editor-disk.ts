// `disk`: the file changed on disk under unsaved edits; `conflict`: a save found it changed.
export type FileNotice = 'disk' | 'conflict' | null

// What a fresh disk read does to the open editor: it already holds the disk text, it has no unsaved
// edits and adopts the disk text, or it keeps its edits and either warns about the disk or not.
export type FileDiskOutcome =
  | { kind: 'same' }
  | { kind: 'adopt' }
  | { kind: 'keep'; warn: boolean }

// `base`: text the editor's changes are relative to; `doc`: text currently in the editor;
// `edited`: whether CodeMirror's document really differs from the base — its own comparison decides
// this because the editor can print the same characters with its configured line ending; `kept`:
// disk text the user already chose to keep their edits against, so the same disk content delivered
// again by a refresh is not news. FileSource clears it whenever the editor takes a new base (load,
// save, reload), so a later disk change is reported again.
export function reconcileFileDisk({ base, doc, disk, edited, kept }: {
  base: string
  doc: string
  disk: string
  edited: boolean
  kept: string | null
}): FileDiskOutcome {
  if (doc === disk) return { kind: 'same' }
  if (!edited) return { kind: 'adopt' }
  // No new disk change under the edits: the disk is still what the editor is based on, or it is
  // the content the user already chose to keep.
  return { kind: 'keep', warn: disk !== base && disk !== kept }
}

// The notice a fresh read leaves: adopting the disk settles everything; keeping edits warns once
// per distinct disk content, and a rejected save stays reported until saving or reloading settles it.
export function noticeAfterDiskRead(current: FileNotice, outcome: FileDiskOutcome): FileNotice {
  if (outcome.kind !== 'keep') return null
  if (outcome.warn) return current ?? 'disk'
  return current === 'disk' ? null : current
}
