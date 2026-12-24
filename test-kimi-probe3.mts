import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const execute = promisify(execFile)
const tests: [string, string, string[]][] = [
  ['kimi.cmd-via-cmd', 'C:\\Windows\\System32\\cmd.exe', ['/d', '/s', '/c', 'C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\kimi.cmd --version']],
  ['powershell-file', 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\kimi.ps1', '--version']],
  ['node-direct', 'C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\node.exe', ['C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\node_modules\\@moonshot-ai\\kimi-code\\dist\\main.mjs', '--version']],
]
for (const [label, file, args] of tests) {
  try {
    const r = await execute(file, args, { timeout: 10_000, windowsHide: true, env: process.env })
    console.log(label, 'ok', JSON.stringify({ stdout: r.stdout.slice(0, 100), stderr: String(r.stderr).slice(0, 100) }))
  } catch (e: any) {
    console.log(label, 'fail', JSON.stringify({ code: e?.code, signal: e?.signal, killed: e?.killed, msg: String(e?.message).slice(0, 120), stdout: String(e?.stdout ?? '').slice(0, 100), stderr: String(e?.stderr ?? '').slice(0, 200) }))
  }
}
