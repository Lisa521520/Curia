// Modified for Curia; see MODIFICATIONS.md.
import { startTunnelHelper, type TunnelHelper } from './backend-tunnel'

// The tunnel helper as a program: `node backend-tunnel.mjs` on the backend's machine, started by the
// app through `wsl.exe` or `ssh` (docs/WSL.md 连接, docs/REMOTE.md). stdout carries the sentinel and frames only, so anything
// said goes to stderr. It runs until the app closes its stdin, or a signal.

function fail(error: unknown): never {
  process.stderr.write(`[antumi-tunnel] ${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
}

// The endpoint may become visible before startTunnelHelper returns. Install the
// signal handlers before startup and remember a stop requested while it is publishing.
let helper: TunnelHelper | undefined
let stopping = false
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    stopping = true
    if (helper) void helper.stop()
    else process.stdin.destroy()
  })
}

helper = await startTunnelHelper({ stdin: process.stdin, stdout: process.stdout }).catch((error: unknown) => {
  if (stopping) process.exit(0)
  return fail(error)
})
if (stopping) await helper.stop()
const reason = await helper.stopped
if (reason) process.stderr.write(`[antumi-tunnel] ${reason.message}\n`)
process.exit(0)
