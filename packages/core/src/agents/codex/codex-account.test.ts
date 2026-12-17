// Modified for Curia; see MODIFICATIONS.md.
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { codexAccounts, codexEmail } from './codex-account'

const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`

describe('codexEmail', () => {
  it('reads the email its id token names, and nothing from an API-key sign-in', () => {
    expect(codexEmail({ tokens: { id_token: jwt({ email: 'me@work.com' }) } })).toBe('me@work.com')
    expect(codexEmail({ tokens: null, OPENAI_API_KEY: 'k' })).toBeNull()
    expect(codexEmail({ tokens: { id_token: 'garbage' } })).toBeNull()
  })
})

describe('codexAccounts.prepare', () => {
  let root: string
  let own: string
  let home: string
  const saved = process.env.CODEX_HOME

  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'antumi-codex-account-'))
    own = path.join(root, 'own')
    home = path.join(root, 'accounts', 'work')
    mkdirSync(path.join(own, 'skills'), { recursive: true })
    for (const name of ['auth.json', 'config.toml', 'state_5.sqlite', 'state_5.sqlite-wal', 'state_5.sqlite-shm']) writeFileSync(path.join(own, name), '')
    process.env.CODEX_HOME = own
  })

  afterEach(() => {
    if (saved === undefined) delete process.env.CODEX_HOME
    else process.env.CODEX_HOME = saved
    rmSync(root, { recursive: true, force: true })
  })

  it('shares configuration and rollouts but keeps credentials and SQLite files local', async () => {
    let fileLinks = true
    if (process.platform === 'win32') {
      try { symlinkSync(path.join(own, 'config.toml'), path.join(root, 'file-link-probe'), 'file') }
      catch (error) {
        if (!(error instanceof Error) || !('code' in error) || error.code !== 'EPERM') throw error
        fileLinks = false
      }
    }
    const databases = ['state_5.sqlite', 'thread_history_1.sqlite', '.codex-global-state.sqlite', 'archive.DB', 'test.sqlite3']
    for (const name of databases) writeFileSync(path.join(own, name), 'db')
    await codexAccounts.prepare(home)
    const directories = ['skills', 'sessions', 'archived_sessions']
    const files = ['config.toml', 'history.jsonl']
    for (const name of [...directories, ...(fileLinks ? files : [])]) {
      const shared = path.join(home, name)
      expect(lstatSync(shared).isSymbolicLink(), name).toBe(true)
      expect(realpathSync(shared), name).toBe(realpathSync(path.join(own, name)))
    }
    if (!fileLinks) for (const name of files) expect(existsSync(path.join(home, name)), name).toBe(false)
    expect(await codexAccounts.unsharedConfig?.(home)).toEqual(fileLinks ? [] : ['config.toml'])
    expect(existsSync(path.join(own, 'sessions'))).toBe(true)
    for (const name of ['auth.json', ...databases, 'state_5.sqlite-wal', 'state_5.sqlite-shm']) expect(existsSync(path.join(home, name)), name).toBe(false)
    writeFileSync(path.join(home, 'auth.json'), '{}')
    await codexAccounts.prepare(home)
    expect(lstatSync(path.join(home, 'auth.json')).isSymbolicLink()).toBe(false)
    expect(codexAccounts.env(home)).toEqual({ CODEX_HOME: home })
  })

  it('detects when a managed home does not inherit the native override', async () => {
    mkdirSync(home, { recursive: true })
    writeFileSync(path.join(own, 'AGENTS.override.md'), 'user override')
    writeFileSync(path.join(home, 'AGENTS.override.md'), 'account override')
    await codexAccounts.prepare(home)
    expect(readFileSync(path.join(home, 'AGENTS.override.md'), 'utf8')).toBe('account override')
    expect(await codexAccounts.unsharedConfig?.(home)).toContain('AGENTS.override.md')
  })

  it('keeps shared non-rollout state from the canonical WAL in an independent database', async (ctx) => {
    mkdirSync(home, { recursive: true })
    const source = path.join(own, 'goals_1.sqlite')
    const file = path.join(home, 'goals_1.sqlite')
    const writer = new DatabaseSync(source)
    try {
      writer.exec("PRAGMA journal_mode=WAL; CREATE TABLE goals(id INTEGER PRIMARY KEY); INSERT INTO goals VALUES(42)")
      try { symlinkSync(source, file, 'file') } catch (error) {
        if (process.platform === 'win32' && error instanceof Error && 'code' in error && error.code === 'EPERM') return ctx.skip()
        throw error
      }
      writeFileSync(file + '-wal', 'stale')
      await codexAccounts.prepare(home)
      expect(lstatSync(file).isSymbolicLink()).toBe(false)
      const local = new DatabaseSync(file)
      try {
        expect(local.prepare('SELECT id FROM goals').get()?.id).toBe(42)
        local.exec('INSERT INTO goals VALUES(99)')
      } finally { local.close() }
      expect(writer.prepare('SELECT * FROM goals').all()).toHaveLength(1)
      const archive = readdirSync(home).find(name => name.startsWith('.curia-sqlite-'))!
      expect(readFileSync(path.join(home, archive, 'goals_1.sqlite-wal'), 'utf8')).toBe('stale')
      expect(realpathSync(path.join(home, archive, 'goals_1.sqlite'))).toBe(realpathSync(source))
      expect(existsSync(path.join(home, archive, 'snapshot-goals_1.sqlite'))).toBe(false)
    } finally { writer.close() }
  })

  it('backs out a partial journal move and allows a clean retry', async (ctx) => {
    mkdirSync(home, { recursive: true })
    const name = 'state_5.sqlite'
    const db = path.join(home, name)
    try { symlinkSync(path.join(own, name), db, 'file') } catch (error) {
      if (process.platform === 'win32' && error instanceof Error && 'code' in error && error.code === 'EPERM') return ctx.skip()
      throw error
    }
    writeFileSync(db + '-shm', 'account')
    mkdirSync(db + '-wal')
    await expect(codexAccounts.prepare(home)).rejects.toThrow('日志路径异常')
    expect(lstatSync(db).isSymbolicLink()).toBe(true)
    expect(readFileSync(db + '-shm', 'utf8')).toBe('account')
    rmSync(db + '-wal', { recursive: true })
    await codexAccounts.prepare(home)
    expect(existsSync(db)).toBe(false)
    expect(existsSync(db + '-shm')).toBe(false)
    expect(existsSync(path.join(own, name))).toBe(true)
  })

  it('archives only matching legacy links with their own journals, even on concurrent startup', async (ctx) => {
    mkdirSync(home, { recursive: true })
    const name = 'thread_history_1.sqlite'
    const source = path.join(own, name)
    const db = path.join(home, name)
    writeFileSync(source, 'main')
    try { symlinkSync(source, db, 'file') } catch (error) {
      if (process.platform === 'win32' && error instanceof Error && 'code' in error && error.code === 'EPERM') return ctx.skip()
      throw error
    }
    const journals = ['-shm', '-wal', '-journal']
    for (const suffix of journals) {
      writeFileSync(source + suffix, 'default' + suffix)
      writeFileSync(db + suffix, 'account' + suffix)
    }
    writeFileSync(path.join(home, 'state_5.sqlite'), 'local')
    writeFileSync(path.join(home, 'state_5.sqlite-wal'), 'local journal')
    writeFileSync(path.join(home, 'auth.json'), 'signed in')
    symlinkSync(source, path.join(home, 'custom.sqlite'), 'file')
    const relative = path.join(home, 'relative.sqlite')
    writeFileSync(path.join(own, 'relative.sqlite'), 'custom relative')
    symlinkSync(path.relative(home, path.join(own, 'relative.sqlite')), relative, 'file')
    await Promise.all([codexAccounts.prepare(home), codexAccounts.prepare(home)])
    const backups = readdirSync(home).filter(entry => entry.startsWith('.curia-sqlite-'))
    expect(backups).toHaveLength(1)
    const saved = path.join(home, backups[0]!, name)
    expect(lstatSync(saved).isSymbolicLink()).toBe(true)
    expect(realpathSync(saved)).toBe(realpathSync(source))
    for (const suffix of journals) {
      expect(existsSync(db + suffix)).toBe(false)
      expect(readFileSync(saved + suffix, 'utf8')).toBe('account' + suffix)
      expect(readFileSync(source + suffix, 'utf8')).toBe('default' + suffix)
    }
    expect(existsSync(db)).toBe(false)
    writeFileSync(db, 'rebuilt')
    writeFileSync(db + '-wal', 'rebuilt wal')
    await codexAccounts.prepare(home)
    expect(readFileSync(db, 'utf8')).toBe('rebuilt')
    expect(readFileSync(db + '-wal', 'utf8')).toBe('rebuilt wal')
    expect(readFileSync(source, 'utf8')).toBe('main')
    expect(readFileSync(relative, 'utf8')).toBe('custom relative')
    expect(readFileSync(path.join(home, 'state_5.sqlite'), 'utf8')).toBe('local')
    expect(readFileSync(path.join(home, 'state_5.sqlite-wal'), 'utf8')).toBe('local journal')
    expect(readFileSync(path.join(home, 'auth.json'), 'utf8')).toBe('signed in')
    expect(lstatSync(path.join(home, 'custom.sqlite')).isSymbolicLink()).toBe(true)
    expect(readdirSync(home).filter(entry => entry.startsWith('.curia-sqlite-'))).toEqual(backups)
  })
})
