import { spawn } from 'node:child_process'
const file = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\kimi.ps1', '--version']
await new Promise<void>((resolve) => {
  const p = spawn(file, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: process.env })
  let out = '', err = ''
  p.stdout.on('data', (d) => { out += d; console.log('out-chunk', JSON.stringify(String(d).slice(0, 40))) })
  p.stderr.on('data', (d) => { err += d })
  const timer = setTimeout(() => { console.log('still open after 6s; exitCode=', p.exitCode, 'out=', JSON.stringify(out)); p.kill(); resolve() }, 6000)
  p.on('exit', (code, signal) => console.log('exit', JSON.stringify({ code, signal, out: out.slice(0, 40) })))
  p.on('close', (code, signal) => { clearTimeout(timer); console.log('close', JSON.stringify({ code, signal, out: out.slice(0, 40) })); resolve() })
})
