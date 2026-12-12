// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, expect, it } from 'vitest'
import { createRpcClient, type RpcConnection } from '@antumi/protocol'
import { useConfirmDialog } from './confirm-dialog'
import { useCore } from './core-store'
import { t } from './i18n'
import { beginEditPaste, editMessage, endMessageEdit, messageEditOf } from './message-edits'
import { holdPaste, lostPastes, releaseHeldPastes } from './composer-files'
import { placeTargets } from './chat-mentions'

const id = '8c17166a-1d32-4008-91d4-cbb3f4d09b90'
const stageId = '8c17166a-1d32-4008-91d4-cbb3f4d09b91'

afterEach(() => {
  endMessageEdit(id)
  useConfirmDialog.getState().asking?.answer(false)
  useCore.setState({ rpc: null, error: null })
})

// What the confirmation says when an edit forks instead, for what rewindCheck answered.
async function askedFor(check: Record<string, unknown>): Promise<string | undefined> {
  const client = createRpcClient((raw) => {
    const request = JSON.parse(raw)
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: { inPlace: false, reason: 'why', files: false, preview: null, ...check } }))
  })
  const rpc: RpcConnection = { ...client, features: [], close() {}, closed: Promise.resolve() }
  useCore.setState({ rpc })
  const editing = editMessage(id, { kind: 'user', stageId, id: 'u:said', text: 'said', images: [], at: 1, revision: 1 })
  await new Promise<void>((resolve) => {
    const stop = useConfirmDialog.subscribe(({ asking }) => { if (asking) { stop(); resolve() } })
  })
  const message = useConfirmDialog.getState().asking?.message
  useConfirmDialog.getState().asking?.answer(false)
  await editing
  return message
}

it('keeps a copied paste while a historical message still references it', async () => {
  const client = createRpcClient((raw) => {
    const request = JSON.parse(raw)
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: { inPlace: true, files: false, preview: null, reason: null } }))
  })
  useCore.setState({ rpc: { ...client, features: [], close() {}, closed: Promise.resolve() } })
  await editMessage(id, { kind: 'user', stageId, id: 'u:said', text: 'said', images: [], at: 1, revision: 1 })
  const edit = messageEditOf(id)
  if (!edit) throw new Error('Expected an active edit')
  const original = placeTargets({ text: '', mentions: [] }, 0, 0, [holdPaste('large'.repeat(1000))]).value
  edit.draft.current = { ...original, images: [] }
  const accept = beginEditPaste(id)
  const cancelled = beginEditPaste(id)
  expect(messageEditOf(id)?.pasting).toBe(2)
  expect(accept?.((draft) => ({ ...draft, text: draft.text + ' new' }))).toBe(true)
  expect(edit.draft.current.text).toBe(original.text + ' new')
  expect(messageEditOf(id)?.pasting).toBe(1)
  releaseHeldPastes(original)
  expect(lostPastes(edit.draft.current)).toBe(false)
  endMessageEdit(id)
  expect(cancelled?.(() => { throw new Error('stale paste') })).toBe(false)
  releaseHeldPastes(original)
  expect(lostPastes(original)).toBe(true)
})

it('says the fork starts at once on the chat as a handoff, where core says so', async () => {
  expect(await askedFor({ forkHandoff: true })).toBe(t('MessageEdit.forkHandoff', { reason: 'why' }))
})

it('asks as before where the fork goes on from the session, or core does not say', async () => {
  expect(await askedFor({ forkHandoff: false })).toBe(t('MessageEdit.forkInstead', { reason: 'why' }))
  expect(await askedFor({})).toBe(t('MessageEdit.forkInstead', { reason: 'why' }))
})
