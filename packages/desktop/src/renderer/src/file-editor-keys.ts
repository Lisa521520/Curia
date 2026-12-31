// A keydown that a CodeMirror handler already served still bubbles to the files panel: CodeMirror
// prevents the native event when its handler returns true but never stops propagation. The panel
// must not serve the same press again; keys pressed outside CodeMirror (preview, search box, tree)
// arrive unprevented and are handled here.
export type FileEditorShortcut = 'save' | 'find'

export function fileEditorShortcut({ defaultPrevented, saveKey, findKey, preview }: {
  defaultPrevented: boolean
  saveKey: boolean
  findKey: boolean
  preview: boolean
}): FileEditorShortcut | null {
  if (defaultPrevented) return null
  if (saveKey) return 'save'
  if (preview && findKey) return 'find'
  return null
}
