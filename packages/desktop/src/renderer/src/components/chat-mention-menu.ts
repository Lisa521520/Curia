// Modified for Curia; see MODIFICATIONS.md.

// What a mention source (projects, files, agents/teams) last answered, and for which request.
// A failed read stays a failure of its own: it is shown with a retry instead of being mistaken
// for an empty list, and is not asked again until the request inputs or the attempt change.
export type MentionAnswer<T> = { key: string; status: 'ready'; value: T } | { key: string; status: 'failed' }
export type MentionPhase = 'idle' | 'loading' | 'ready' | 'failed'

// The connection, profiles map and squad configs are compared by identity: a new object is a new
// source. The query, roots and scope compare by value.
const identities = new WeakMap<object, number>()
let nextIdentity = 0
function identity(value: object): number {
  let id = identities.get(value)
  if (id === undefined) identities.set(value, id = ++nextIdentity)
  return id
}

// Every input that changes what a source would answer belongs in the key. `attempt` advances on an
// explicit retry, so retrying asks the same inputs again.
export function mentionRequestKey(inputs: readonly (string | number | boolean | object | null | undefined)[], attempt = 0): string {
  return JSON.stringify([attempt, ...inputs.map((input) => input !== null && typeof input === 'object' ? ['ref', identity(input)] : input)])
}

export function mentionPhase<T>(answer: MentionAnswer<T> | null, key: string | null): MentionPhase {
  if (key === null) return 'idle'
  if (answer?.key !== key) return 'loading'
  return answer.status
}

export function mentionValue<T>(answer: MentionAnswer<T> | null, key: string | null): T | null {
  return answer?.key === key && answer.status === 'ready' ? answer.value : null
}

// Starts the request a source is missing, ignoring an answer that arrives after the request was
// superseded or cancelled. A settled answer (filled, empty or failed) is not asked for again by
// itself; changing an input, reopening the menus that own it or retrying changes its key.
export function requestMention<T>(
  key: string | null,
  answer: MentionAnswer<T> | null,
  load: () => Promise<T>,
  receive: (answer: MentionAnswer<T>) => void,
  delay = 0
): () => void {
  if (key === null || answer?.key === key) return () => {}
  let current = true
  const ask = () => {
    load().then(
      (value) => { if (current) receive({ key, status: 'ready', value }) },
      () => { if (current) receive({ key, status: 'failed' }) }
    )
  }
  if (delay > 0) {
    const timer = setTimeout(ask, delay)
    return () => { current = false; clearTimeout(timer) }
  }
  ask()
  return () => { current = false }
}

// Enter and Tab only take the key when there is a row they can pick. A disabled row is not a
// choice: Enter reaches the composer to send, and Tab closes the menu and moves focus on, exactly
// as when no rows match.
export function mentionChoice<E extends { disabled?: boolean }>(
  key: 'Enter' | 'Tab',
  shown: readonly E[],
  active: number
): { action: 'pick'; entry: E; tab: boolean } | { action: 'pass' } | { action: 'close-and-pass' } {
  const entry = shown[active]
  if (entry && !entry.disabled) return { action: 'pick', entry, tab: key === 'Tab' }
  return key === 'Tab' ? { action: 'close-and-pass' } : { action: 'pass' }
}
