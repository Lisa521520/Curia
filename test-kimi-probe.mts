import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { launchFile } from './packages/protocol/src/node/command-launch.ts'
import { buildActiveAgentChildEnv } from './packages/core/src/agent-proxy.ts'
const execute = promisify(execFile)
const command = 'C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\kimi.cmd'
try {
  const launch = launchFile(command, ['--version'], buildActiveAgentChildEnv('kimi'))
  console.log('launch', JSON.stringify({ file: launch.file, args: launch.args, path: launch.env.PATH?.slice(0, 160) }))
  const result = await execute(launch.file, launch.args, { env: launch.env, timeout: 10_000, maxBuffer: 1024 * 1024, windowsHide: true })
  console.log('ok', JSON.stringify({ stdout: result.stdout, stderr: String(result.stderr).slice(0, 300) }))
} catch (e: any) {
  console.log('fail', JSON.stringify({ message: e?.message?.slice(0, 400), code: e?.code, stdout: e?.stdout, stderr: String(e?.stderr).slice(0, 400) }))
}
