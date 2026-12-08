import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AgentCall, createRpcClient, Squad, SquadCall, Task, type Conversation } from '@antumi/protocol'
import { selectConversation, selectTask, setSettingsOpen, useCore, watchNewDelegations } from './core-store'

const id = (n: number) => '11111111-1111-4111-8111-' + String(n).padStart(12, '0')
const parent: Conversation = {
  id: id(1), title: 'Main', titleLocked: false, agent: 'codex', workspacePath: '/fixture',
  projectPaths: [], managedWorkspace: false, sessionId: null, createdAt: 0, updatedAt: 0
}
const other = { ...parent, id: id(2) }
const task = Task.parse({ id: 'task', title: 'Task', details: '', repos: [], dependsOn: [], conversationId: parent.id, status: 'running', agent: 'codex', createdAt: 0, updatedAt: 0 })
const agent = AgentCall.parse({
  id: id(10), parentId: parent.id, conversationId: id(11), profile: { id: id(20), name: 'Fixture', agent: 'codex', archivedAt: null, createdAt: 0, updatedAt: 0 },
  result: null, error: null, delivered: false, instruction: 'Review', permissionMode: 'readOnly', readOnly: true, state: 'queued', createdAt: 10, updatedAt: 10
})
const squad = Squad.parse({ id: id(30), name: 'Team', members: [
  { id: id(31), name: 'Lead', role: 'coordinate', agent: 'codex', capability: 'readOnly' },
  { id: id(32), name: 'Worker', role: 'execute', agent: 'codex', capability: 'develop' }
], leaderId: id(31), archivedAt: null, createdAt: 0, updatedAt: 0 })
const team = SquadCall.parse({
  id: id(40), parentId: parent.id, taskId: 'delegated-task', ref: 'team', squad, instruction: 'Review', sources: [],
  permissionMode: 'acceptEdits', allowBypass: false, runId: null, state: 'queued', result: null, error: null,
  version: 0, deliveredVersion: 0, outcomes: [], createdAt: 10, updatedAt: 10
})
let stop: () => void
let rpc: ReturnType<typeof createRpcClient>
function notify(method: 'agentCalls.changed' | 'squadCalls.changed', call: AgentCall | SquadCall) {
  rpc.receive(JSON.stringify({ jsonrpc: '2.0', method, params: { call } }))
}
beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  useCore.setState({ conversations: { [parent.id]: parent, [other.id]: other }, tasks: { [task.id]: task } })
  rpc = createRpcClient(() => {})
  stop = watchNewDelegations(rpc)
})
afterEach(() => stop())

describe('automatically show delegation history', () => {
  it('opens the current parent once and never replays an old detail reveal', () => {
    selectConversation(parent.id)
    useCore.setState({ agentCallFocus: id(50), agentCallReveal: { id: id(50) } })
    notify('agentCalls.changed', agent)
    expect(useCore.getState()).toMatchObject({ selectedConversationId: parent.id, conversationInspectorOpen: true, conversationInspectorTab: 'delegation', agentCallFocus: null, agentCallReveal: null })
    useCore.setState({ conversationInspectorOpen: false })
    notify('agentCalls.changed', { ...agent, state: 'running', updatedAt: 11 })
    notify('agentCalls.changed', agent)
    expect(useCore.getState().conversationInspectorOpen).toBe(false)
  })

  it('does not switch to another parent or open for an old call/resume', () => {
    selectConversation(other.id)
    notify('agentCalls.changed', agent)
    expect(useCore.getState()).toMatchObject({ selectedConversationId: other.id, conversationInspectorOpen: false })
    selectConversation(parent.id)
    notify('agentCalls.changed', { ...agent, id: id(12), updatedAt: 12 })
    notify('agentCalls.changed', { ...agent, id: id(13), attempt: 1 })
    expect(useCore.getState().conversationInspectorOpen).toBe(false)
  })

  it('opens the selected task for a new team call, but does not disturb a currently read record', () => {
    selectTask(task.id, 'chat')
    useCore.setState({ inspectorOpen: false })
    notify('squadCalls.changed', team)
    expect(useCore.getState()).toMatchObject({ selectedId: task.id, inspectorOpen: true, taskInspectorTab: 'delegation', agentCallReveal: null })
    const reveal = { id: id(50) }
    useCore.setState({ agentCallFocus: reveal.id, agentCallReveal: reveal })
    notify('agentCalls.changed', agent)
    expect(useCore.getState().agentCallReveal).toBe(reveal)
  })

  it('does not show over settings or when inspecting a task member', () => {
    selectConversation(parent.id)
    setSettingsOpen(true)
    notify('agentCalls.changed', agent)
    expect(useCore.getState().conversationInspectorOpen).toBe(false)
    setSettingsOpen(false)
    selectTask(task.id, 'chat')
    useCore.setState({ inspectorOpen: false, taskMemberConversationId: id(51) })
    notify('squadCalls.changed', team)
    expect(useCore.getState().inspectorOpen).toBe(false)
  })
})
