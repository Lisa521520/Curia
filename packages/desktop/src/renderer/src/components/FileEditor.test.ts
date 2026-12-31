// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type FileRead, type RpcConnection } from '@antumi/protocol'
import { EMPTY_FILE_TABS, fileScopeKey, openedFile, useFileTabs } from '../file-tabs'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { FileEditor, fileReadFailureMessage, fileReadFailureText, fileReadNoticeText, fileReadView, fileRefreshVersion, fileTextFromDraft, requestFileRead, type FileReadOutcome, type FileReadView } from './FileEditor'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})
// Rendered on the server a store reads its initial state; these read what the test set.
vi.mock('zustand', async (original) => {
  const actual = await original<typeof import('zustand')>()
  return { ...actual, create: <T>() => (initializer: StateCreator<T>) => {
    const store = actual.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const SCOPE = { conversationId: 'chat', roots: ['/work/app'] }
const KEY = fileScopeKey(SCOPE)
const FILE = { path: '/work/app/notes.md', root: '/work/app', relative: 'notes.md', kind: 'file' as const }
const rpc = (features: string[] = []): RpcConnection => ({ ...createRpcClient(() => {}), features, close() {}, closed: new Promise(() => {}) })
const render = (tree: boolean) => {
  useFileTabs.setState({ [KEY]: { ...EMPTY_FILE_TABS, tree } })
  return renderToStaticMarkup(createElement(FileEditor, { scope: SCOPE, updatedAt: 0, editor: true }))
}
const renderOpenFile = () => {
  useFileTabs.setState({ [KEY]: openedFile(EMPTY_FILE_TABS, FILE, null) })
  return renderToStaticMarkup(createElement(FileEditor, { scope: SCOPE, updatedAt: 0, editor: true }))
}

beforeEach(() => {
  useFileTabs.setState({}, true)
  useCore.setState(useCore.getInitialState(), true)
})

describe('file editor', () => {
  it('previews image files directly without offering text search or Markdown modes', () => {
    for (const name of ['shot.PNG', 'photo.jpeg', 'animation.gif', 'photo.webp', 'photo.avif', 'photo.bmp', 'favicon.ico']) {
      useFileTabs.setState({ [KEY]: openedFile(EMPTY_FILE_TABS, { path: `/work/app/My images/#${name}`, root: '/work/app', relative: `My images/#${name}`, kind: 'file' }, null) })
      const html = renderToStaticMarkup(createElement(FileEditor, { scope: SCOPE, updatedAt: 0, editor: true }))
      expect(html).toContain('aria-label="图片预览"')
      expect(html).toContain(`src="antumi-preview://file/work/app/My%20images/%23${name}?v=`)
      expect(html).not.toContain('搜索文件内容')
      expect(html).not.toContain('Markdown 显示方式')
      expect(html).not.toContain('正在读取文件')
    }
  })

  it('defaults SVG to preview and keeps source editing available', () => {
    useFileTabs.setState({ [KEY]: openedFile(EMPTY_FILE_TABS, { path: '/work/app/icon.SVG', root: '/work/app', relative: 'icon.SVG', kind: 'file' }, null) })
    const html = renderToStaticMarkup(createElement(FileEditor, { scope: SCOPE, updatedAt: 0, editor: true }))
    expect(html).toContain('SVG 显示方式')
    expect(html).toContain('aria-checked="true" tabindex="0">预览</button>')
    expect(html).toContain('aria-checked="false" tabindex="-1">编辑</button>')
  })

  it('defaults Markdown to preview and keeps editing available in the file location bar', () => {
    for (const name of ['README.md', 'notes.MD', 'guide.markdown', 'notes.mdown', 'guide.mkd', 'app.ts']) {
      useFileTabs.setState({ [KEY]: openedFile(EMPTY_FILE_TABS, { path: `/work/app/${name}`, root: '/work/app', relative: name, kind: 'file' }, null) })
      const html = renderToStaticMarkup(createElement(FileEditor, { scope: SCOPE, updatedAt: 0, editor: true }))
      expect(html.includes('Markdown 显示方式')).toBe(name !== 'app.ts')
      if (name !== 'app.ts') {
        expect(html).toContain('aria-checked="true" tabindex="0">预览</button>')
        expect(html).toContain('aria-checked="false" tabindex="-1">编辑</button>')
      }
    }
  })

  it('folds the tree away and keeps the button that opens it again, with no file open', () => {
    const folded = render(false)
    expect(folded).toContain('aria-label="打开文件树"')
    expect(folded).toContain('aria-pressed="false"')
    expect(folded).toContain('打开文件树选择文件。')
    expect(folded).not.toContain('file-editor-tree')
    expect(render(true)).toContain('aria-label="收起文件树"')
  })

  it('marks duplicate open file names and their paths so a narrow tab strip can shorten them', () => {
    const first = { path: '/work/app/src/index.ts', root: '/work/app', relative: 'src/index.ts', kind: 'file' as const }
    const second = { path: '/work/app/test/index.ts', root: '/work/app', relative: 'test/index.ts', kind: 'file' as const }
    useFileTabs.setState({ [KEY]: openedFile(openedFile(EMPTY_FILE_TABS, first, null), second, null) })
    const html = renderToStaticMarkup(createElement(FileEditor, { scope: SCOPE, updatedAt: 0, editor: true }))
    expect(html).toContain('class="file-editor-tab-name"')
    expect(html).toContain('class="file-editor-tab-path muted"')
    expect(html).toContain('src/index.ts')
    expect(html).toContain('test/index.ts')
    expect((html.match(/file-editor-tab-close/g) ?? []).length).toBe(2)
  })

  it('shows a retryable "not connected" state instead of an endless read while core is away', () => {
    useCore.setState({ rpc: null, connection: 'connecting' })
    const html = renderOpenFile()
    expect(html).toContain(t('PortsPanel.notConnected'))
    expect(html).toContain(t('Common.retry'))
    expect(html).toContain('aria-busy="false"')
    expect(html).not.toContain(t('FileEditor.readingFile'))
    expect(html).not.toContain(t('FileEditor.cannotReadFileCheckAccessPermissions'))
  })

  it('keeps the reading state while a connected core answers a first read', () => {
    useCore.setState({ rpc: rpc(['file-editor', 'project-files']), connection: 'connected' })
    const html = renderOpenFile()
    expect(html).toContain(t('FileEditor.readingFile'))
    expect(html).toContain('aria-busy="true"')
  })
})

describe('what a file read shows', () => {
  const text: FileRead = { kind: 'text', text: 'saved text', mtimeMs: 10 }
  const view = (patch: Partial<Parameters<typeof fileReadView>[0]> = {}): FileReadView => fileReadView({
    connected: true, attempt: { status: 'loading' }, result: null, preview: false, path: FILE.path, ...patch
  })

  it('distinguishes a pending read, a disconnected core and a failed read', () => {
    expect(view()).toEqual({ kind: 'loading' })
    expect(view({ connected: false })).toEqual({ kind: 'disconnected' })
    expect(view({ attempt: { status: 'failed', message: 'read timed out' } })).toEqual({ kind: 'failed', message: 'read timed out' })
  })

  it('never reports a rejected read as an unreadable permission problem', () => {
    expect(view({ attempt: { status: 'failed', message: 'conversation not found' } })).toEqual({ kind: 'failed', message: 'conversation not found' })
    expect(fileReadFailureMessage(new Error('conversation not found'))).toContain('conversation not found')
    expect(fileReadFailureText(fileReadFailureMessage(new Error('conversation not found')))).toBe(`${t('FileTree.cannotRead')} (conversation not found)`)
    expect(fileReadFailureText(fileReadFailureMessage(new Error('conversation not found')))).not.toContain(t('FileEditor.cannotReadFileCheckAccessPermissions'))
    expect(fileReadFailureMessage(new Error('ECONNRESET'))).toBe(t('labels.networkFailure'))
    // Only a reply that really says unreadable is shown as the permission message.
    expect(view({ attempt: { status: 'done' }, result: { kind: 'unavailable', reason: 'unreadable' } })).toEqual({ kind: 'unavailable', reason: 'unreadable', notice: null })
    expect(view({ attempt: { status: 'done' }, result: { kind: 'unavailable', reason: 'not-found' } })).toEqual({ kind: 'unavailable', reason: 'not-found', notice: null })
  })

  it('keeps loaded text and unsaved drafts visible through a disconnect or a failed reload', () => {
    expect(view({ connected: false, attempt: { status: 'done' }, result: text })).toEqual({ kind: 'source', notice: { kind: 'disconnected' } })
    expect(view({ attempt: { status: 'failed', message: 'connection closed' }, result: text })).toEqual({ kind: 'source', notice: { kind: 'failed', message: 'connection closed' } })
    expect(view({ attempt: { status: 'loading' }, result: text })).toEqual({ kind: 'source', notice: null })
    // The SVG fallback and an earlier answer also keep their content while the reload is out.
    expect(view({ connected: false, attempt: { status: 'done' }, result: { kind: 'unavailable', reason: 'unreadable' }, preview: true, path: '/work/app/icon.svg' }))
      .toEqual({ kind: 'image', notice: { kind: 'disconnected' } })
  })

  it('keeps the last text and its editor when a reload finds the file deleted', () => {
    const retained = { text: text.text, mtimeMs: text.mtimeMs ?? null }
    const gone: FileRead = { kind: 'unavailable', reason: 'not-found' }
    expect(view({ attempt: { status: 'done' }, result: gone, retained })).toEqual({ kind: 'source', notice: { kind: 'deleted' } })
    // The editor stays while the missing-file read is loading again or core drops away.
    expect(view({ attempt: { status: 'loading' }, result: gone, retained })).toEqual({ kind: 'source', notice: { kind: 'deleted' } })
    expect(view({ connected: false, attempt: { status: 'done' }, result: gone, retained })).toEqual({ kind: 'source', notice: { kind: 'disconnected' } })
    expect(view({ attempt: { status: 'failed', message: 'timed out' }, result: gone, retained })).toEqual({ kind: 'source', notice: { kind: 'failed', message: 'timed out' } })
    // A retained SVG text read is not replaced by the image fallback.
    expect(view({ attempt: { status: 'done' }, result: gone, retained, preview: true, path: '/work/app/icon.svg' })).toEqual({ kind: 'source', notice: { kind: 'deleted' } })
    // A fresh text read settles the missing-file notice again.
    expect(view({ attempt: { status: 'done' }, result: { kind: 'text', text: 'again', mtimeMs: 20 }, retained })).toEqual({ kind: 'source', notice: null })
  })

  it('keeps the last text and its editor when a reload finds the file unreadable as text', () => {
    const retained = { text: text.text, mtimeMs: text.mtimeMs ?? null }
    for (const reason of ['is-directory', 'binary', 'too-large', 'unreadable'] as const) {
      const changed: FileRead = { kind: 'unavailable', reason }
      // The read answered what the file is now: keep the editor and name the reason its disk text
      // is not shown, including while the next read is still loading.
      expect(view({ attempt: { status: 'done' }, result: changed, retained })).toEqual({ kind: 'source', notice: { kind: 'changed', reason } })
      expect(view({ attempt: { status: 'loading' }, result: changed, retained })).toEqual({ kind: 'source', notice: { kind: 'changed', reason } })
      // A disconnect or failed reload keeps its own notice over the on-disk change.
      expect(view({ connected: false, attempt: { status: 'done' }, result: changed, retained })).toEqual({ kind: 'source', notice: { kind: 'disconnected' } })
      expect(view({ attempt: { status: 'failed', message: 'timed out' }, result: changed, retained })).toEqual({ kind: 'source', notice: { kind: 'failed', message: 'timed out' } })
      // A retained SVG source stays the editor rather than falling back to the image preview.
      expect(view({ attempt: { status: 'done' }, result: changed, retained, preview: true, path: '/work/app/icon.svg' })).toEqual({ kind: 'source', notice: { kind: 'changed', reason } })
    }
  })

  it('still shows the original state for a first read that never had text, including SVG previews', () => {
    for (const reason of ['not-found', 'is-directory', 'binary', 'too-large', 'unreadable'] as const) {
      expect(view({ attempt: { status: 'done' }, result: { kind: 'unavailable', reason } })).toEqual({ kind: 'unavailable', reason, notice: null })
      expect(view({ attempt: { status: 'done' }, result: { kind: 'unavailable', reason }, preview: true, path: '/work/app/icon.svg' })).toEqual({ kind: 'image', notice: null })
      // Without retained text, a disconnect or failed reload is still reported alongside the reason.
      expect(view({ connected: false, attempt: { status: 'done' }, result: { kind: 'unavailable', reason } })).toEqual({ kind: 'unavailable', reason, notice: { kind: 'disconnected' } })
      expect(view({ attempt: { status: 'failed', message: 'timed out' }, result: { kind: 'unavailable', reason } })).toEqual({ kind: 'unavailable', reason, notice: { kind: 'failed', message: 'timed out' } })
    }
  })
})

describe('what a file read notice says', () => {
  const reasonText = {
    'is-directory': t('FileEditor.thisIsADirectoryAndCannotBeOpened'),
    binary: t('FileEditor.thisFileIsNotUtf8TextAnd'),
    'too-large': t('FileEditor.thisFileExceeds2MibAndCannotBe'),
    unreadable: t('FileEditor.cannotReadFileCheckAccessPermissions')
  } as const

  it('keeps the new wording and the reason when a changed file no longer reads as text', () => {
    for (const reason of ['is-directory', 'binary', 'too-large', 'unreadable'] as const) {
      const message = fileReadNoticeText({ kind: 'changed', reason })
      expect(message).toBe(`${t('FileEditor.fileChangedOnDiskKeepingYourText')} ${reasonText[reason]}`)
      expect(message).toContain(t('FileEditor.fileChangedOnDiskKeepingYourText'))
      expect(message).toContain(reasonText[reason])
      // A changed file never claims it was deleted.
      expect(message).not.toContain(t('FileEditor.fileDoesNotExistItMayHaveBeen'))
    }
  })

  it('keeps the deleted, disconnected and failed wording', () => {
    expect(fileReadNoticeText({ kind: 'deleted' })).toBe(t('FileEditor.fileDoesNotExistItMayHaveBeen'))
    expect(fileReadNoticeText({ kind: 'deleted' })).not.toContain(t('FileEditor.fileChangedOnDiskKeepingYourText'))
    expect(fileReadNoticeText({ kind: 'disconnected' })).toBe(t('PortsPanel.notConnected'))
    expect(fileReadNoticeText({ kind: 'failed', message: 'timed out' })).toBe(fileReadFailureText('timed out'))
  })
})

describe('a file refresh version', () => {
  it('changes on focus, conversation updates and manual reloads', () => {
    expect(fileRefreshVersion(0, 0, 0)).toBe('0:0:0')
    expect(fileRefreshVersion(1, 0, 0)).not.toBe(fileRefreshVersion(0, 0, 0))
    expect(fileRefreshVersion(0, 2, 0)).not.toBe(fileRefreshVersion(0, 0, 0))
    expect(fileRefreshVersion(0, 0, 1)).not.toBe(fileRefreshVersion(0, 0, 0))
  })
})

describe('a retained file text', () => {
  it('falls back to the base of a draft kept across a remount when the file is now deleted', () => {
    expect(fileTextFromDraft(undefined)).toBeNull()
    expect(fileTextFromDraft({ base: 'saved text', mtimeMs: 10 })).toEqual({ text: 'saved text', mtimeMs: 10 })
    expect(fileTextFromDraft({ base: '', mtimeMs: null })).toEqual({ text: '', mtimeMs: null })
  })
})

describe('a file read request', () => {
  const pending = () => {
    const calls: { resolve(read: FileRead): void; reject(error: unknown): void }[] = []
    const connection = { call: (_method: 'files.read', _params: unknown) => new Promise<FileRead>((resolve, reject) => { calls.push({ resolve, reject }) }) }
    return { connection, calls }
  }
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

  it('keeps a rejected read as a readable failure instead of an unavailable/unreadable reply', async () => {
    const { connection, calls } = pending()
    const outcomes: FileReadOutcome[] = []
    requestFileRead(connection, SCOPE, FILE.path, (outcome) => outcomes.push(outcome))
    calls[0]!.reject(new Error('conversation not found'))
    await flush()
    expect(outcomes).toHaveLength(1)
    expect(outcomes[0]!.kind).toBe('failed')
    expect(outcomes[0]).toEqual({ kind: 'failed', message: expect.stringContaining('conversation not found') })
  })

  it('delivers an answered read as the file content', async () => {
    const { connection, calls } = pending()
    const outcomes: FileReadOutcome[] = []
    requestFileRead(connection, SCOPE, FILE.path, (outcome) => outcomes.push(outcome))
    calls[0]!.resolve({ kind: 'text', text: 'hello', mtimeMs: 2 })
    await flush()
    expect(outcomes).toEqual([{ kind: 'read', read: { kind: 'text', text: 'hello', mtimeMs: 2 } }])
  })

  it('ignores the answer of a read that a retry or reconnect superseded', async () => {
    const { connection, calls } = pending()
    const outcomes: FileReadOutcome[] = []
    const cancelOld = requestFileRead(connection, SCOPE, FILE.path, (outcome) => outcomes.push(outcome))
    requestFileRead(connection, SCOPE, FILE.path, (outcome) => outcomes.push(outcome))
    cancelOld()
    // The older request answers first, then the newer one; only the newer may land.
    calls[0]!.resolve({ kind: 'text', text: 'stale', mtimeMs: 1 })
    calls[1]!.resolve({ kind: 'text', text: 'fresh', mtimeMs: 2 })
    await flush()
    expect(outcomes).toEqual([{ kind: 'read', read: { kind: 'text', text: 'fresh', mtimeMs: 2 } }])
  })

  it('ignores a late failure of a read that a newer attempt already replaced', async () => {
    const { connection, calls } = pending()
    const outcomes: FileReadOutcome[] = []
    const cancelOld = requestFileRead(connection, SCOPE, FILE.path, (outcome) => outcomes.push(outcome))
    requestFileRead(connection, SCOPE, FILE.path, (outcome) => outcomes.push(outcome))
    cancelOld()
    calls[1]!.resolve({ kind: 'text', text: 'fresh', mtimeMs: 2 })
    calls[0]!.reject(new Error('connection closed'))
    await flush()
    expect(outcomes).toEqual([{ kind: 'read', read: { kind: 'text', text: 'fresh', mtimeMs: 2 } }])
  })
})

// No jsdom/happy-dom here: the handlers only run in Electron. These read the components to keep
// the key routing and the kept-disk guard wired to the pure helpers the tests above cover.
describe('file editor save key and disk notice wiring', () => {
  const editorSource = readFileSync(new URL('./FileEditor.tsx', import.meta.url), 'utf8')
  const sourceSource = readFileSync(new URL('./FileSource.tsx', import.meta.url), 'utf8')

  it('asks the shortcut helper with the event\'s prevented state before saving or searching', () => {
    expect(editorSource).toContain("import { fileEditorShortcut } from '../file-editor-keys'")
    expect(editorSource).toContain('defaultPrevented: event.defaultPrevented')
    expect(editorSource).toContain('if (!action) return')
    expect(editorSource).toContain("if (action === 'save') { if (!event.repeat) source.current?.save() }")
    expect(editorSource).toContain("else { setPreview(false); requestAnimationFrame(() => source.current?.search()) }")
    expect(editorSource).not.toContain("if (isShortcut('save-file', event.nativeEvent))")
  })

  it('lets the disk helper decide the read outcome and merges the notice through the current state', () => {
    expect(sourceSource).toContain("import { noticeAfterDiskRead, reconcileFileDisk, type FileNotice } from '../file-editor-disk'")
    expect(sourceSource).toContain('const outcome = reconcileFileDisk({')
    expect(sourceSource).toContain("edited: !view.state.doc.eq(baseDoc(view))")
    expect(sourceSource).toContain('kept: kept.current')
    expect(sourceSource).toContain('setNotice((notice) => noticeAfterDiskRead(notice, outcome))')
    expect(sourceSource).not.toContain("else if (disk.text !== base.current.text)")
  })

  it('records the kept disk text when the user keeps changes and clears it whenever the base changes', () => {
    expect(sourceSource).toContain('const kept = useRef<string | null>(null)')
    const setBase = sourceSource.slice(sourceSource.indexOf('const setBase ='), sourceSource.indexOf('const syncDirty ='))
    expect(setBase).toContain('kept.current = null')
    expect(sourceSource).toContain('kept.current = disk.text; setNotice(null)')
    // Save, external save and reload all take a new base through setBase, which clears the kept record.
    expect(sourceSource).toContain('setBase(text, result.mtimeMs)')
    expect(sourceSource).toContain('setBase(savedText, mtimeMs)')
    expect(sourceSource).toContain('setBase(read.text, read.mtimeMs ?? null)')
  })

  it('blocks a second save while a write is in flight with a synchronous guard', () => {
    expect(sourceSource).toContain('const saving = useRef(false)')
    expect(sourceSource).toContain('if (!view || !writableNow.current || saving.current) return')
    expect(sourceSource).toContain('saving.current = true')
    expect(sourceSource).toContain('saving.current = false')
    expect(sourceSource).not.toContain('setSaving(')
  })

  it('carries the refresh version from the panel through the source into Markdown images', () => {
    expect(editorSource).toContain('const refresh = fileRefreshVersion(focus, updatedAt, refreshCount)')
    expect(editorSource).toContain('refresh={refresh} onSaved={rememberSaved}')
    expect(sourceSource).toContain('refresh: string')
    expect(sourceSource).toContain('version={refresh}')
  })

  it('keeps the last text snapshot so a deleted file cannot take the editor away, and settles it on save', () => {
    expect(editorSource).toContain('const [retained, setRetained] = useState<FileTextSnapshot | null>(null)')
    expect(editorSource).toContain("if (outcome.read.kind === 'text') setRetained({ text: outcome.read.text, mtimeMs: outcome.read.mtimeMs ?? null })")
    expect(editorSource).toContain('fileReadView({ connected: rpc !== null, attempt, result, preview, path, retained })')
    expect(editorSource).toContain("setResult(mtimeMs === null ? { kind: 'text', text } : { kind: 'text', text, mtimeMs })")
    expect(editorSource).toContain('const draft = fileDraft(fileScopeKey(scope), path)')
    expect(editorSource).toContain('setRetained((current) => current ?? fileTextFromDraft(draft))')
    // A draft base proves the file once held text, whatever unavailable reason the read reports.
    expect(editorSource).toContain("else if (outcome.read.kind === 'unavailable') {")
    expect(editorSource).not.toContain("outcome.read.kind === 'unavailable' && outcome.read.reason === 'not-found'")
    expect(sourceSource).toContain('onSaved?.(text, result.mtimeMs)')
    expect(sourceSource).toContain('onSaved?.(read.text, read.mtimeMs ?? null)')
  })

  it('renders the changed-on-disk notice with the new wording and reason above the kept editor, with a retry button', () => {
    const notice = editorSource.slice(editorSource.indexOf('{notice && <div className="file-notice"'), editorSource.indexOf("{view.kind === 'source' && disk"))
    expect(notice).toContain("role={notice.kind === 'disconnected' ? 'status' : 'alert'}")
    expect(notice).toContain('<span>{fileReadNoticeText(notice)}</span>')
    expect(notice).toContain('{retry}')
    expect(notice).not.toContain("FileEditor.fileDoesNotExistItMayHaveBeen")
    // The notice helper is what turns a changed read into the new key plus the reason, and a
    // deleted one into the deleted text.
    expect(editorSource).toContain("if (notice.kind === 'deleted') return t('FileEditor.fileDoesNotExistItMayHaveBeen')")
    expect(editorSource).toContain("return `${t('FileEditor.fileChangedOnDiskKeepingYourText')} ${REASON[notice.reason]}`")
  })

  it('words a save conflict for a deleted file as missing and keeps the overwrite that recreates it', () => {
    expect(sourceSource).toContain('setDeletedConflict(result.mtimeMs === null)')
    expect(sourceSource).toContain("t('FileEditor.fileDoesNotExistItMayHaveBeen')")
    expect(sourceSource).toContain('{!overwritingDeleted && <button')
    expect(sourceSource).toContain('onClick={() => void save(true)}')
  })
})
