// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

const { ProjectPicker, projectLocation } = await import('./ProjectPicker')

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
