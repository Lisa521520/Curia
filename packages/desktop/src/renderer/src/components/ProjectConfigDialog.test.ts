// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { configOf, draftForLoadedConfig, fillFromSuggestion, isCurrentConfigResponse, planConfigLoad, projectConfigSummary } from './ProjectConfigDialog'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

describe('the project config form', () => {
  it('turns the fields into the file, one copied path a line, blanks dropped', () => {
    expect(configOf({ copy: '.env\n\n  config/local.yml  \n.env', setup: '  go mod download ', check: '' })).toEqual({ copy: ['.env', 'config/local.yml'], setup: 'go mod download' })
    expect(configOf({ copy: '\n', setup: ' ', check: '' })).toEqual({})
  })

  it("sums a config up for the project's row", () => {
    expect(projectConfigSummary({ copy: ['.env'], setup: 'uv sync', check: 'uv run pytest' })).toBe('复制 1 个文件 · 准备命令 · 验收命令')
    expect(projectConfigSummary({ check: 'cargo test' })).toBe('验收命令')
    expect(projectConfigSummary({})).toBeNull()
  })

  it('fills only the empty fields from a suggestion, and says by what', () => {
    const suggestion = { config: { copy: ['.env'], setup: 'pnpm install', check: 'pnpm test' }, from: ['pnpm'] }
    const result = fillFromSuggestion({ copy: '', setup: 'make deps', check: '' }, suggestion)
    expect(result.draft).toEqual({ copy: '.env', setup: 'make deps', check: 'pnpm test' })
    expect(result.note).toBe('按 pnpm 填入复制的文件、验收命令。保存前请检查命令。')
  })

  it('changes nothing it has no word for, and says why', () => {
    const draft = { copy: '', setup: 'make deps', check: 'make test' }
    expect(fillFromSuggestion(draft, { config: {}, from: [] })).toEqual({ draft, note: '未识别项目类型，请手动填写。' })
    expect(fillFromSuggestion(draft, { config: { setup: 'go mod download' }, from: ['Go'] }).note).toContain('可自动填写的字段已有内容')
  })
})

describe('loading the project config across reconnects', () => {
  const A = '/work/alpha'
  const B = '/work/beta'

  it('waits for the first connection, loads the project once, and keeps its draft on reconnect', () => {
    // Opened while disconnected: nothing can be fetched, and the form is emptied for this project.
    expect(planConfigLoad({ connected: false, projectPath: A, loadedPath: null, draftPath: null })).toEqual({ action: 'wait', resetDraft: true })
    // The first connection arrives: load the project.
    expect(planConfigLoad({ connected: true, projectPath: A, loadedPath: null, draftPath: A })).toEqual({ action: 'load', resetDraft: false })
    // Reconnected (new rpc object, same project): the draft, edited or not, is left alone.
    expect(planConfigLoad({ connected: true, projectPath: A, loadedPath: A, draftPath: A })).toEqual({ action: 'keep' })
  })

  it('retries a failed or cut-off load on reconnect without discarding what was typed', () => {
    expect(planConfigLoad({ connected: true, projectPath: A, loadedPath: null, draftPath: A })).toEqual({ action: 'load', resetDraft: false })
    // While still disconnected, a broken form stays as it is; the reconnect performs the retry.
    expect(planConfigLoad({ connected: false, projectPath: A, loadedPath: null, draftPath: A })).toEqual({ action: 'wait', resetDraft: false })
  })

  it('resets the draft and loads when the project changes, even across a disconnect', () => {
    expect(planConfigLoad({ connected: true, projectPath: B, loadedPath: A, draftPath: A })).toEqual({ action: 'load', resetDraft: true })
    expect(planConfigLoad({ connected: false, projectPath: B, loadedPath: A, draftPath: A })).toEqual({ action: 'wait', resetDraft: true })
    // Back to alpha after beta's load failed: alpha was invalidated, so it loads again instead of
    // keeping beta's state.
    expect(planConfigLoad({ connected: true, projectPath: A, loadedPath: null, draftPath: B })).toEqual({ action: 'load', resetDraft: true })
  })

  it('drops a response from an older request or for another project', () => {
    expect(isCurrentConfigResponse({ currentPath: A, requestPath: A, requestId: 2, latestRequestId: 2 })).toBe(true)
    // An earlier request for the same project, superseded by a retry.
    expect(isCurrentConfigResponse({ currentPath: A, requestPath: A, requestId: 1, latestRequestId: 2 })).toBe(false)
    // The dialog moved to another project while alpha's answer was on its way.
    expect(isCurrentConfigResponse({ currentPath: B, requestPath: A, requestId: 2, latestRequestId: 2 })).toBe(false)
  })

  it('fills an untouched form from the file but keeps a typed draft when a retry succeeds', () => {
    expect(draftForLoadedConfig(false, { copy: ['.env'], setup: 'pnpm install', check: '' })).toEqual({ copy: '.env', setup: 'pnpm install', check: '' })
    expect(draftForLoadedConfig(false, undefined)).toEqual({ copy: '', setup: '', check: '' })
    expect(draftForLoadedConfig(true, { setup: 'pnpm install' })).toBeNull()
  })

  it('wires the dialog to the reconnect gate and saves with the current connection', () => {
    const source = readFileSync(new URL('./ProjectConfigDialog.tsx', import.meta.url), 'utf8')
    expect(source).toContain("const plan = planConfigLoad({ connected: rpc !== null, projectPath, loadedPath: loadedPath.current, draftPath: draftPath.current })")
    expect(source).toContain("if (plan.action === 'keep') return")
    expect(source).toContain("const accept = () => current && isCurrentConfigResponse({ currentPath: pathRef.current, requestPath: projectPath, requestId, latestRequestId: requestSeq.current })")
    expect(source).toContain('const next = draftForLoadedConfig(edited.current, info?.config)')
    expect(source).toContain('}, [rpc, projectPath])')
    expect(source).not.toContain('}, [rpc, projectPath, draft])')
    // Saving uses perform, which reads the latest rpc, so it works again after reconnecting.
    expect(source).toContain("const result = await perform(async (connection) => ({ saved: await connection.call('projects.writeConfig', { path: projectPath, config }) }))")
    expect(source).not.toContain("rpc.call('projects.writeConfig'")
  })
})
