// Stands between an agent and one of the user's MCP servers for an agent that may only read (a group
// chat member): the tool list keeps only the tools the server marks read-only, and a call to any other
// is answered here without reaching the server. A tool with no annotations counts as one that acts.

type Message = Record<string, unknown>

// JSON-RPC ids are strings or numbers; 1 and '1' are different requests.
const key = (id: unknown) => `${typeof id}:${String(id)}`

const isObject = (value: unknown): value is Message => typeof value === 'object' && value !== null && !Array.isArray(value)

function readOnly(tool: unknown): boolean {
  return isObject(tool) && isObject(tool.annotations) && tool.annotations.readOnlyHint === true
}

// A request for another page of a list names the cursor an earlier answer gave.
function laterPage(message: Message): boolean {
  return isObject(message.params) && typeof message.params.cursor === 'string' && message.params.cursor !== ''
}

export class ReadOnlyToolFilter {
  // tools/list requests in flight, by id, and whether each asks for a page after the first.
  private readonly listing = new Map<string, boolean>()
  private readonly allowed = new Set<string>()

  // A message from the agent: passed on to the server, or answered straight back.
  fromAgent(message: Message): { forward: Message } | { reply: Message } | { drop: true } {
    if (message.method === 'tools/list' && message.id !== undefined) this.listing.set(key(message.id), laterPage(message))
    // A notification has no reply to carry an error; drop a blocked call instead of forwarding it.
    if (message.method === 'tools/call') {
      const name = isObject(message.params) ? message.params.name : undefined
      if (typeof name !== 'string' || !this.allowed.has(name)) {
        if (message.id === undefined) return { drop: true }
        return { reply: { jsonrpc: '2.0', id: message.id, error: { code: -32602, message: `这里只能用只读工具，${String(name)} 不在其中` } } }
      }
    }
    return { forward: message }
  }

  // A message from the server: a tool list answering the agent loses the tools that act.
  fromServer(message: Message): Message {
    if (message.method !== undefined || message.id === undefined) return message
    const page = this.listing.get(key(message.id))
    if (page === undefined) return message
    this.listing.delete(key(message.id))
    const result = message.result
    if (!isObject(result) || !Array.isArray(result.tools)) return message
    const tools = result.tools.filter(readOnly)
    // The first page of a new list is the whole truth; a later page only adds to it, so a paginated
    // answer does not take away what its earlier pages allowed. A tool a later page marks as acting
    // is not allowed even if an earlier page marked it read-only.
    if (!page) this.allowed.clear()
    for (const tool of result.tools) {
      const name = isObject(tool) ? tool.name : undefined
      if (typeof name !== 'string') continue
      if (readOnly(tool)) this.allowed.add(name)
      else if (page) this.allowed.delete(name)
    }
    return { ...message, result: { ...result, tools } }
  }
}
