// Modified for Curia; see MODIFICATIONS.md.
import { link, mkdir, mkdtemp, readdir, readFile, readlink, realpath, rename, stat, symlink, unlink } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import * as sqlite from 'node:sqlite'
import { z } from 'zod'
import { linkShared, unsharedConfig, type SharedEntry } from '../../agent-account-home'
import { parseJson } from '../../usage-source'
import type { AccountSupport } from '../agent-adapter'

// The user's own folder, as Codex finds it without Curia.
export function codexDefaultHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.CODEX_HOME || path.join(os.homedir(), '.codex')
}

// On Windows a file link can open the same SQLite file through two different WALs.
// Share the rollouts for thread/resume, but let each home index them locally.
const DATABASE = /\.(?:sqlite3?|db)$/i
const OWN = /^(auth\.json|.*\.lock|.*-(wal|shm|journal))$/i
// History, made in the user's folder first so a thread opened on any account is found on every other.
const HISTORY: readonly SharedEntry[] = [{ name: 'sessions', create: 'dir' }, { name: 'archived_sessions', create: 'dir' }, { name: 'history.jsonl', create: 'file' }]

// Goals, queued messages and other account state may not be in rollouts. Snapshot the
// canonical database with its own WAL. Only the thread projection is rebuilt on demand.
async function localSnapshot(target: string, folder: string, name: string): Promise<string | null> {
  if (/^thread_history_\d+\.sqlite$/i.test(name)) return null
  const source = await realpath(target).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (!source || !(await stat(source)).size) return null
  const copy = path.join(folder, 'snapshot-' + name)
  const db = new sqlite.DatabaseSync(source, { readOnly: true })
  try {
    if (typeof sqlite.backup === 'function') await sqlite.backup(db, copy)
    else db.prepare('VACUUM INTO ?').run(copy)
  } finally { db.close() }
  const check = new sqlite.DatabaseSync(copy, { readOnly: true })
  try {
    if (check.prepare('PRAGMA quick_check(1)').get()?.quick_check !== 'ok') throw new Error('Codex 数据库副本校验失败')
  } finally { check.close() }
  return copy
}

// Retire only links made to the matching entry in the default home. Keep the link and
// its account-side journals together for recovery. Never open the database through it.
async function retireDatabaseLinks(home: string, own: string): Promise<void> {
  const entries = await readdir(home, { withFileTypes: true })
  let backup: string | undefined
  for (const entry of entries) {
    if (!entry.isSymbolicLink() || !DATABASE.test(entry.name)) continue
    const file = path.join(home, entry.name)
    const target = await readlink(file)
    if (!path.isAbsolute(target) || path.relative(path.join(own, entry.name), target) !== '') continue
    backup ??= await mkdtemp(path.join(home, '.curia-sqlite-'))
    const snapshot = await localSnapshot(target, backup, entry.name)
    const moved: string[] = []
    try {
      for (const suffix of ['-shm', '-wal', '-journal']) {
        const name = entry.name + suffix
        const journal = entries.find(item => item.name === name)
        if (!journal) continue
        if (!journal.isFile()) throw new Error('Codex 数据库日志路径异常')
        await rename(path.join(home, name), path.join(backup, name))
        moved.push(name)
      }
      const archived = path.join(backup, entry.name)
      if (snapshot) {
        // Keep a recovery link, then atomically replace the account's link. The live
        // path must never be missing, even if the app stops during the switch.
        await symlink(target, archived, 'file')
        if (await readlink(file) !== target) throw new Error('Codex 数据库链接已改变')
        await rename(snapshot, file)
      } else {
        await rename(file, archived)
      }
    } catch (error) {
      // Never attach a retired journal to a replacement database.
      if (await readlink(file).catch(() => null) !== target) throw error
      for (const name of moved.reverse()) {
        const saved = path.join(backup, name)
        await link(saved, path.join(home, name)).then(() => unlink(saved)).catch(() => {})
      }
      throw error
    }
  }
}

async function prepareHome(home: string): Promise<void> {
  const own = codexDefaultHome()
  await mkdir(home, { recursive: true, mode: 0o700 })
  await retireDatabaseLinks(home, own)
  const names = await readdir(own).catch(() => [])
  const rest = names.filter((name) => !OWN.test(name) && !DATABASE.test(name) && !HISTORY.some((entry) => entry.name === name)).map((name) => ({ name }))
  await linkShared(home, own, [...HISTORY, ...rest])
}

// A model probe and a chat can start concurrently on the same account.
const preparing = new Map<string, Promise<void>>()
function prepare(home: string): Promise<void> {
  const pending = preparing.get(home)
  if (pending) return pending
  const ready = prepareHome(home).finally(() => preparing.delete(home))
  preparing.set(home, ready)
  return ready
}

const Auth = z.object({ tokens: z.object({ id_token: z.string().nullish() }).nullish() })
const Claims = z.object({ email: z.string().nullish() })

// The email its sign-in's id token names. Read only, never verified: it is a label.
export function codexEmail(auth: unknown): string | null {
  const token = Auth.safeParse(auth).data?.tokens?.id_token
  const payload = token?.split('.')[1]
  if (!payload) return null
  const claims = Claims.safeParse(parseJson(Buffer.from(payload, 'base64url').toString('utf8')))
  return claims.data?.email ?? null
}

async function identity(home: string | undefined): Promise<{ email: string | null }> {
  return { email: codexEmail(parseJson(await readFile(path.join(home ?? codexDefaultHome(), 'auth.json'), 'utf8').catch(() => null))) }
}

export const codexAccounts: AccountSupport = {
  env: (home) => ({ CODEX_HOME: home }),
  prepare,
  unsharedConfig: (home) => unsharedConfig(home, codexDefaultHome(), ['config.toml', 'AGENTS.md', 'AGENTS.override.md']),
  identity,
  login: ['login'],
  logout: ['logout']
}
