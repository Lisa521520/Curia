// Modified for Curia; see MODIFICATIONS.md.
import { t, tr } from '../i18n'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { MAX_TASK_REPOS, type TaskRepo, type ProjectChoice } from '@antumi/protocol'
import { perform, useCore } from '../core-store'
import { canPickFolder, canPickLocalWindowsFolder, pickFolder, type ProjectFolderSource } from '../desktop-bridge'
import { ContextMenu, MenuItem, menuPoint, type MenuPoint } from './ContextMenu'
import { Popover } from './Popover'
import { LayoutReveal } from './LayoutReveal'
import { ArrowUpIcon, ChevronDownIcon, ChevronRightIcon, CloseIcon, FolderIcon } from './icons'
import './project-picker-summary.css'
import { ProjectIcon } from './ProjectIcon'
import { projectName } from '../project-names'
import { availableProjects, useRecentProjectChoices, useProjectDescriptions } from '../project-choices'
import { ProjectChoiceLabel, projectChoiceTitle } from './ProjectChoiceLabel'

export { projectName }

export function projectNames(paths: readonly string[]): string {
  return paths.length ? paths.map(projectName).join('、') : t('ProjectPicker.noProject')
}

// A header names the folder the agent works in; the rest are in its tooltip.
export function primaryProjectName(paths: readonly string[]): string {
  const [primary] = paths
  return primary ? projectName(primary) : t('ProjectPicker.noProject')
}

export function parentDir(projectPath: string): string | undefined {
  const parent = projectPath.replace(/[\\/]+[^\\/]+[\\/]*$/, '')
  return parent && parent !== projectPath ? parent : undefined
}

// Where a project is, for a row that already shows its name: the folder holding it, with core's
// home as ~ except on Windows, where few would read ~ as a folder. The full path is the row's tooltip.
export function projectLocation(projectPath: string, home?: { path: string; windows: boolean }): string {
  const parent = projectPath.replace(/[\\/]+[^\\/]+[\\/]*$/, '')
  if (parent === projectPath) return projectPath
  if (parent === '') return projectPath.startsWith('\\') ? '\\' : '/'
  if (/^[a-z]:$/i.test(parent)) return `${parent}\\`
  const own = home && !home.windows ? home.path.replace(/\/+$/, '') : ''
  if (own && (parent === own || parent.startsWith(`${own}/`))) return `~${parent.slice(own.length)}`
  return parent
}

export function useProjectLocation(): (projectPath: string) => string {
  const home = useCore((s) => s.rpc?.home)
  return (projectPath) => projectLocation(projectPath, home)
}

// All project menus use the same local Windows / WSL entry points.
export function useProjectFolderOptions(fallback: string): readonly { label: string; source?: ProjectFolderSource }[] {
  const windowsBackend = useCore((state) => state.rpc?.home?.windows !== false)
  return windowsBackend && canPickLocalWindowsFolder()
    ? [{ label: t('ProjectPicker.windowsFolder'), source: 'windows' }, { label: t('ProjectPicker.wslFolder'), source: 'wsl' }]
    : [{ label: fallback }]
}

export function pickProjectFolder(previous?: string, source?: ProjectFolderSource): Promise<string | null> {
  return source
    ? pickFolder(previous, t(source === 'wsl' ? 'ProjectPicker.chooseWslFolder' : 'ProjectPicker.chooseWindowsFolder'), source)
    : pickFolder(previous)
}

// Only reachable in a plain browser, where there is no native folder dialog.
function PathForm({ onSubmit }: { onSubmit: (projectPath: string) => void }) {
  const [draft, setDraft] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (draft.trim()) {
      onSubmit(draft.trim())
      setDraft('')
    }
  }
  return (
    <form className="menu-form" onSubmit={submit}>
      <input
        className="input mono"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={t('ProjectPicker.absoluteProjectPathEGIdeaprojectsApp')}
        aria-label={t('ProjectPicker.projectPath')}
        autoFocus
      />
      <button type="submit" className="button" disabled={!draft.trim()}>{t('ProjectPicker.add')}</button>
    </form>
  )
}

function ProjectMenu({
  recent,
  selected,
  onAdd,
  onBrowse,
  onForget,
  onClose,
  above,
  manage
}: {
  recent: readonly ProjectChoice[]
  selected: readonly string[]
  onAdd: (projectPath: string) => void
  onBrowse: (source?: ProjectFolderSource) => void
  onForget: (projectPath: string) => void
  onClose: () => void
  above: boolean
  manage?: {
    projects: readonly ProjectEntry[]
    descriptions: readonly ProjectChoice[]
    primaryLocked: boolean
    full: boolean
    onPromote: (projectPath: string) => void
    onRemove: (projectPath: string) => void
  }
}) {
  const location = useProjectLocation()
  const folderOptions = useProjectFolderOptions(t('Common.chooseAnotherFolder'))
  const [copiesOpen, setCopiesOpen] = useState(false)
  const { sources, copies } = availableProjects(recent, selected)
  const rows = (choices: readonly ProjectChoice[]) => choices.map((choice) => (
    <li key={choice.path} className="menu-row project-picker-choice-row">
      <button type="button" className="menu-item" title={projectChoiceTitle(choice)} onClick={() => onAdd(choice.path)}>
        <ProjectChoiceLabel choice={choice} location={location(choice.path)} />
      </button>
      <button type="button" className="icon-button"
        title={t('ProjectPicker.removeFromRecentProjectsExistingTasksAndConversations')}
        aria-label={t('ProjectPicker.removeFromRecentProjects', { value1: projectName(choice.path) })}
        onClick={() => onForget(choice.path)}><CloseIcon /></button>
    </li>
  ))
  const selectedRow = (project: ProjectEntry, index: number) => {
    const choice = manage?.descriptions[index]
    if (!manage || !choice) return null
    return (
      <li key={project.path} className="menu-row project-picker-selected-row project-picker-choice-row">
        <div className="menu-item chat-projects-item chat-projects-primary"
          title={[projectChoiceTitle(choice), project.worktreePath && `worktree：${project.worktreePath}`].filter(Boolean).join('\n')}>
          <ProjectChoiceLabel choice={choice} location={location(project.path)} badge />
        </div>
        {index > 0 && !manage.primaryLocked && <button type="button" className="icon-button" title={t('ProjectPicker.makePrimaryProject')}
          aria-label={[t('ProjectPicker.makePrimaryProject'), projectName(project.path)].join(' · ')} onClick={() => manage.onPromote(project.path)}><ArrowUpIcon /></button>}
        {!(index === 0 && manage.primaryLocked) && <button type="button" className="icon-button"
          title={t('ProjectPicker.removeProjectKeepsDirectoryAndExistingWorktrees')}
          aria-label={t('ProjectPicker.remove', { value1: projectName(project.path) })}
          onClick={() => manage.onRemove(project.path)}><CloseIcon /></button>}
      </li>
    )
  }
  const primary = manage?.projects[0]
  const full = manage?.full ?? false
  const hasRecent = !full && (manage ? sources.length > 0 || copies.length > 0 : recent.length > 0)
  const hasChoices = Boolean(primary && manage) || hasRecent
  return (
    <Popover label={t(manage ? 'GitPage.project' : 'ProjectPicker.addProject')} onClose={onClose} side={above ? 'above' : 'below'}>
      {/* The list above scrolls; the folder entries stay pinned at the bottom. */}
      <div className="project-picker-scroll">
        {primary && manage && <>
          <div className="menu-label">{t(manage.primaryLocked ? 'ChatProjects.primaryProjectFixedAfterConversationStarts' : 'BranchStatus.primaryProject')}</div>
          <ul className="menu-list">{selectedRow(primary, 0)}</ul>
          {manage.projects.length > 1 && <>
            <div className="menu-separator" />
            <div className="menu-label">{t('ChatProjects.additionalProjects')}</div>
            <ul className="menu-list">{manage.projects.slice(1).map((project, index) => selectedRow(project, index + 1))}</ul>
          </>}
        </>}
        {hasRecent && (
          <>
            {primary && manage && <div className="menu-separator" />}
            <div className="menu-label">{t('ProjectPicker.recent')}</div>
            <ul className="menu-list">{rows(sources)}</ul>
            {copies.length > 0 && <>
              <button type="button" className="menu-item project-copies-toggle" aria-expanded={copiesOpen}
                onClick={() => setCopiesOpen(!copiesOpen)}>
                <ChevronRightIcon /><span>{t('ProjectChoices.worktree')}</span><span className="project-copies-count">{copies.length}</span>
              </button>
              <LayoutReveal open={copiesOpen}><ul className="menu-list">{rows(copies)}</ul></LayoutReveal>
            </>}
          </>
        )}
      </div>
      {!full && (
        <div className="project-picker-footer">
          {hasChoices && <div className="menu-separator" />}
          {canPickFolder() ? (
            folderOptions.map(({ label, source }) => (
              <button key={source ?? 'folder'} type="button" className="menu-item" onClick={() => onBrowse(source)}><FolderIcon /><span>{label}</span></button>
            ))
          ) : (
            <PathForm onSubmit={onAdd} />
          )}
        </div>
      )}
    </Popover>
  )
}

type ProjectEntry = Pick<TaskRepo, 'path' | 'worktreePath'>

// A pick builds on the projects chosen since they were last saved, so a second add, remove or
// promote before the first save lands still includes it instead of rebuilding the old list.
export function chosenProjectPaths(saved: readonly string[], picked: readonly string[] | null): readonly string[] {
  return picked ?? saved
}

export function addProjectPath(paths: readonly string[], projectPath: string): string[] {
  return paths.includes(projectPath) ? [...paths] : [...paths, projectPath]
}

export function removeProjectPath(paths: readonly string[], projectPath: string): string[] {
  return paths.filter((path) => path !== projectPath)
}

export function promoteProjectPath(paths: readonly string[], projectPath: string): string[] {
  return [projectPath, ...paths.filter((path) => path !== projectPath)]
}

// A failed save takes back the projects it carried, unless a later pick has replaced them; that
// later pick owns the next save, so it stays and can be retried.
export function projectsAfterFailure(picked: readonly string[] | null, failed: readonly string[]): readonly string[] | null {
  return picked === failed ? null : picked
}

// Controlled: shows `projects` and reports the new path list through `onChange`. With
// `primaryLocked`, projects can still be added and removed but the first one stays first.
export function ProjectPicker({
  projects,
  onChange,
  locked = false,
  primaryLocked = false,
  maxProjects = MAX_TASK_REPOS,
  compact = false,
  summary = false,
  dock
}: {
  projects: readonly ProjectEntry[]
  onChange: (paths: string[]) => void | Promise<unknown>
  locked?: boolean
  primaryLocked?: boolean
  maxProjects?: number
  compact?: boolean
  summary?: boolean
  dock?: { label: string; hint?: string }
}) {
  const [open, setOpen] = useState(false)
  if ((dock || summary) && locked && open) setOpen(false)
  const choices = useRecentProjectChoices(open)
  const [forgotten, setForgotten] = useState<readonly string[]>([])
  const propPaths = projects.map((project) => project.path)
  const propPathsRef = useRef(propPaths)
  propPathsRef.current = propPaths
  const [picked, setPicked] = useState<readonly string[] | null>(null)
  const pickedRef = useRef<readonly string[] | null>(null)
  useEffect(() => {
    if (picked && picked.length === propPaths.length && picked.every((path, index) => path === propPaths[index])) {
      pickedRef.current = null
      setPicked(null)
    }
  }, [projects, picked])
  const recent = choices.filter((choice) => !forgotten.includes(choice.path) && (!choice.source || !forgotten.includes(choice.source)))
  const close = useCallback(() => setOpen(false), [])
  // An additional project's right-click menu, which makes it the primary one.
  const [projectMenu, setProjectMenu] = useState<{ path: string; at: MenuPoint; anchor: HTMLElement } | null>(null)
  const closeProjectMenu = useCallback(() => setProjectMenu(null), [])
  const paths = summary ? chosenProjectPaths(propPaths, picked) : propPaths
  const shownProjects = paths.map((path) => projects.find((project) => project.path === path) ?? { path, worktreePath: null })
  const currentPaths = () => chosenProjectPaths(propPathsRef.current, pickedRef.current)
  const apply = (next: string[]) => {
    pickedRef.current = next
    setPicked(next)
    const fail = () => {
      const remaining = projectsAfterFailure(pickedRef.current, next)
      if (remaining === pickedRef.current) return
      pickedRef.current = remaining
      setPicked(remaining)
    }
    let saved: void | Promise<unknown>
    try {
      saved = onChange(next)
    } catch {
      fail()
      return
    }
    if (saved) {
      void saved.then(() => {
        // Saved: follow the task's copy again (core may normalize paths), unless a later pick has
        // already replaced this one.
        if (pickedRef.current === next) {
          pickedRef.current = null
          setPicked(null)
        }
      }, fail)
    }
  }
  const descriptions = useProjectDescriptions(paths)
  const promotable = !locked && !primaryLocked
  const promote = (projectPath: string) => {
    setProjectMenu(null)
    if (summary) apply(promoteProjectPath(currentPaths(), projectPath))
    else onChange(promoteProjectPath(propPathsRef.current, projectPath))
  }

  const add = (projectPath: string) => {
    const current = currentPaths()
    if (summary && (current.includes(projectPath) || current.length >= maxProjects || locked)) return
    if (!summary) setOpen(false)
    if (summary) apply(addProjectPath(current, projectPath))
    else onChange(addProjectPath(propPathsRef.current, projectPath))
  }

  const browse = async (recent: readonly ProjectChoice[], source?: ProjectFolderSource) => {
    setOpen(false)
    const previous = recent[0] ? parentDir(recent[0].source ?? recent[0].path) : undefined
    const picked = await pickProjectFolder(previous, source)
    if (picked) {
      add(picked)
    }
  }

  const forget = async (projectPath: string) => {
    const removed = recent.filter((choice) => choice.path === projectPath || choice.source === projectPath)
    if (await perform(async (rpc) => {
      for (const choice of removed) await rpc.call('projects.forget', { path: choice.path })
      return true
    })) setForgotten((known) => [...known, projectPath, ...removed.map((choice) => choice.path)])
  }

  if (summary) {
    const [primary, ...extras] = paths
    const label = primary ? projectName(primary) : t('ProjectPicker.addProject')
    return (
      <span className="menu-anchor project-picker-summary">
        <button type="button" className="chat-projects" aria-haspopup="dialog" aria-expanded={open}
          aria-label={primary ? projectNames(paths) : label}
          disabled={locked} onClick={() => setOpen(!open)}>
          {primary ? <ProjectIcon path={primary} /> : <FolderIcon />}
          <span className="chat-projects-name">{label}</span>
          {extras.length > 0 && <span className="chat-projects-count">+{extras.length}</span>}
          <ChevronDownIcon />
        </button>
        {open && !locked && <ProjectMenu recent={recent} selected={paths} onAdd={add} onBrowse={(source) => void browse(recent, source)}
          onForget={(projectPath) => void forget(projectPath)} onClose={close} above
          manage={{ projects: shownProjects, descriptions, primaryLocked, full: paths.length >= maxProjects,
            onPromote: promote, onRemove: (projectPath) => apply(removeProjectPath(currentPaths(), projectPath)) }} />}
      </span>
    )
  }

  return (
    <div className="chip-field">
      {/* The primary project stands out by colour; another becomes primary from its right-click menu. */}
      {projects.map((project, index) => (
        <span
          key={project.path}
          className="chip project-chip"
          data-primary={index === 0 || undefined}
          title={[
            index === 0 ? t('ProjectPicker.primaryProject', { value1: project.path }) : project.path,
            project.worktreePath && `worktree：${project.worktreePath}`,
            descriptions[index]?.worktree && projectChoiceTitle(descriptions[index]),
            promotable && index > 0 && t('ProjectPicker.rightClickToMakePrimary'),
            !locked && primaryLocked && index === 0 && t('ProjectPicker.primaryProjectIsFixedAfterTheConversationStarts')
          ].filter(Boolean).join('\n')}
          onContextMenu={promotable && index > 0 ? (event) => {
            event.preventDefault()
            setProjectMenu({ path: project.path, at: menuPoint(event), anchor: event.currentTarget })
          } : undefined}
        >
          <span className="chip-main chip-static">
            <ProjectIcon path={project.path} />
            <span className="project-name">{projectName(project.path)}</span>
            {descriptions[index]?.worktree && <span className="project-copy-badge">{t('ProjectChoices.copy')}</span>}
            {index === 0 && <span className="visually-hidden">{t('ProjectPicker.primaryProject_1427')}</span>}
          </span>
          {!locked && !(primaryLocked && index === 0) && (
            <button
              type="button"
              className="chip-remove"
              title={t('ProjectPicker.removeProjectKeepsDirectoryAndExistingWorktrees')}
              aria-label={t('ProjectPicker.remove', { value1: projectName(project.path) })}
              onClick={() => onChange(propPaths.filter((projectPath) => projectPath !== project.path))}
            >
              ×
            </button>
          )}
        </span>
      ))}
      {projectMenu && (
        <ContextMenu at={projectMenu.at} anchor={projectMenu.anchor} label={t('GitInspector.actionsFor', { value1: projectName(projectMenu.path) })} onClose={closeProjectMenu}>
          <MenuItem label={t('ProjectPicker.makePrimaryProject')} onSelect={() => promote(projectMenu.path)} />
        </ContextMenu>
      )}
      {(!locked || dock) && paths.length < maxProjects && (
        <span className="menu-anchor" title={dock?.hint}>
          <button
            type="button"
            className={dock ? 'chat-projects' : 'chip chip-add-button'}
            aria-haspopup="dialog"
            aria-expanded={open}
            disabled={locked}
            onClick={() => setOpen(!open)}
          >
            {dock ? (
              <><FolderIcon /><span className="chat-projects-name">{dock.label}</span><ChevronDownIcon /></>
            ) : compact && paths.length === 0 ? (
              <>{tr('ProjectPicker.noProject_1431', { value1: <FolderIcon /> })}</>
            ) : t('ProjectPicker.addProject_1432')}
          </button>
          {open && (
            <ProjectMenu
              recent={recent}
              selected={paths}
              onAdd={add}
              onBrowse={(source) => void browse(recent, source)}
              onForget={(projectPath) => void forget(projectPath)}
              onClose={close}
              above={Boolean(dock)}
            />
          )}
        </span>
      )}
      {!dock && locked && projects.length === 0 && <span className="muted">{t('ProjectPicker.notSet')}</span>}
    </div>
  )
}
