// Fixture-based tests: the script runs against throwaway git repos and never touches the network.
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import {
  UPSTREAM_ENV,
  UPSTREAM_REVISION,
  UPSTREAM_TAG,
  parseArgs,
  resolveUpstreamDir,
  runCheckModifications
} from './check-modifications.mjs'

const repo = fileURLToPath(new URL('../', import.meta.url))
const script = path.join(repo, 'scripts/check-modifications.mjs')
const fixtures = []
const gitConfig = ['-c', 'user.email=test@example.com', '-c', 'user.name=Modifications Test']
const sort = (names) => [...names].sort((a, b) => a.localeCompare(b, 'en'))

function fixture(prefix) {
  const dir = mkdtempSync(path.join(tmpdir(), prefix))
  fixtures.push(dir)
  return dir
}

function git(dir, args) {
  return execFileSync('git', [...gitConfig, ...args], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function writeTree(dir, files) {
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
}

function initRepo(dir, files) {
  mkdirSync(dir, { recursive: true })
  git(dir, ['init', '-b', 'main'])
  writeTree(dir, files)
  git(dir, ['add', '-A'])
  git(dir, ['commit', '-m', 'fixture'])
  return git(dir, ['rev-parse', 'HEAD'])
}

function modificationsDoc({ modified = [], added = [], removed = [], header = null, intro = '# Modifications\n\n' } = {}) {
  const counts = header ?? [modified.length, added.length, removed.length]
  const section = (key, title, names) => `## ${title} (${names.length})\n\n\`\`\`text\n${names.map((name) => `${key} ${name}`).join('\n')}\n\`\`\`\n`
  return `${intro}Current index: ${counts[0]} modified, ${counts[1]} added, ${counts[2]} removed.\n\n`
    + section('M', 'Modified for Curia — M', modified)
    + '\n'
    + section('A', 'Added for Curia — A', added)
    + '\n'
    + section('D', 'Removed from upstream — D', removed)
}

function messageOf(fn) {
  try {
    fn()
  } catch (error) {
    return error.message
  }
  throw new Error('expected the call to throw')
}

const UPSTREAM_FILES = {
  '.gitignore': 'ignored/\n',
  'keep.txt': 'keep\n',
  'mod.txt': 'upstream\n',
  'gone.txt': 'gone\n'
}
const ADDED = sort(['MODIFICATIONS.md', 'a-added.txt', 'new.txt', 'untracked.txt'])
const MODIFIED = ['mod.txt']
const REMOVED = ['gone.txt']

// The upstream has keep.txt, mod.txt (changed), gone.txt (removed) and .gitignore.
// The Curia tree has those plus MODIFICATIONS.md, a-added.txt, new.txt, an untracked
// non-ignored file, and an ignored file that must not count.
function workspace() {
  const root = fixture('curia-modcheck-')
  const upstream = path.join(root, 'upstream')
  const curia = path.join(root, 'curia')
  const upstreamHead = initRepo(upstream, UPSTREAM_FILES)
  initRepo(curia, {
    '.gitignore': 'ignored/\n',
    'keep.txt': 'keep\n',
    'mod.txt': 'curia\n',
    'a-added.txt': 'added\n',
    'new.txt': 'new\n',
    'MODIFICATIONS.md': modificationsDoc({ modified: MODIFIED, added: ADDED, removed: REMOVED })
  })
  writeTree(curia, { 'untracked.txt': 'untracked\n', 'ignored/cache.txt': 'ignored\n' })
  return { root, upstream, curia, upstreamHead }
}

function cliWorkspace() {
  const root = fixture('curia-modcheck-cli-')
  const curia = path.join(root, 'curia-src')
  mkdirSync(path.join(curia, 'scripts'), { recursive: true })
  copyFileSync(script, path.join(curia, 'scripts', 'check-modifications.mjs'))
  initRepo(curia, { '.gitignore': 'node_modules/\n', 'README.md': 'fixture\n', 'MODIFICATIONS.md': modificationsDoc() })
  return { root, curia }
}

// GIT_ALLOW_PROTOCOL=file makes an accidental `git clone https://…` fail at once: tests must
// never depend on the network. Local git operations are unaffected.
function runCli(cwd, args, env = {}) {
  const result = spawnSync(process.execPath, [path.join(cwd, 'scripts', 'check-modifications.mjs'), ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ALLOW_PROTOCOL: 'file', [UPSTREAM_ENV]: '', ...env }
  })
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }
}

afterAll(() => {
  for (const dir of fixtures) rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
})

describe('check-modifications arguments and upstream discovery', () => {
  it('starts without a shebang so a CRLF checkout still imports under Vitest', () => {
    expect(readFileSync(script, 'utf8')).not.toMatch(/^#!/)
  })

  it('parses --write, --upstream and --help exactly as before', () => {
    expect(parseArgs([])).toEqual({ help: false, write: false, upstream: null })
    expect(parseArgs(['--write', '--upstream', 'snapshot'])).toEqual({ help: false, write: true, upstream: path.resolve('snapshot') })
    expect(parseArgs(['--help'])).toEqual({ help: true, write: false, upstream: null })
    expect(() => parseArgs(['--upstream'])).toThrow(/--upstream needs a path/)
    expect(() => parseArgs(['--bogus'])).toThrow(/Unknown or incomplete argument: --bogus/)
  })

  it('prefers --upstream, then CURIA_UPSTREAM_DIR, then ../upstream-v0.22.3', () => {
    const root = fixture('curia-modcheck-pick-')
    const sibling = path.join(root, `upstream-${UPSTREAM_TAG}`)
    const fromEnv = path.join(root, 'env-upstream')
    const explicit = path.join(root, 'explicit-upstream')
    for (const dir of [sibling, fromEnv, explicit]) mkdirSync(dir)
    const repository = path.join(root, 'curia-src')
    expect(resolveUpstreamDir({ repo: repository, upstream: explicit, env: { [UPSTREAM_ENV]: fromEnv } })).toEqual({ dir: explicit, source: '--upstream' })
    expect(resolveUpstreamDir({ repo: repository, env: { [UPSTREAM_ENV]: fromEnv } })).toEqual({ dir: fromEnv, source: UPSTREAM_ENV })
    expect(resolveUpstreamDir({ repo: repository, env: {} })).toEqual({ dir: sibling, source: `../upstream-${UPSTREAM_TAG}` })
  })

  it('reports no local snapshot instead of guessing when none exists', () => {
    const root = fixture('curia-modcheck-none-')
    expect(resolveUpstreamDir({ repo: path.join(root, 'curia-src'), env: {} })).toEqual({ dir: null, source: null })
  })

  it('explains missing explicit and environment checkouts with --upstream guidance', () => {
    const root = fixture('curia-modcheck-missing-')
    const repository = path.join(root, 'curia-src')
    const missing = path.join(root, 'missing')
    const explicit = messageOf(() => resolveUpstreamDir({ repo: repository, upstream: missing, env: {} }))
    expect(explicit).toContain(`--upstream checkout not found: ${missing}`)
    expect(explicit).toContain('--upstream')
    const fromEnv = messageOf(() => resolveUpstreamDir({ repo: repository, env: { [UPSTREAM_ENV]: missing } }))
    expect(fromEnv).toContain(`${UPSTREAM_ENV} points to a checkout that does not exist: ${missing}`)
    expect(fromEnv).toContain('--upstream <path>')
  })
})

describe('check-modifications index against a local snapshot', () => {
  it('passes when MODIFICATIONS.md matches the whole-tree diff', () => {
    const ws = workspace()
    const logs = []
    const errors = []
    const result = runCheckModifications({
      repository: ws.curia,
      upstreamDir: ws.upstream,
      expectedRevision: ws.upstreamHead,
      log: (line) => logs.push(line),
      errorLog: (line) => errors.push(line)
    })
    expect(result).toEqual({ ok: true, problems: [], counts: { modified: 1, added: 4, removed: 1 } })
    expect(logs).toEqual(['[Curia] MODIFICATIONS.md covers the upstream diff: 1 modified, 4 added, 1 removed'])
    expect(errors).toEqual([])
  })

  it('reports missing, stale and header problems with unchanged counts', () => {
    const ws = workspace()
    writeFileSync(path.join(ws.curia, 'MODIFICATIONS.md'), modificationsDoc({
      modified: ['mod.txt', 'stale-modified.txt'],
      added: ['MODIFICATIONS.md', 'a-added.txt', 'new.txt', 'stale-added.txt'],
      removed: ['gone.txt', 'stale-removed.txt'],
      header: [1, 3, 1]
    }))
    const errors = []
    const result = runCheckModifications({
      repository: ws.curia,
      upstreamDir: ws.upstream,
      expectedRevision: ws.upstreamHead,
      log: () => { throw new Error('unexpected success log') },
      errorLog: (line) => errors.push(line)
    })
    expect(result.ok).toBe(false)
    expect(result.counts).toEqual({ modified: 1, added: 4, removed: 1 })
    expect(result.problems).toEqual(expect.arrayContaining([
      'stale M stale-modified.txt',
      'M: 0 missing, 1 stale (1 actual, 2 listed)',
      'missing A untracked.txt',
      'stale A stale-added.txt',
      'A: 1 missing, 1 stale (4 actual, 4 listed)',
      'stale D stale-removed.txt',
      'D: 0 missing, 1 stale (1 actual, 2 listed)',
      'index header does not match 1 modified, 4 added, 1 removed'
    ]))
    expect(errors.at(-1)).toBe('MODIFICATIONS.md is out of date; refresh it with: node scripts/check-modifications.mjs --write')
  })

  it('still checks the index header when every listed path matches', () => {
    const ws = workspace()
    writeFileSync(path.join(ws.curia, 'MODIFICATIONS.md'), modificationsDoc({
      modified: MODIFIED,
      added: ADDED,
      removed: REMOVED,
      header: [9, 9, 9]
    }))
    const result = runCheckModifications({
      repository: ws.curia,
      upstreamDir: ws.upstream,
      expectedRevision: ws.upstreamHead,
      log: () => {},
      errorLog: () => {}
    })
    expect(result.ok).toBe(false)
    expect(result.problems).toEqual(['index header does not match 1 modified, 4 added, 1 removed'])
  })

  it('refreshes sections and counts with --write, preserving the surrounding document', () => {
    const ws = workspace()
    const intro = '# Modifications\n\nIntro kept.\n\n'
    writeFileSync(path.join(ws.curia, 'MODIFICATIONS.md'), modificationsDoc({ intro }))
    const logs = []
    const result = runCheckModifications({
      repository: ws.curia,
      upstreamDir: ws.upstream,
      expectedRevision: ws.upstreamHead,
      write: true,
      log: (line) => logs.push(line),
      errorLog: () => { throw new Error('unexpected error log') }
    })
    expect(result).toEqual({ ok: true, problems: [], counts: { modified: 1, added: 4, removed: 1 } })
    expect(logs).toEqual(['[Curia] MODIFICATIONS.md updated: 1 modified, 4 added, 1 removed'])
    expect(readFileSync(path.join(ws.curia, 'MODIFICATIONS.md'), 'utf8')).toBe(modificationsDoc({
      modified: MODIFIED,
      added: ADDED,
      removed: REMOVED,
      intro
    }))
    const verified = runCheckModifications({
      repository: ws.curia,
      upstreamDir: ws.upstream,
      expectedRevision: ws.upstreamHead,
      log: () => {},
      errorLog: () => {}
    })
    expect(verified).toEqual({ ok: true, problems: [], counts: { modified: 1, added: 4, removed: 1 } })
  })

  it('rejects a checkout at the wrong revision and a directory that is not a git checkout', () => {
    const ws = workspace()
    const wrong = messageOf(() => runCheckModifications({
      repository: ws.curia,
      upstreamDir: ws.upstream,
      expectedRevision: 'f'.repeat(40)
    }))
    expect(wrong).toContain(`Upstream checkout ${ws.upstream} is at ${ws.upstreamHead}`)
    expect(wrong).toContain(`expected ${'f'.repeat(40)}`)
    expect(wrong).toContain('--upstream <path>')

    const notGit = fixture('curia-modcheck-notgit-')
    const unreadable = messageOf(() => runCheckModifications({
      repository: ws.curia,
      upstreamDir: notGit,
      expectedRevision: ws.upstreamHead
    }))
    expect(unreadable).toMatch(/Cannot read the upstream revision/)
    expect(unreadable).toContain('--upstream <path>')
  })
})

describe('check-modifications CLI offline behavior', () => {
  it('prints help without consulting an upstream', () => {
    const ws = cliWorkspace()
    const result = runCli(ws.curia, ['--help'])
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('--upstream <path>')
    expect(result.stdout).toContain(`${UPSTREAM_ENV}=<path>`)
    expect(result.stdout).toContain(`../upstream-${UPSTREAM_TAG}`)
    expect(result.stdout).toContain('--write')
  })

  it('uses the sibling ../upstream-v0.22.3 snapshot before cloning', () => {
    const ws = cliWorkspace()
    const sibling = path.join(ws.root, `upstream-${UPSTREAM_TAG}`)
    const head = initRepo(sibling, UPSTREAM_FILES)
    const result = runCli(ws.curia, [])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(`Upstream checkout ${sibling} is at ${head}`)
    expect(result.stderr).toContain(`expected ${UPSTREAM_REVISION}`)
    expect(result.stderr).not.toMatch(/cloning/i)
  })

  it('prefers --upstream over CURIA_UPSTREAM_DIR and the sibling snapshot', () => {
    const ws = cliWorkspace()
    const sibling = path.join(ws.root, `upstream-${UPSTREAM_TAG}`)
    const fromEnv = path.join(ws.root, 'env-upstream')
    const explicit = path.join(ws.root, 'explicit-upstream')
    initRepo(sibling, UPSTREAM_FILES)
    const envHead = initRepo(fromEnv, UPSTREAM_FILES)
    const explicitHead = initRepo(explicit, UPSTREAM_FILES)

    const viaEnv = runCli(ws.curia, [], { [UPSTREAM_ENV]: fromEnv })
    expect(viaEnv.status).toBe(1)
    expect(viaEnv.stderr).toContain(`Upstream checkout ${fromEnv} is at ${envHead}`)
    expect(viaEnv.stderr).not.toContain(`Upstream checkout ${sibling}`)

    const viaArg = runCli(ws.curia, ['--upstream', explicit], { [UPSTREAM_ENV]: fromEnv })
    expect(viaArg.status).toBe(1)
    expect(viaArg.stderr).toContain(`Upstream checkout ${explicit} is at ${explicitHead}`)
    expect(viaArg.stderr).not.toContain(fromEnv)
  })

  it('fails fast with actionable --upstream guidance when offline and no snapshot exists', () => {
    const ws = cliWorkspace()
    const result = runCli(ws.curia, [])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(`No local upstream snapshot at ${path.join(ws.root, `upstream-${UPSTREAM_TAG}`)}`)
    expect(result.stderr).toContain('--upstream <path>')
    expect(result.stderr).toContain(`${UPSTREAM_ENV}=<path>`)
    expect(result.stderr).not.toMatch(/\n\s+at /)
  })

  it('rejects a missing explicit snapshot and a missing CURIA_UPSTREAM_DIR clearly', () => {
    const ws = cliWorkspace()
    const missing = path.join(ws.root, 'missing')
    const explicit = runCli(ws.curia, ['--upstream', missing])
    expect(explicit.status).toBe(1)
    expect(explicit.stderr).toContain(`--upstream checkout not found: ${missing}`)
    expect(explicit.stderr).not.toMatch(/cloning/i)

    const fromEnv = runCli(ws.curia, [], { [UPSTREAM_ENV]: missing })
    expect(fromEnv.status).toBe(1)
    expect(fromEnv.stderr).toContain(`${UPSTREAM_ENV} points to a checkout that does not exist: ${missing}`)
    expect(fromEnv.stderr).toContain('--upstream <path>')
    expect(fromEnv.stderr).not.toMatch(/cloning/i)
  })

  it('reports a non-git snapshot and unknown arguments without a stack trace', () => {
    const ws = cliWorkspace()
    mkdirSync(path.join(ws.root, `upstream-${UPSTREAM_TAG}`))
    const bad = runCli(ws.curia, [])
    expect(bad.status).toBe(1)
    expect(bad.stderr).toMatch(/Cannot read the upstream revision/)
    expect(bad.stderr).toContain('--upstream <path>')
    expect(bad.stderr).not.toMatch(/\n\s+at /)

    const unknown = runCli(ws.curia, ['--bogus'])
    expect(unknown.status).toBe(1)
    expect(unknown.stderr).toContain('Unknown or incomplete argument: --bogus')
    expect(unknown.stderr).not.toMatch(/\n\s+at /)
  })
})
