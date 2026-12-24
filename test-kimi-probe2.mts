import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { launchFile } from './packages/protocol/src/node/command-launch.ts'
import { buildActiveAgentChildEnv } from './packages/core/src/agent-proxy.ts'
const execute = promisify(execFile)
const command = 'C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\kimi.cmd'
const env = buildActiveAgentChildEnv('kimi')
console.log('keys', Object.keys(env).length, 'path?', !!env.PATH, 'Path?', !!env.Path, 'systemroot?', env.SystemRoot ?? env.SYSTEMROOT, 'pathv', (env.PATH ?? env.Path ?? '').slice(0, 200))
for (const [label, e] of [['child-env', env], ['process-env', process.env]] as const) {
  try {
    const launch = launchFile(command, ['--version'], e)
    const r = await execute(launch.file, launch.args, { env: e, timeout: 10_000, windowsHide: true })
    console.log(label, 'ok', JSON.stringify({ stdout: r.stdout, stderr: String(r.stderr).slice(0, 150) }))
  } catch (err: any) {
    console.log(label, 'fail', err?.message?.slice(0, 120), 'stdout=', JSON.stringify(err?.stdout), 'stderr=', JSON.stringify(String(err?.stderr).slice(0, 200)))
  }
}
