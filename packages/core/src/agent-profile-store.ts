// Modified for Curia; see MODIFICATIONS.md.
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { AgentCall, AgentProfile, AgentProfileFields, AgentProfileSaveFields } from '@antumi/protocol'
import { Rejection } from './rejection'

export class AgentProfileStore {
  private readonly db: DatabaseSync
  constructor(file: string, private readonly now: () => number = Date.now) {
    this.db = new DatabaseSync(file)
    this.db.exec('PRAGMA journal_mode = WAL')
  }
  close(): void { this.db.close() }
  list(): AgentProfile[] {
    return this.db.prepare('SELECT data FROM agent_profiles ORDER BY rowid DESC').all().map((row) => AgentProfile.parse(JSON.parse(String(row.data))))
  }
  find(id: string): AgentProfile | null {
    const row = this.db.prepare('SELECT data FROM agent_profiles WHERE id = ?').get(id)
    return row ? AgentProfile.parse(JSON.parse(String(row.data))) : null
  }
  get(id: string): AgentProfile {
    const profile = this.find(id)
    if (!profile) throw new Rejection('profile-not-found', '智能体不存在')
    return profile
  }
  save(fields: AgentProfileFields, id?: string): AgentProfile {
    const at = this.now()
    const current = id ? this.get(id) : null
    const given = AgentProfileSaveFields.parse(fields)
    const parsed = AgentProfileFields.parse(given)
    // Fields added after the first clients keep their saved value when an older client leaves them
    // out; one sent as null, [] or 'user' is given and still replaces it.
    if (current) {
      if (given.delegationMode === undefined) parsed.delegationMode = current.delegationMode
      if (given.skills === undefined) parsed.skills = current.skills
      if (given.mcpServers === undefined) parsed.mcpServers = current.mcpServers
      if (given.callableProfiles === undefined) parsed.callableProfiles = current.callableProfiles
      if (given.callableSquads === undefined) parsed.callableSquads = current.callableSquads
      if (given.audience === undefined) parsed.audience = current.audience
    }
    // The avatar remains selected when a client without this optional field saves the profile.
    if (parsed.avatarId === undefined) delete parsed.avatarId
    const profile = AgentProfile.parse({ ...(current ?? { id: randomUUID(), archivedAt: null, createdAt: at }), ...parsed, updatedAt: at })
    this.db.prepare('INSERT INTO agent_profiles(id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').run(profile.id, JSON.stringify(profile))
    return profile
  }
  archive(id: string, archived: boolean): AgentProfile {
    const profile = { ...this.get(id), archivedAt: archived ? this.now() : null, updatedAt: this.now() }
    this.db.prepare('UPDATE agent_profiles SET data = ? WHERE id = ?').run(JSON.stringify(profile), id)
    return profile
  }
  calls(parentId?: string): AgentCall[] {
    const rows = parentId ? this.db.prepare('SELECT data FROM agent_calls WHERE parent_id = ? ORDER BY rowid').all(parentId)
      : this.db.prepare('SELECT data FROM agent_calls ORDER BY rowid').all()
    return rows.map((row) => AgentCall.parse(JSON.parse(String(row.data))))
  }
  call(id: string): AgentCall {
    const row = this.db.prepare('SELECT data FROM agent_calls WHERE id = ?').get(id)
    if (!row) throw new Rejection('agent-call-not-found', '委派记录不存在')
    return AgentCall.parse(JSON.parse(String(row.data)))
  }
  saveCall(call: AgentCall): AgentCall {
    const parsed = AgentCall.parse({ ...call, updatedAt: this.now() })
    this.db.prepare('INSERT INTO agent_calls(id, parent_id, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').run(parsed.id, parsed.parentId, JSON.stringify(parsed))
    return parsed
  }
  patchCall(id: string, patch: Partial<AgentCall>): AgentCall { return this.saveCall({ ...this.call(id), ...patch }) }
  deleteCall(id: string): void { this.db.prepare('DELETE FROM agent_calls WHERE id = ?').run(id) }
}
