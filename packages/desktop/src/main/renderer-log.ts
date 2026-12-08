import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { antumiPaths } from '@antumi/protocol/node'

// The renderer cannot write files itself; main keeps its critical errors and crashes here, beside
// core.log and daemon.log. One previous file is kept; past the cap the log rolls over to it.
const MAX_BYTES = 2 * 1024 * 1024

export function rendererLogFile(): string {
  return join(antumiPaths().home, 'logs', 'renderer.log')
}

export function appendWithRotation(file: string, line: string, maxBytes = MAX_BYTES): void {
  mkdirSync(dirname(file), { recursive: true })
  try {
    if (statSync(file).size > maxBytes) renameSync(file, `${file}.1`)
  } catch {
    // No file yet: the first line creates it.
  }
  appendFileSync(file, line)
}

export function logRenderer(message: string): void {
  try {
    appendWithRotation(rendererLogFile(), `[${new Date().toISOString()}] ${message}\n`)
  } catch {
    // Logging must never be the thing that breaks the app.
  }
}