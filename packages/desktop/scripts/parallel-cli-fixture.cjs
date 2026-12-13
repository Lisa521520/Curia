// Offline CLI for smoke-parallel.mjs. No provider, account, tools or network.
const { randomUUID } = require('node:crypto')
const { appendFileSync, existsSync, writeFileSync } = require('node:fs')
const path = require('node:path')
const { createInterface } = require('node:readline')

if (process.argv.includes('--version')) {
  console.log('2.1.310 (Curia local fixture)')
  process.exit(0)
}
if (process.argv.includes('auth')) {
  console.log('{"loggedIn":true,"authMethod":"local"}')
  process.exit(0)
}
if (!process.argv.includes('stream-json')) process.exit(0)

const send = frame => process.stdout.write(JSON.stringify(frame) + '\n')
const models = [
  { value: 'default', resolvedModel: 'sample-a', displayName: '本地模拟 A', supportedEffortLevels: ['low', 'high'] },
  { value: 'sample-b', displayName: '本地模拟 B', supportedEffortLevels: [] }
]
const interrupted = path.join(__dirname, 'failed-once')
createInterface({ input: process.stdin }).on('line', line => {
  if (!line.trim()) return
  const frame = JSON.parse(line)
  if (frame.type === 'control_request') {
    send({ type: 'control_response', response: { subtype: 'success', request_id: frame.request_id, response: { models } } })
    return
  }
  if (frame.type !== 'user') return
  const prompt = String(frame.message.content)
  const critic = prompt.includes('只审查风险')
  const second = process.argv.includes('sample-b')
  appendFileSync(path.join(__dirname, 'activity.log'), JSON.stringify({ prompt, second }) + '\n')
  const fail = critic && !existsSync(interrupted)
  if (fail) writeFileSync(interrupted, '1')
  const result = critic ? '先做小范围试用。\n验证重复提交和重启恢复。\n再评估是否推广。'
    : prompt.includes('给出方案') ? '先做小范围试用。\n记录启动耗时和内存。\n再评估是否推广。'
      : '汇总结论：建议先完成可恢复性验证，再开展小范围试用。'
  setTimeout(() => {
    if (!fail) send({ type: 'assistant', uuid: randomUUID(), message: { id: randomUUID(), content: [{ type: 'text', text: result }] }, parent_tool_use_id: null })
    send({ type: 'result', subtype: 'success', is_error: fail, result: fail ? '离线模拟响应中断' : result, terminal_reason: 'completed', duration_ms: 400 })
  }, 400)
})
