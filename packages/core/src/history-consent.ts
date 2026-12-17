// Modified for Curia; see MODIFICATIONS.md.
import { randomUUID } from 'node:crypto'
import {
  conversationReferenceId, type Conversation, type HistoryAccess, type HistoryAccessRequest,
  type HistoryQuery
} from '@antumi/protocol'
import type { HistoryReadTarget } from './history-reader'
import type { ToolOutcome } from './mcp-browser-tools'
import { Rejection } from './rejection'
import type { Connection } from './rpc-server'

export type HistorySubject = Omit<HistoryAccessRequest, 'scope' | 'requestId' | 'expiresAt'> & {
  stageId: string
  sessionId: string
  turnRef: string
  unattended: boolean
}

type HistoryResult = ToolOutcome | Promise<ToolOutcome>
type Pending = {
  request: HistoryAccessRequest
  finish(desktop: Connection | null): void
}
type InFlight = { valid(): boolean; cancel(): void }

type HistoryAncestry = {
  get(id: string): Conversation | null
  unattended(id: string): boolean
  squadLeader(runId: string): string | null
  teamCaller(taskId: string): string | null
}

// A subordinate cannot ask to read history on behalf of a run nobody is watching. A missing
// parent or a cycle leaves its path to an interactive user unverified.
export function historyUnattended(first: Conversation, ancestry: HistoryAncestry): boolean {
  const seen = new Set<string>()
  for (let current: Conversation | null = first; current;) {
    if (seen.has(current.id) || current.channel || ancestry.unattended(current.id)) return true
    seen.add(current.id)
    const parent = current.parentConversationId ?? current.helperOf
    const above = parent || (current.squadRunId ? ancestry.squadLeader(current.squadRunId) : null)
    if (current.squadRunId && !above) return true
    const next = above || (current.taskId ? ancestry.teamCaller(current.taskId) : null)
    if (!next) return false
    current = ancestry.get(next)
  }
  return true
}

const REFUSED = { text: '这次未获得读取 Curia 记录的许可。请勿重试同一请求。', isError: true } as const
const MISSING = { text: '找不到唯一匹配的记录，可能已删除。请核对完整 id。', isError: true } as const
const DISABLED = { text: '用户已在设置里关闭了读取 Curia 记录。请勿重试。', isError: true } as const
const REQUEST_TIMEOUT_MS = 45_000
const MAX_PENDING = 12

export class HistoryConsent {
  private readonly requests = new Map<string, Pending>()
  private readonly inFlight = new Map<string, Set<InFlight>>()
  private revision = 0
  private mode: HistoryAccess = 'ask'

  constructor(
    private readonly dependencies: {
      changed(): void
      desktopConnected(connection?: Connection): boolean
      subject(id: string): HistorySubject | null
      owns(subject: HistorySubject, pid: number, signal: AbortSignal): Promise<boolean | null>
      record(id: string): HistoryReadTarget | null
      list(id: string, query: Extract<HistoryQuery, { kind: 'list' }>): HistoryResult
      read(id: string, record: HistoryReadTarget, query: Extract<HistoryQuery, { kind: 'read' }>): HistoryResult
    },
    private readonly timeoutMs = REQUEST_TIMEOUT_MS
  ) {}

  setMode(mode: HistoryAccess): void {
    if (this.mode === mode) return
    this.mode = mode
    this.revision++
    for (const calls of this.inFlight.values()) calls.forEach((call) => call.cancel())
  }

  pending(): HistoryAccessRequest[] {
    this.sweep()
    return Array.from(this.requests.values(), (each) => each.request)
  }

  decide(requestId: string, allow: boolean, desktop: Connection): void {
    this.sweep()
    const pending = this.requests.get(requestId)
    if (!pending) throw new Rejection('history-request-gone', '请求已结束。')
    pending.finish(allow ? desktop : null)
  }

  cancel(id: string): void {
    this.inFlight.get(id)?.forEach((call) => call.cancel())
  }

  sweep(): void {
    for (const calls of this.inFlight.values()) for (const call of calls) if (!call.valid()) call.cancel()
  }

  async query(connection: Connection, id: string, pid: number, query: HistoryQuery): Promise<ToolOutcome> {
    const mode = this.mode
    const revision = this.revision
    const asking = mode === 'ask'
    if (mode === 'off') return DISABLED
    if (query.from > query.to) return REFUSED

    const subject = this.dependencies.subject(id)
    if (!subject || (asking && (subject.unattended || !this.dependencies.desktopConnected()))) return REFUSED
    const controller = new AbortController()
    const cancel = () => controller.abort()
    const { signal } = controller
    const expiresAt = Date.now() + this.timeoutMs
    let desktop: Connection | null = null
    const valid = () => !signal.aborted && Date.now() < expiresAt && revision === this.revision
      && this.sameTurn(subject, asking) && (!asking || this.dependencies.desktopConnected(desktop ?? undefined))
    const call = { valid, cancel }
    const calls = this.inFlight.get(id) ?? new Set<InFlight>()
    calls.add(call)
    this.inFlight.set(id, calls)
    const clear = connection.onClose(cancel)
    const timer = setTimeout(cancel, this.timeoutMs)
    timer.unref()
    const cancelled = new Promise<ToolOutcome>((resolve) => signal.addEventListener('abort', () => resolve(REFUSED), { once: true }))

    const serve = async (): Promise<ToolOutcome> => {
      if (await this.dependencies.owns(subject, pid, signal) !== true || !valid()) return REFUSED
      // Capture the exact record before asking. A missing id also waits for a decision so a
      // refusal does not tell the requester whether a record exists.
      const lookup = query.kind === 'read' ? conversationReferenceId(query.id) ?? query.id : ''
      const record = query.kind === 'read' ? this.dependencies.record(lookup) : null
      if (!asking && query.kind === 'read' && !record) return MISSING

      if (asking) {
        if (this.requests.size >= MAX_PENDING) return REFUSED
        const { kind, from, to } = query
        const scope: HistoryAccessRequest['scope'] = kind === 'list'
          ? { kind, limit: query.limit, searching: Boolean(query.query), from, to }
          : {
            kind, recordId: record?.recordId ?? (/^[a-z0-9-]{4,100}$/i.test(lookup) ? lookup.slice(0, 36) : ''),
            recordTitle: record?.recordTitle ?? '', recordKind: record?.recordKind ?? 'conversation',
            ...(!record ? { unresolved: true as const } : {}), maxChars: query.maxChars, from, to
          }
        const request: HistoryAccessRequest = {
          requestId: randomUUID(), conversationId: subject.conversationId, conversationTitle: subject.conversationTitle,
          agent: subject.agent, providerName: subject.providerName, model: subject.model, expiresAt, scope
        }
        desktop = await this.confirm(request, signal)
        if (!desktop || !valid() || await this.dependencies.owns(subject, pid, signal) !== true) return REFUSED
      }
      if (!valid()) return REFUSED
      const outcome = query.kind === 'list' ? this.dependencies.list(id, query)
        : record ? this.dependencies.read(id, record, query) : MISSING
      const resolved = outcome instanceof Promise ? await outcome : outcome
      return valid() ? resolved : REFUSED
    }
    try {
      return await Promise.race([serve(), cancelled])
    } catch {
      return REFUSED
    } finally {
      clearTimeout(timer)
      clear()
      cancel()
      calls.delete(call)
      if (!calls.size) this.inFlight.delete(id)
    }
  }

  private confirm(request: HistoryAccessRequest, signal: AbortSignal): Promise<Connection | null> {
    if (signal.aborted) return Promise.resolve(null)
    return new Promise((resolve) => {
      const onAbort = () => finish(null)
      const finish = (desktop: Connection | null) => {
        if (!this.requests.delete(request.requestId)) return
        signal.removeEventListener('abort', onAbort)
        resolve(desktop)
        this.dependencies.changed()
      }
      signal.addEventListener('abort', onAbort, { once: true })
      this.requests.set(request.requestId, { request, finish })
      this.dependencies.changed()
    })
  }

  private sameTurn(subject: HistorySubject, asking: boolean): boolean {
    try {
      const current = this.dependencies.subject(subject.conversationId)
      return Boolean(current && (!asking || !current.unattended) && current.stageId === subject.stageId
        && current.sessionId === subject.sessionId && current.turnRef === subject.turnRef
        && current.agent === subject.agent && current.providerName === subject.providerName && current.model === subject.model)
    } catch { return false }
  }
}
