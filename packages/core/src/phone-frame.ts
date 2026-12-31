// Modified for Curia; see MODIFICATIONS.md.

// A frame a paired phone sent over the encrypted link, before the gateway forwards its text to core
// and tracks its request id. Parsing is total: anything that is not a JSON-RPC object, or whose
// protocol fields have the wrong type, yields null instead of throwing inside a socket handler.
export type PhoneFrame = {
  frame: Record<string, unknown>
  // Only string and number ids are tracked; a missing or null id is forwarded untracked.
  id: string | number | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parsePhoneFrame(text: string): PhoneFrame | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(parsed)) return null
  if ('jsonrpc' in parsed && parsed.jsonrpc !== '2.0') return null
  if ('method' in parsed && typeof parsed.method !== 'string') return null
  const id = parsed.id
  if (id !== undefined && id !== null && typeof id !== 'string' && typeof id !== 'number') return null
  return { frame: parsed, id: typeof id === 'string' || typeof id === 'number' ? id : null }
}
