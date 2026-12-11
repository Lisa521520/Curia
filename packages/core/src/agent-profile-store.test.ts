import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AgentProfile, AgentProfileFields, rpcSchemas } from '@antumi/protocol'
import { AgentProfileStore } from './agent-profile-store'
import { TaskStore } from './task-store'

const fields = { name: 'Reviewer', agent: 'claude' } as const

describe('saved agent avatars', () => {
  let root: string
  let file: string
  let store: AgentProfileStore

  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'antumi-avatar-'))
    file = path.join(root, 'antumi.db')
    new TaskStore(file).close()
    store = new AgentProfileStore(file)
  })

  afterEach(() => {
    store.close()
    rmSync(root, { recursive: true, force: true })
  })

  it('accepts all numbered avatars and explicit automatic selection, without adding a default', () => {
    for (let avatarId = 1; avatarId <= 100; avatarId++) {
      expect(AgentProfileFields.parse({ ...fields, avatarId }).avatarId).toBe(avatarId)
      expect(rpcSchemas['agentProfiles.save'].params.parse({ ...fields, avatarId }).avatarId).toBe(avatarId)
    }
    expect(AgentProfileFields.parse({ ...fields, avatarId: null }).avatarId).toBeNull()
    expect(AgentProfileFields.parse(fields)).not.toHaveProperty('avatarId')
  })

  it.each([0, -1, 101, 1.5, '1', NaN, Infinity])('rejects an invalid avatar identifier %s', (avatarId) => {
    expect(AgentProfileFields.safeParse({ ...fields, avatarId }).success).toBe(false)
    expect(rpcSchemas['agentProfiles.save'].params.safeParse({ ...fields, avatarId }).success).toBe(false)
  })

  it('reads existing profiles without a selection, persists choices through reopening, and resets explicitly', () => {
    const old = store.save(fields)
    expect(old).not.toHaveProperty('avatarId')
    expect(AgentProfile.parse(store.get(old.id))).not.toHaveProperty('avatarId')
    expect(store.save({ ...fields, avatarId: 100 }, old.id).avatarId).toBe(100)
    store.close()
    store = new AgentProfileStore(file)
    expect(store.list()).toMatchObject([{ id: old.id, avatarId: 100 }])

    // Older clients omit the optional field when editing any other configuration.
    const { id, ...legacyEdit } = rpcSchemas['agentProfiles.save'].params.parse({ ...fields, id: old.id, description: 'Updated' })
    expect(legacyEdit).not.toHaveProperty('avatarId')
    expect(store.save(legacyEdit, id)).toMatchObject({ description: 'Updated', avatarId: 100 })
    expect(store.save({ ...fields, avatarId: undefined }, old.id).avatarId).toBe(100)
    expect(store.archive(old.id, true).avatarId).toBe(100)
    expect(store.archive(old.id, false).avatarId).toBe(100)

    expect(store.save({ ...fields, avatarId: null }, old.id).avatarId).toBeNull()
    store.close()
    store = new AgentProfileStore(file)
    expect(store.get(old.id).avatarId).toBeNull()
  })
})
