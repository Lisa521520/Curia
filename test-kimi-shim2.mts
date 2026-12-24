import { readFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { launchFile, parseWindowsShim } from './packages/protocol/src/node/command-launch.ts'
const shim = 'C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\kimi.cmd'
const content = readFileSync(shim, 'utf8')
console.log('parsed', JSON.stringify(parseWindowsShim(content)))
try {
  const l = launchFile(shim, ['--version'], process.env)
  console.log('launch', JSON.stringify({ file: l.file, args: l.args }))
  const r = await promisify(execFile)(l.file, l.args, { env: l.env, timeout: 10000, windowsHide: true })
  console.log('out', JSON.stringify(r.stdout))
} catch (e: any) { console.log('err', String(e?.message).slice(0, 200)) }
