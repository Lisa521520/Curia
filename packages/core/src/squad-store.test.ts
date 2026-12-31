// Modified for Curia; see MODIFICATIONS.md.
import { mkdtempSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { rpcSchemas, SquadFields } from '@antumi/protocol'
import { SquadStore } from './squad-store'
import { MIGRATIONS, TaskStore } from './task-store'
import { applyLegacyMigrations } from './legacy-database'

const lead = '00000001-0000-4000-8000-000000000000'
const team = { name: 'Team', leaderId: lead, members: [
  { id: lead, name: 'Lead', agent: 'claude' as const, capability: 'readOnly' as const },
  { id: '00000002-0000-4000-8000-000000000000', name: 'Dev', agent: 'codex' as const, capability: 'develop' as const }
] }

describe('squad persistence', () => {
  let root: string
  beforeEach(() => { root = mkdtempSync(path.join(os.tmpdir(), 'antumi-squad-store-')) })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })
  it('upgrades existing tasks without changing their agent, projects or status', () => {
    const file = path.join(root, 'db')
    const legacy = new DatabaseSync(file)
    applyLegacyMigrations(legacy, MIGRATIONS.slice(0, -1))
    legacy.prepare("INSERT INTO tasks (id, title, slug, status, agent, created_at, updated_at) VALUES ('old', 'Legacy task', 'legacy-task', 'pending', 'claude', 1, 1)").run()
    legacy.prepare("INSERT INTO task_repos (task_id, position, path) VALUES ('old', 0, '/project')").run()
    legacy.close()
    const tasks = new TaskStore(file)
    expect(tasks.get('old')).toMatchObject({ title: 'Legacy task', slug: 'legacy-task', status: 'pending', agent: 'claude', squadId: null, repos: [{ path: '/project' }] })
    const squads = new SquadStore(file)
    expect(squads.list()).toEqual([])
    squads.close(); tasks.close()
  })
  it('accepts numbered team icons and explicit automatic selection through RPC without adding a default', () => {
    for (let avatarId = 1; avatarId <= 100; avatarId++) {
      expect(rpcSchemas['squads.create'].params.parse({ ...team, avatarId }).avatarId).toBe(avatarId)
      expect(rpcSchemas['squads.update'].params.parse({ ...team, id: lead, avatarId }).avatarId).toBe(avatarId)
    }
    expect(SquadFields.parse({ ...team, avatarId: null }).avatarId).toBeNull()
    expect(SquadFields.parse(team)).not.toHaveProperty('avatarId')
  })
  it.each([0, -1, 101, 1.5, '1', NaN, Infinity])('rejects invalid team icon identifiers %s', (avatarId) => {
    expect(rpcSchemas['squads.create'].params.safeParse({ ...team, avatarId }).success).toBe(false)
    expect(rpcSchemas['squads.update'].params.safeParse({ ...team, id: lead, avatarId }).success).toBe(false)
  })
  it('persists team icon choices across restart and archive, preserves old client edits, and resets explicitly', () => {
    const file = path.join(root, 'db')
    new TaskStore(file).close()
    let squads = new SquadStore(file)
    try {
      const old = squads.create(team)
      expect(old).not.toHaveProperty('avatarId')
      expect(squads.get(old.id)).not.toHaveProperty('avatarId')
      expect(squads.update(old.id, { ...team, avatarId: 100 }).avatarId).toBe(100)
      squads.close(); squads = new SquadStore(file)
      expect(squads.list()).toMatchObject([{ id: old.id, avatarId: 100 }])

      const { id, ...legacyEdit } = rpcSchemas['squads.update'].params.parse({ ...team, id: old.id, description: 'Edited' })
      expect(legacyEdit).not.toHaveProperty('avatarId')
      expect(squads.update(id, legacyEdit)).toMatchObject({ description: 'Edited', avatarId: 100 })
      expect(squads.update(id, { ...team, avatarId: undefined }).avatarId).toBe(100)
      expect(squads.archive(id, true).avatarId).toBe(100)
      expect(squads.archive(id, false).avatarId).toBe(100)
      expect(squads.update(id, { ...team, avatarId: null }).avatarId).toBeNull()
      squads.close(); squads = new SquadStore(file)
      expect(squads.get(id).avatarId).toBeNull()
    } finally { squads.close() }
  })
  it('persists archive and restore independently of stored task runs', () => {
    const file = path.join(root, 'db')
    const tasks = new TaskStore(file)
    let squads = new SquadStore(file)
    const lead = '00000001-0000-4000-8000-000000000000'
    const dev = '00000002-0000-4000-8000-000000000000'
    const squad = squads.create({ name: 'Team', leaderId: lead, members: [
      { id: lead, name: 'Lead', agent: 'claude', capability: 'readOnly' },
      { id: dev, name: 'Dev', agent: 'codex', capability: 'develop' }
    ] })
    squads.archive(squad.id, true); squads.close()
    squads = new SquadStore(file)
    expect(squads.get(squad.id).archivedAt).not.toBeNull()
    squads.archive(squad.id, false)
    expect(squads.get(squad.id).archivedAt).toBeNull()
    squads.close(); tasks.close()
  })
  it('persists a larger roster across restart and can update it without truncating members', () => {
    const file = path.join(root, 'db')
    const tasks = new TaskStore(file)
    let squads = new SquadStore(file)
    const members = Array.from({ length: 12 }, (_, i) => ({
      id: `${String(i + 1).padStart(8, '0')}-0000-4000-8000-000000000000`,
      name: `Member ${i + 1}`, agent: 'codex' as const,
      capability: i === 0 ? 'develop' as const : 'readOnly' as const
    }))
    const created = squads.create({ name: 'Large team', leaderId: members[7]!.id, members: members.slice(0, 8) })
    squads.update(created.id, { ...created, members })
    squads.close()
    squads = new SquadStore(file)
    const restored = squads.list()
    expect(restored).toHaveLength(1)
    expect(restored[0]!.members.map((member) => member.id)).toEqual(members.map((member) => member.id))
    expect(restored[0]!.leaderId).toBe(members[7]!.id)
    squads.close(); tasks.close()
  })
  it('enforces the edit revision on updates and advances it even within one millisecond', () => {
    const file = path.join(root, 'db')
    new TaskStore(file).close()
    let at = 1000
    const squads = new SquadStore(file, () => at)
    try {
      const created = squads.create(team)
      const first = squads.update(created.id, { ...team, description: 'First' }, created.updatedAt)
      expect(first.updatedAt).toBe(1001)
      expect(() => squads.update(created.id, { ...team, description: 'Stale' }, created.updatedAt)).toThrow(expect.objectContaining({ reason: 'squad-changed' }))
      expect(squads.get(created.id)).toMatchObject({ description: 'First', updatedAt: 1001 })
      // No base keeps the old last-write-wins behavior, and the revision still moves forward.
      expect(squads.update(created.id, { ...team, description: 'Missing base' })).toMatchObject({ description: 'Missing base', updatedAt: 1002 })
      expect(squads.archive(created.id, true).updatedAt).toBe(1003)
    } finally { squads.close() }
  })
})
