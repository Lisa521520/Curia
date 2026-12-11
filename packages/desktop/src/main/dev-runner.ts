import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

type Reply = { status: number; body: string }
type Pending = { child: ChildProcess; resolve: (reply: Reply) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }

export function devRunnerPaths(dshHome = process.env.DSH_HOME || join(homedir(), '.dsh')) {
  return {
    dshHome,
    executable: join(dshHome, 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'node', 'bin', 'node.exe'),
    plugin: join(dshHome, 'profiles', 'desktop', 'node_modules', 'dsh-dev-runner', 'lib', 'index.js')
  }
}

export function devRunnerAvailable(script: string, executable: string, plugin: string, platform = process.platform, exists = existsSync): boolean {
  return platform === 'win32' && exists(script) && exists(executable) && exists(plugin)
}

// The private bridge accepts only the original development runner API routes.
export function validDevRunnerRequest(target: unknown, method: unknown, body: unknown): target is string {
  if (typeof target !== 'string' || typeof method !== 'string' || target.length > 8192 ||
      (body !== undefined && (typeof body !== 'string' || body.length > 1024 * 1024))) return false
  let url: URL
  try { url = new URL(target, 'http://localhost') } catch { return false }
  if (url.origin !== 'http://localhost' || !target.startsWith('/dev-runner/api/')) return false
  const suffix = url.pathname.slice('/dev-runner/api'.length)
  return method === 'GET' && ['/status','/projects','/logs','/logs.txt'].includes(suffix)
    || method === 'PUT' && suffix === '/projects'
    || method === 'POST' && ['/projects','/discover','/discover/cancel','/discover/apply','/start-all','/stop-all'].includes(suffix)
    || method === 'DELETE' && /^\/projects\/[^/]+$/.test(suffix)
    || method === 'POST' && /^\/projects\/[^/]+\/(start|stop|restart)$/.test(suffix)
}

export class DevRunner {
  private child: ChildProcess | null = null
  private sequence = 0
  private pending = new Map<number, Pending>()
  private closed = false

  private readonly paths = devRunnerPaths()
  private readonly executable: string

  // Instance fields are initialized before the constructor body, not before
  // parameter default expressions. A fresh install may have no desktop runner.
  constructor(private readonly script: string, executable?: string) {
    this.executable = executable ?? this.paths.executable
  }
  available(): boolean {
    return devRunnerAvailable(this.script, this.executable, this.paths.plugin)
  }

  private getChild(): ChildProcess {
    if (this.closed || !this.available()) throw Error('Development runner is unavailable')
    if (this.child?.connected) return this.child
    const child = spawn(this.executable, [this.script], {
      windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'], env: { ...process.env, DSH_HOME: this.paths.dshHome }
    })
    const disconnected = () => {
      if (this.child === child) this.child = null
      for (const [id, request] of this.pending) {
        if (request.child !== child) continue
        clearTimeout(request.timer)
        this.pending.delete(id)
        request.reject(Error('Development runner stopped'))
      }
    }
    child.once('error', disconnected)
    child.once('exit', disconnected)
    child.once('disconnect', disconnected)
    child.on('message', (message: unknown) => {
      if (!message || typeof message !== 'object') return
      const response = message as Record<string, unknown>
      if (typeof response.id !== 'number' || typeof response.status !== 'number' || typeof response.body !== 'string') return
      const request = this.pending.get(response.id)
      if (!request || request.child !== child) return
      clearTimeout(request.timer)
      this.pending.delete(response.id)
      request.resolve({ status: response.status, body: response.body })
    })
    this.child = child
    return child
  }

  async request(target: string, method: string, body?: string): Promise<Reply> {
    if (!validDevRunnerRequest(target, method, body)) throw Error('Invalid developer runner request')
    const child = this.getChild()
    const id = ++this.sequence
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(Error('Developer runner timed out'))
      }, 180000)
      this.pending.set(id, { child, resolve, reject, timer })
      child.send({id, target, method, body}, error => {
        if (!error || !this.pending.has(id)) return
        clearTimeout(timer)
        this.pending.delete(id)
        reject(error)
      })
    })
  }

  close(): void {
    this.closed = true
    if (this.child?.connected) this.child.disconnect()
  }
}
