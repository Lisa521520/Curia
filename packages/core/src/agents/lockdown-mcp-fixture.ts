// Test-only stdio transport for the real CLI adapter tests. The lite build
// deliberately has no chat-platform MCP server. Never expose ordinary chat tools.
import { writeFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { z } from 'zod'
import { CHANNEL_TOOLS, runChannelTool, type ChannelToolScope } from '../channel-tools'

const root = process.argv[2]
if (!root) throw new Error('missing fixture project')
const flag = process.argv.indexOf('--ready-file')
const ready = flag < 0 ? undefined : process.argv[flag + 1]
const scope: ChannelToolScope = { roots: [root] }
if (process.argv.includes('--mock-tasks')) {
  scope.createTask = async ({ title }) => ({ id: 'task0063-live', title, status: 'pending' })
}

const message = z.object({
  id: z.union([z.string(), z.number()]).optional(), method: z.string(),
  params: z.object({ protocolVersion: z.string().optional(), name: z.string().optional(), arguments: z.unknown().optional() }).optional()
})
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = message.parse(JSON.parse(line))
  if (id === undefined) continue
  const reply = (result: unknown) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n')
  if (method === 'initialize') {
    reply({ protocolVersion: params?.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'curia-test', version: '1' } })
  } else if (method === 'ping') {
    reply({})
  } else if (method === 'tools/list') {
    reply({ tools: CHANNEL_TOOLS.map(({ name, description, inputSchema, readOnly }) => ({
      name, description, inputSchema, annotations: { readOnlyHint: readOnly !== false }
    })) })
    if (ready) await writeFile(ready, '{"ready":true}')
  } else if (method === 'tools/call' && params?.name) {
    const result = await runChannelTool(scope, params.name, params.arguments)
    reply({ content: [{ type: 'text', text: result.text }], isError: result.isError })
  } else {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: 'method not found' } }) + '\n')
  }
}
