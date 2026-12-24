import { spawn } from 'node:child_process'
const tests: [string, string, string[], any][] = [
  ['node-ignore', 'C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\node.exe', ['C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\node_modules\\@moonshot-ai\\kimi-code\\dist\\main.mjs', '--version'], { stdio: ['ignore', 'pipe', 'pipe'] }],
  ['node-pipe', 'C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\node.exe', ['C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\node_modules\\@moonshot-ai\\kimi-code\\dist\\main.mjs', '--version'], { stdio: ['pipe', 'pipe', 'pipe'] }],
  ['ps-file-ignore', 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\kimi.ps1', '--version'], { stdio: ['ignore', 'pipe', 'pipe'] }],
  ['cmd-ignore', 'C:\\Windows\\System32\\cmd.exe', ['/d', '/s', '/c', 'kimi --version'], { stdio: ['ignore', 'pipe', 'pipe'] }],
]
for (const [label, file, args, opts] of tests) {
  await new Promise<void>((resolve) => {
    const p = spawn(file, args, { ...opts, windowsHide: true, env: process.env })
    let out = '', err = ''
    p.stdout?.on('data', (d) => out += d)
    p.stderr?.on('data', (d) => err += d)
    const timer = setTimeout(() => { p.kill(); console.log(label, 'TIMEOUT', JSON.stringify({ out: out.slice(0, 100), err: err.slice(0, 100) })); resolve() }, 7000)
    p.on('exit', (code, signal) => { clearTimeout(timer); console.log(label, JSON.stringify({ code, signal, out: out.slice(0, 100), err: err.slice(0, 160) })); resolve() })
  })
}
