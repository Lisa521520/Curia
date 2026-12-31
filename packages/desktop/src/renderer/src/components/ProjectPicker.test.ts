// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

const {
  ProjectPicker,
  projectLocation,
  chosenProjectPaths,
  addProjectPath,
  removeProjectPath,
  promoteProjectPath,
  projectsAfterFailure
} = await import('./ProjectPicker')

describe('projectLocation', () => {
  const mac = { path: '/Users/ann', windows: false }

  it('names the folder holding a project, with core\'s home as ~', () => {
    expect(projectLocation('/Users/ann/ai-projects/antumi', mac)).toBe('~/ai-projects')
    expect(projectLocation('/Users/ann/antumi', mac)).toBe('~')
    expect(projectLocation('/home/ann/code/antumi/', { path: '/home/ann/', windows: false })).toBe('~/code')
  })

  it('leaves a folder outside home, or only sharing its prefix, as it is', () => {
    expect(projectLocation('/opt/src/antumi', mac)).toBe('/opt/src')
    expect(projectLocation('/Users/anna/code/antumi', mac)).toBe('/Users/anna/code')
    expect(projectLocation('/antumi', mac)).toBe('/')
  })

  it('keeps Windows paths whole, where ~ is not a folder anyone types', () => {
    const windows = { path: 'C:\\Users\\ann', windows: true }
    expect(projectLocation('C:\\Users\\ann\\code\\antumi', windows)).toBe('C:\\Users\\ann\\code')
    expect(projectLocation('D:\\antumi', windows)).toBe('D:\\')
    expect(projectLocation('\\\\wsl$\\Ubuntu\\home\\ann\\antumi', windows)).toBe('\\\\wsl$\\Ubuntu\\home\\ann')
  })

  it('shows the folder without ~ when core did not say where home is', () => {
    expect(projectLocation('/Users/ann/ai-projects/antumi')).toBe('/Users/ann/ai-projects')
  })
})

describe('summary project selector', () => {
  const render = (paths: readonly string[], options: { locked?: boolean; primaryLocked?: boolean; maxProjects?: number } = {}) =>
    renderToStaticMarkup(createElement(ProjectPicker, {
      projects: paths.map((path) => ({ path, worktreePath: null })),
      onChange: () => {},
      summary: true,
      ...options
    }))

  it('gives the draft one selector without projects or with just the primary project', () => {
    const empty = render([])
    expect(empty).toContain('project-picker-summary')
    expect(empty).toContain('添加项目')
    expect(empty.match(/<button/g)).toHaveLength(1)
    const single = render(['/work/site'])
    expect(single).toContain('class="chat-projects-name">site</span>')
    expect(single).not.toContain('chat-projects-count')
    expect(single.match(/<button/g)).toHaveLength(1)
  })

  it('keeps the primary visible and counts the extras at capacity', () => {
    const html = render(['/work/frontend', '/work/backend'], { maxProjects: 2, primaryLocked: true })
    expect(html).toContain('class="chat-projects-name">frontend</span>')
    expect(html).toContain('class="chat-projects-count">+1</span>')
    expect(html).toContain('aria-label="frontend、backend"')
    expect(html.match(/<button/g)).toHaveLength(1)
    expect(html).not.toContain('disabled=""')
  })

  it('disables changes while locked without hiding the selection', () => {
    expect(render(['/work/site'], { locked: true })).toMatch(/<button[^>]*disabled=""[^>]*>/)
    expect(render([], { locked: true })).toMatch(/<button[^>]*disabled=""[^>]*>/)
  })
})

describe('summary project picks while a save is on its way', () => {
  it('builds consecutive adds on the pending list so no project is dropped', () => {
    const saved = ['/work/a']
    let pending: readonly string[] | null = null
    const sent: string[][] = []
    const pick = (next: string[]) => {
      pending = next
      sent.push(next)
    }
    // The task still shows `saved` while the first update is on its way.
    pick(addProjectPath(chosenProjectPaths(saved, pending), '/work/b'))
    pick(addProjectPath(chosenProjectPaths(saved, pending), '/work/c'))
    expect(sent).toEqual([['/work/a', '/work/b'], ['/work/a', '/work/b', '/work/c']])
  })

  it('does not resurrect a project removed just before another was added', () => {
    const saved = ['/work/a', '/work/b']
    let pending: readonly string[] | null = null
    pending = removeProjectPath(chosenProjectPaths(saved, pending), '/work/b')
    pending = addProjectPath(chosenProjectPaths(saved, pending), '/work/c')
    expect(pending).toEqual(['/work/a', '/work/c'])
    expect(pending).not.toContain('/work/b')
  })

  it('builds a remove and a promote on the pending list too', () => {
    const saved = ['/work/a', '/work/b', '/work/c']
    let pending: readonly string[] | null = null
    pending = removeProjectPath(chosenProjectPaths(saved, pending), '/work/b')
    pending = promoteProjectPath(chosenProjectPaths(saved, pending), '/work/c')
    expect(pending).toEqual(['/work/c', '/work/a'])
  })

  it('keeps a later pick when an earlier save fails, and rolls back the failed latest one', () => {
    const saved = ['/work/a']
    const first = addProjectPath(chosenProjectPaths(saved, null), '/work/b')
    const second = addProjectPath(chosenProjectPaths(saved, first), '/work/c')
    // The first save fails while the second pick is already the latest: the second stays.
    expect(projectsAfterFailure(second, first)).toBe(second)
    // The latest save fails: show what the task has again, so the project can be picked again.
    const rolledBack = projectsAfterFailure(second, second)
    expect(rolledBack).toBeNull()
    expect(chosenProjectPaths(saved, rolledBack)).toEqual(['/work/a'])
    expect(addProjectPath(chosenProjectPaths(saved, rolledBack), '/work/c')).toEqual(['/work/a', '/work/c'])
  })
})
