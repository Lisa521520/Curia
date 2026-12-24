import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const execute = promisify(execFile)
const file = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\kimi.ps1', '--version']
for (const [label, opts] of [['bare', {}], ['hide', { windowsHide: true }], ['timeout', { timeout: 10000 }], ['full', { env: process.env, timeout: 10000, maxBuffer: 1024 * 1024, windowsHide: true }]] as const) {
  const t = Date.now()
  try {
    const r = await execute(file, args, opts as any)
    console.log(label, 'ok', Date.now() - t, JSON.stringify(r.stdout))
  } catch (e: any) {
    console.log(label, 'fail', Date.now() - t, JSON.stringify({ code: e?.code, signal: e?.signal, killed: e?.killed, msg: String(e?.message).slice(0, 80), out: e?.stdout }))
  }
}
