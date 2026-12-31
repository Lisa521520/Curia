import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type RefObject } from 'react'
import type { EditorView } from '@codemirror/view'
import type { AgentKind } from '@antumi/protocol'
import { useCore } from './core-store'
import { isComposingKey } from './composer-keys'

// Keep the user's earlier DSH plugin choice. Without an explicit choice, don't transmit drafts.
const KEY = 'dsh-composer-predictions.enabled'
let fallback = false
const listeners = new Set<() => void>()
function enabled(): boolean {
  try { return window.localStorage.getItem(KEY) === 'true' } catch { return fallback }
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const changed = (event: StorageEvent) => { if (event.key === KEY || event.key === null) listener() }
  window.addEventListener?.('storage', changed)
  return () => { listeners.delete(listener); window.removeEventListener?.('storage', changed) }
}
export const usePredictionsEnabled = () => useSyncExternalStore(subscribe, enabled, () => false)
export function setPredictionsEnabled(value: boolean): void {
  fallback = value
  try { window.localStorage.setItem(KEY, String(value)) } catch {}
  listeners.forEach(listener => listener())
}

type Route = { id: string } | { agent: AgentKind; modelProvider?: string | null; account?: string | null; model?: string | null }
type Candidates = { key: string; values: string[]; index: number }
const empty: Candidates = { key: '', values: [], index: 0 }
const PAUSE = 950
const RETRY_LIMIT = 8
const RETRY_WINDOW = 30_000

export function joinPrediction(draft: string, candidate: string): string {
  return /[a-zA-Z0-9]$/.test(draft) && /^[a-zA-Z0-9]/.test(candidate) ? ' ' + candidate : candidate
}

// Only show suggestions for exactly the text and collapsed end selection that was requested.
export function predictionCaret(view: EditorView | null, draft: string): boolean {
  if (!view || !view.hasFocus || view.state.readOnly || view.state.doc.toString() !== draft) return false
  const { from, to } = view.state.selection.main
  return from === to && to === draft.length
}

export type PredictionKeyAction = 'dismiss' | 'cycle' | 'accept'

// Escape, Alt+Arrow and Tab belong to the prediction only outside IME composition, where those
// same keys pick, move through, or commit the input method's candidates instead.
export function predictionKeyAction(event: {
  key: string; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; repeat?: boolean
  isComposing?: boolean; keyCode?: number; defaultPrevented?: boolean
}): PredictionKeyAction | null {
  if (event.defaultPrevented || isComposingKey(event)) return null
  if (event.key === 'Escape') return 'dismiss'
  if (event.altKey && !event.ctrlKey && !event.metaKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) return 'cycle'
  if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && !event.repeat) return 'accept'
  return null
}

// A stale draft never retries. Only an explicit, transient core busy response schedules another
// attempt; empty results from older cores and actual model abstentions remain terminal.
export function schedulePredictionRequest(
  request: () => Promise<{ suggestions: string[]; retryAfterMs?: number }>,
  valid: () => boolean,
  receive: (suggestions: string[]) => void
): () => void {
  let cancelled = false
  let retries = 0
  let timer: ReturnType<typeof setTimeout>
  const deadline = Date.now() + RETRY_WINDOW
  const run = () => {
    if (cancelled || !valid()) return
    void request().then((result) => {
      if (cancelled || !valid()) return
      const wait = Math.max(PAUSE, result.retryAfterMs ?? 0)
      if (!result.suggestions.length && result.retryAfterMs && retries < RETRY_LIMIT && Date.now() + wait <= deadline) {
        retries += 1
        timer = setTimeout(run, wait)
      } else receive(result.suggestions)
    }, () => {})
  }
  timer = setTimeout(run, PAUSE)
  return () => { cancelled = true; clearTimeout(timer) }
}

export function useComposerPrediction({ route, routeRevision, draft, input, allowed }: {
  route: Route | null; routeRevision?: readonly (string | number | boolean | null | undefined)[]; draft: string; input: RefObject<EditorView | null>; allowed: boolean
}) {
  const rpc = useCore(s => s.rpc)
  // The provider ID can stay unchanged while its route/default model is edited in settings.
  const providerRevision = useCore(s => {
    const providerId = route && ('id' in route ? s.conversations[route.id]?.modelProvider : route.modelProvider)
    return s.modelProviders.find(p => p.id === providerId)?.revision ?? null
  })
  const on = usePredictionsEnabled()
  const mode = draft.trim() ? 'continue' : 'next'
  // The conversation RPC accepts only the ID; the live route/configuration is a separate UI key.
  const scope = route ? JSON.stringify([route, routeRevision, providerRevision]) : ''
  const key = scope ? JSON.stringify([scope, mode, draft]) : ''
  const [focusedEnd, setFocusedEnd] = useState(false)
  const [candidates, setCandidates] = useState<Candidates>(empty)
  const dismissed = useRef('')
  const latestKey = useRef(key)
  useLayoutEffect(() => { latestKey.current = key }, [key])
  useEffect(() => { setCandidates(empty); dismissed.current = '' }, [scope, rpc])
  const can = Boolean(on && rpc?.features.includes('composer-predictions') && allowed && route && (mode !== 'next' || 'id' in route)
    && draft.length <= 4000 && !(mode === 'continue' && (/^[\/]/.test(draft.trimStart()) || /[。！？!?]\s*["'”’）)\]】]*$/u.test(draft.trimEnd()))))
  // Editor selection can change without changing the draft, e.g. a mouse click or arrow key.
  useEffect(() => {
    const view = input.current
    if (!view) return
    const check = () => setFocusedEnd(predictionCaret(view, draft))
    const away = () => setFocusedEnd(false)
    check()
    view.dom.addEventListener('focusin', check)
    view.dom.addEventListener('focusout', away)
    view.dom.addEventListener('keyup', check)
    view.dom.addEventListener('pointerup', check)
    return () => {
      view.dom.removeEventListener('focusin', check)
      view.dom.removeEventListener('focusout', away)
      view.dom.removeEventListener('keyup', check)
      view.dom.removeEventListener('pointerup', check)
    }
  }, [input, draft])
  useEffect(() => {
    if (!can || !focusedEnd || !route || !rpc || dismissed.current === key) return
    return schedulePredictionRequest(
      () => rpc.call('conversations.composerPredict', { ...route, mode, draft }),
      () => latestKey.current === key && predictionCaret(input.current, draft) && dismissed.current !== key,
      (values) => setCandidates({ key, values, index: 0 })
    )
    // Route fields are included in key, keeping inline object identities from resetting the timer.
  }, [can, focusedEnd, rpc, key, input])
  const raw = can && focusedEnd && candidates.key === key && dismissed.current !== key ? candidates.values[candidates.index] ?? '' : ''
  const current = raw ? joinPrediction(draft, raw) : ''
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): boolean => {
    const view = input.current
    if (!current || !predictionCaret(view, draft) || event.defaultPrevented) return false
    const action = predictionKeyAction(event.nativeEvent)
    if (action === null) return false
    if (action === 'dismiss') {
      dismissed.current = key
      setCandidates(empty)
    } else if (action === 'cycle') {
      if (candidates.values.length <= 1) return false
      setCandidates(previous => ({ ...previous, index: (previous.index + previous.values.length + (event.key === 'ArrowDown' ? 1 : -1)) % previous.values.length }))
    } else {
      dismissed.current = key
      setCandidates(empty)
      view!.dispatch({ changes: { from: draft.length, insert: current }, selection: { anchor: draft.length + current.length }, scrollIntoView: true, userEvent: 'input.complete' })
    }
    event.preventDefault()
    event.stopPropagation()
    return true
  }
  return { current, onKeyDown }
}
