// Modified for Curia; see MODIFICATIONS.md.
import { getLocale, t } from '../i18n'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import type { ProjectFileMatch, ResolvedFile } from '@antumi/protocol'
import { useCore } from '../core-store'
import { fileScopeKey, fileScopeParams, type FileScope } from '../file-tabs'
import { FileMenu } from './FileMenu'
import { ChevronRightIcon, RefreshIcon, SearchIcon } from './icons'
import { FileTypeIcon } from './FileTypeIcon'
import { isDarkTheme, onThemeChange } from '../appearance'
import { baseName, treeRows, type Listing, type Row } from '../file-tree-rows'

const SEARCH_DELAY_MS = 150
function relativeTo(root: string, path: string): string {
  return path === root ? '.' : path.slice(root.length + 1)
}

export function FileTree({ scope, roots, expanded, active, reveal, refresh, onToggle, onRevealFolder, onRefresh, onOpen }: {
  scope: FileScope
  roots: readonly string[]
  expanded: readonly string[]
  active: string | null
  // Goes up each time the active file is opened, again too: each time is one to scroll to.
  reveal: number
  // Changes whenever the folders may have changed on disk.
  refresh: string
  onToggle(folder: string): void
  // Opens a folder and every ancestor above it, as a search result or a folder link does.
  onRevealFolder(folder: string): void
  onRefresh(): void
  onOpen(file: ResolvedFile): void
}) {
  const rpc = useCore((state) => state.rpc)
  const dark = useSyncExternalStore(onThemeChange, isDarkTheme, () => false)
  const key = fileScopeKey(scope)
  const [listings, setListings] = useState<Record<string, Listing>>({})
  const requested = useRef<{ refresh: string; folders: Set<string> }>({ refresh, folders: new Set() })
  // A refresh may overlap older `files.list` calls; only the latest generation may write listings.
  const generation = useRef(0)
  const [filter, setFilter] = useState('')
  const [matches, setMatches] = useState<ProjectFileMatch[] | null>(null)
  const [searchFailed, setSearchFailed] = useState(false)
  const [scrollTarget, setScrollTarget] = useState<string | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const filterInput = useRef<HTMLInputElement>(null)
  const searchText = filter.startsWith('?') ? filter.slice(1).trim() : null
  const query = searchText || null
  // Just `?`, or a query deleted back to nothing: wait for a term instead of scanning the whole
  // project for an empty string and flashing the first batch of unrelated files.
  const waitingForSearch = searchText !== null && query === null

  useEffect(() => { generation.current += 1; setListings({}); requested.current = { refresh, folders: new Set() } }, [key])
  // A reconnect is a fresh read of the same folders, not an excuse to keep the old connection's tree.
  useEffect(() => { generation.current += 1; setListings({}); requested.current = { refresh, folders: new Set() } }, [rpc])

  const { rows, needed: shown } = useMemo(() => treeRows(roots, expanded, listings), [roots, expanded, listings, getLocale()])

  // The open folders the tree shows; again, all of them, when the disk may have changed.
  useEffect(() => {
    if (!rpc) return
    if (requested.current.refresh !== refresh) {
      requested.current = { refresh, folders: new Set() }
      generation.current += 1
    }
    const token = generation.current
    for (const folder of shown) {
      if (requested.current.folders.has(folder)) continue
      requested.current.folders.add(folder)
      void rpc.call('files.list', { ...fileScopeParams(scope), path: folder })
        .then((listing): Listing => listing, (): Listing => {
          // A folder that failed may be retried by collapsing and opening it again, or by Refresh.
          if (token === generation.current) requested.current.folders.delete(folder)
          return 'error'
        })
        .then((listing) => { if (token === generation.current) setListings((listings) => ({ ...listings, [folder]: listing })) })
    }
  }, [rpc, key, refresh, shown.join('\0')])

  useEffect(() => {
    setMatches(null); setSearchFailed(false)
    if (query === null || !rpc || roots.length === 0) return
    let current = true
    const timer = setTimeout(() => {
      void rpc.call('projects.searchFiles', { roots: [...roots], query }).then((found) => { if (current) setMatches(found) }, () => { if (current) setSearchFailed(true) })
    }, SEARCH_DELAY_MS)
    return () => { current = false; clearTimeout(timer) }
  }, [rpc, query, roots.join('\0'), refresh])

  const shownRows: Row[] = query !== null
    ? (matches ?? []).map((match) => ({ path: match.path, name: baseName(match.path), kind: match.kind, depth: 0, root: match.root, detail: match.relative }))
    : waitingForSearch ? []
      : filter.trim()
        ? rows.filter((row) => row.depth > 0 && row.kind !== 'other' && row.name.toLowerCase().includes(filter.trim().toLowerCase())).map((row) => ({ ...row, depth: 0, detail: relativeTo(row.root, row.path) }))
        : rows

  // A file opened is scrolled to once: tried again as rows change, since its folders open and load
  // one by one, but no more once it is shown, or every folder opened after (and every refresh)
  // would pull the tree back to it. A filter cleared brings it back into view.
  const revealed = useRef<string | null>(null)
  useEffect(() => {
    if (filter) revealed.current = null
    const opening = active && `${reveal}\0${active}`
    if (!opening || filter || revealed.current === opening) return
    const row = list.current?.querySelector(`[data-path="${CSS.escape(active)}"]`)
    if (!row) return
    row.scrollIntoView({ block: 'nearest' })
    revealed.current = opening
  }, [active, reveal, filter, rows])

  // A compacted chain acts as its last folder: what it shows, and what its menu reveals.
  const resolved = (row: Row): ResolvedFile => {
    const path = row.folder ?? row.path
    return { path, root: row.root, relative: relativeTo(row.root, path), kind: row.kind === 'directory' ? 'directory' : 'file' }
  }
  // A folder picked from search results: clear the filter, open it and its ancestors, and bring its
  // row into view once the listings above it have arrived.
  useEffect(() => {
    if (!scrollTarget) return
    const row = [...(list.current?.querySelectorAll<HTMLElement>('.file-tree-row') ?? [])].find((each) => each.dataset.path === scrollTarget || each.dataset.folder === scrollTarget)
    if (!row) return
    row.scrollIntoView({ block: 'nearest' })
    setScrollTarget(null)
  }, [scrollTarget, rows])
  const choose = (row: Row) => {
    if (row.kind === 'directory') {
      if (filter) {
        setFilter('')
        onRevealFolder(row.path)
        if (query !== null) setScrollTarget(row.path)
      } else onToggle(row.path)
    } else if (row.kind === 'file') onOpen(resolved(row))
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Escape on a row clears the filter and returns to the filter, like Escape in the field.
    if (event.key === 'Escape' && filter) {
      event.preventDefault(); event.stopPropagation()
      setFilter('')
      filterInput.current?.focus()
      return
    }
    const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>('.file-tree-row') ?? [])]
    const index = buttons.findIndex((button) => button === document.activeElement)
    const row = shownRows[index]
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      // Up from the first row returns to the filter, closing the loop with its ArrowDown.
      if (event.key === 'ArrowUp' && index <= 0) { filterInput.current?.focus(); return }
      buttons[Math.max(0, Math.min(buttons.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      buttons[event.key === 'Home' ? 0 : buttons.length - 1]?.focus()
    } else if (row?.kind === 'directory' && !filter && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault()
      if (expanded.includes(row.path) === (event.key === 'ArrowLeft')) onToggle(row.path)
    }
  }

  // Roots whose listing is still on its way, and an open project that really has nothing in it.
  const plain = query === null && !filter.trim()
  const openRoots = roots.filter((root) => expanded.includes(root))
  const loadingRoot = plain && openRoots.some((root) => listings[root] === undefined)
  const emptyProject = plain && openRoots.length === roots.length && roots.length > 0 && roots.every((root) => {
    const listing = listings[root]
    return listing !== undefined && listing !== 'error' && listing.entries.length === 0
  })
  return <div className="file-tree">
    <div className="file-tree-search">
      <label className="file-tree-filter">
        <SearchIcon />
        <input
          ref={filterInput}
          value={filter}
          aria-label={t('FileTree.filterFiles')}
          placeholder={t('FileTree.filterShort')}
          title={t('FileTree.filterHint')}
          spellCheck={false}
          onChange={(event) => setFilter(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && filter) { event.preventDefault(); event.stopPropagation(); setFilter('') }
            if (event.key === 'ArrowDown') { event.preventDefault(); list.current?.querySelector<HTMLButtonElement>('.file-tree-row')?.focus() }
          }}
        />
      </label>
      <button type="button" className="tool-button file-tree-refresh" aria-label={t('FileTree.refresh')} data-tooltip={t('FileTree.refresh')} onClick={onRefresh}><RefreshIcon /></button>
    </div>
    <div className="file-tree-list" ref={list} role="tree" aria-label={t('FileTree.projectFiles')} onKeyDown={onKeyDown}>
      {shownRows.map((row) => {
        const open = row.kind === 'directory' && !row.detail && expanded.includes(row.path)
        const failed = open && listings[row.folder ?? row.path] === 'error'
        const button = <button
          type="button"
          className="file-tree-row"
          role="treeitem"
          aria-level={row.depth + 1}
          aria-expanded={row.kind === 'directory' && !row.detail ? open : undefined}
          aria-selected={row.path === active}
          data-path={row.path}
          data-folder={row.folder}
          data-kind={row.kind}
          data-search={query !== null || undefined}
          disabled={row.kind === 'other'}
          title={row.detail ?? row.folder ?? row.path}
          onClick={() => choose(row)}
        >
          {Array.from({ length: row.depth }, (_, index) => <span key={index} className="file-tree-indent" aria-hidden />)}
          <span className="file-tree-chevron" data-open={open || undefined} aria-hidden>{row.kind === 'directory' && <ChevronRightIcon />}</span>
          {row.kind !== 'other' && <FileTypeIcon path={row.folder ?? row.path} directory={row.kind === 'directory'} expanded={open} root={row.path === row.root} dark={dark} />}
          <span className="file-tree-name">{row.name}</span>
          {row.detail && <span className="file-tree-detail muted">{row.detail}</span>}
          {failed && <span className="file-tree-detail muted">{t('FileTree.cannotRead')}</span>}
        </button>
        return row.kind === 'other' ? <div key={row.path}>{button}</div> : <FileMenu key={row.path} scope={scope} file={resolved(row)} inPanel>{button}</FileMenu>
      })}
      {loadingRoot && <p className="file-tree-empty muted" role="status">{t('FileTree.loadingFolders')}</p>}
      {emptyProject && <p className="file-tree-empty muted">{t('FileTree.folderEmpty')}</p>}
      {waitingForSearch && <p className="file-tree-empty muted">{t('FileTree.enterSearchQuery')}</p>}
      {query !== null && rpc && roots.length > 0 && !searchFailed && matches === null && <p className="file-tree-empty muted" role="status">{t('FileTree.searching')}</p>}
      {query !== null && !searchFailed && matches?.length === 0 && <p className="file-tree-empty muted">{t('FileTree.noMatchingFiles')}</p>}
      {query !== null && searchFailed && <p className="file-tree-empty muted" role="alert">{t('FileTree.searchFailed')}</p>}
      {!waitingForSearch && query === null && filter.trim() && shownRows.length === 0 && <div className="file-tree-empty file-tree-filter-empty muted">
        <span>{t('FileTree.noMatchesInExpandedFoldersStartWithTo')}</span>
        <button type="button" className="link-button" onClick={() => {
          setFilter(`?${filter.trim()}`)
          // The button disappears with the hint; keep the caret in the filter so it can be edited
          // or cleared with Escape straight away.
          requestAnimationFrame(() => {
            const input = filterInput.current
            input?.focus()
            input?.setSelectionRange(input.value.length, input.value.length)
          })
        }}>{t('FileTree.searchWholeProject')}</button>
      </div>}
    </div>
  </div>
}
