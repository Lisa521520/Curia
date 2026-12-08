import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { presentedFiles } from '@antumi/protocol'
import { conversationPresentRoots, presentFiles, type PresentRoot } from './mcp-present'
import { createMcpHandler } from './mcp-server'
import { antumiReadTools } from './agent-command'

let dir: string
let workspace: string
let extra: string
let sessions: string
let output: string
let outside: string
let roots: PresentRoot[]

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'antumi-present-'))
  workspace = path.join(dir, 'workspace')
  extra = path.join(dir, 'extra')
  sessions = path.join(dir, 'sessions')
  output = path.join(sessions, 'conversation.previews')
  outside = path.join(dir, 'outside')
  await Promise.all([workspace, extra, output, outside].map((name) => mkdir(name, { recursive: true })))
  await Promise.all([workspace, extra, output, outside].map((name) => writeFile(path.join(name, 'report.docx'), 'synthetic data')))
  roots = [{ path: workspace }, { path: extra }, { path: output, anchor: sessions }]
})
afterEach(async () => { await rm(dir, { recursive: true, force: true }) })

const frame = (method: string, params?: unknown) => JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })

describe('scoped deliverables', () => {
  it('declares existing regular files from workspace, selected projects, or anchored output, without changing them', async () => {
    const files = await presentFiles([{ path: 'report.docx', description: 'Final' }, { path: path.join(extra, 'report.docx') }, { path: path.join(output, 'report.docx') }], workspace, roots)
    // Temporary dirs can themselves be aliases on some hosts (e.g. macOS /var).
    expect(files.map((file) => path.basename(file.path))).toEqual(['report.docx', 'report.docx', 'report.docx'])
    expect(files.map((file) => path.basename(path.dirname(file.path)))).toEqual(['workspace', 'extra', 'conversation.previews'])
    expect(files[0]?.description).toBe('Final')
  })
  it('refuses missing files, directories, and files outside the selected roots', async () => {
    for (const file of ['missing.docx', workspace, path.join(outside, 'report.docx'), '../outside/report.docx', path.join(dir, 'extra-other', 'report.docx')]) {
      await expect(presentFiles([{ path: file }], workspace, roots)).rejects.toThrow()
    }
  })
  it.runIf(process.platform !== 'win32')('refuses final symlinks and parents whose targets leave the workspace', async () => {
    await symlink(path.join(workspace, 'report.docx'), path.join(workspace, 'alias.docx'))
    await symlink(outside, path.join(workspace, 'external'))
    await expect(presentFiles([{ path: 'alias.docx' }], workspace, roots)).rejects.toThrow()
    await expect(presentFiles([{ path: 'external/report.docx' }], workspace, roots)).rejects.toThrow()
  })
  it.runIf(process.platform !== 'win32')('does not grant an anchored output root that becomes a symlink', async () => {
    await rm(output, { recursive: true })
    await symlink(outside, output)
    await expect(presentFiles([{ path: path.join(output, 'report.docx') }], workspace, roots)).rejects.toThrow()
  })
  it('uses only the current conversation output directory and anchors duplicate managed roots', () => {
    const managed = path.join(sessions, 'conversation', 'workspace')
    const conversation = { id: 'conversation', workspacePath: managed, managedWorkspace: true, projectPaths: [managed, extra] }
    expect(conversationPresentRoots(conversation, sessions, output)).toEqual([
      { path: managed, anchor: sessions }, { path: managed, anchor: sessions }, { path: extra }, { path: output, anchor: sessions }
    ])
    expect(conversationPresentRoots(conversation, sessions, path.join(sessions, 'other.previews'))).not.toContainEqual({ path: path.join(sessions, 'other.previews'), anchor: sessions })
  })

  it('keeps present off unscoped MCP and honors the existing process gate', async () => {
    let calls = 0
    let blocked = true
    const present = async (files: Parameters<typeof presentFiles>[0]) => {
      calls++
      return presentFiles(files, workspace, roots)
    }
    const plain = createMcpHandler({ preview: async () => {}, present })
    expect((await plain(frame('tools/list')))?.result).not.toMatchObject({ tools: expect.arrayContaining([expect.objectContaining({ name: 'present' })]) })
    expect((await plain(frame('initialize', { protocolVersion: '2025-06-18' })))?.result).not.toHaveProperty('instructions')
    const scoped = createMcpHandler({ preview: async () => {}, present, gate: async () => blocked ? 'not owner' : null, planOnly: true })
    expect((await scoped(frame('tools/list')))?.result).toMatchObject({ tools: expect.arrayContaining([expect.objectContaining({ name: 'present', annotations: expect.objectContaining({ readOnlyHint: true }) })]) })
    expect((await scoped(frame('initialize', { protocolVersion: '2025-06-18' })))?.result).toMatchObject({ instructions: expect.stringContaining('present') })
    expect(antumiReadTools(false)).toContain('present')
    const params = { name: 'present', arguments: { files: [{ path: 'report.docx', description: 'Final' }] } }
    expect((await scoped(frame('tools/call', params)))?.result).toMatchObject({ isError: true, content: [{ text: 'not owner' }] })
    expect(calls).toBe(0)
    blocked = false
    const result = await scoped(frame('tools/call', params))
    expect(result?.result).toMatchObject({ isError: false, content: [{ text: expect.stringMatching(/^Presented .*report\.docx$/) }] })
    const resultText = (result?.result as { content: { text: string }[] }).content[0]!.text
    expect(presentedFiles({ name: 'antumi.present', status: 'done', input: JSON.stringify(params.arguments), output: resultText })[0]).toMatchObject({ description: 'Final' })
    expect(calls).toBe(1)
    // Atomic rejection: do not publish a partial list if one file cannot be declared.
    const invalid = await scoped(frame('tools/call', { name: 'present', arguments: { files: [{ path: 'report.docx' }, { path: 'missing.docx' }] } }))
    expect(invalid?.result).toMatchObject({ isError: true, content: [{ text: expect.not.stringContaining('Presented ') }] })
  })
})
