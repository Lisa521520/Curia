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

  it('keeps the fields later clients added when an older client leaves them out, while explicit values still win', () => {
    const reviewer = store.save({ name: 'Reviewer', agent: 'claude' })
    const squad = '123e4567-e89b-42d3-a456-426614174000'
    const full = store.save({
      name: 'Developer', agent: 'claude', capability: 'develop', audience: 'both', delegationMode: 'acceptEdits',
      skills: [{ repo: 'r', skill: 's' }], mcpServers: ['mine'], callableProfiles: [reviewer.id], callableSquads: [squad]
    })
    // What a desktop client from before those fields sends: only the fields it knows about.
    const { id, ...legacy } = rpcSchemas['agentProfiles.save'].params.parse({
      name: 'Developer', agent: 'claude', capability: 'develop', description: 'Updated', id: full.id
    })
    for (const omitted of ['delegationMode', 'skills', 'mcpServers', 'callableProfiles', 'callableSquads', 'audience']) {
      expect(legacy).not.toHaveProperty(omitted)
    }
    expect(store.save(legacy, id)).toMatchObject({
      description: 'Updated', delegationMode: 'acceptEdits', skills: [{ repo: 'r', skill: 's' }],
      mcpServers: ['mine'], callableProfiles: [reviewer.id], callableSquads: [squad], audience: 'both'
    })
    // Changing one of them leaves the rest as they were.
    expect(store.save({ ...legacy, audience: 'channels' }, id)).toMatchObject({
      audience: 'channels', delegationMode: 'acceptEdits', skills: [{ repo: 'r', skill: 's' }],
      mcpServers: ['mine'], callableProfiles: [reviewer.id], callableSquads: [squad]
    })
    // An explicit null, empty list or 'user' still clears or restores it.
    expect(store.save({ ...legacy, delegationMode: null, skills: null, mcpServers: null, callableProfiles: [], callableSquads: [], audience: 'user' }, id)).toMatchObject({
      delegationMode: null, skills: null, mcpServers: null, callableProfiles: [], callableSquads: [], audience: 'user'
    })
    // A new profile saved without them still gets the defaults.
    expect(store.save(rpcSchemas['agentProfiles.save'].params.parse({ name: 'Fresh', agent: 'claude' }))).toMatchObject({
      delegationMode: null, skills: null, mcpServers: null, callableProfiles: [], callableSquads: [], audience: 'user'
    })
  })
})
