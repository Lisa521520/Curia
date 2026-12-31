#!/usr/bin/env node
// Keep MODIFICATIONS.md in step with the real diff against the fixed upstream snapshot.
// The index is computed from the whole tree, never incrementally from the previous tag, so
// files added or first modified before an earlier release cannot stay missing.
//
// Upstream resolution, highest priority first:
//   1. --upstream <path>
//   2. CURIA_UPSTREAM_DIR=<path>
//   3. ../upstream-v0.22.3 next to the repository
//   4. a shallow clone, only when no local snapshot exists
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = fileURLToPath(new URL('../', import.meta.url))
export const UPSTREAM_URL = 'https://github.com/flyhero/antumi.git'
export const UPSTREAM_TAG = 'v0.22.3'
export const UPSTREAM_REVISION = '0e8f6737feb6c807ee729710136512e792ac267b'
export const UPSTREAM_ENV = 'CURIA_UPSTREAM_DIR'
export const DEFAULT_UPSTREAM_DIR = path.resolve(repo, '..', `upstream-${UPSTREAM_TAG}`)
const SECTIONS = [['M', 'Modified for Curia — M'], ['A', 'Added for Curia — A'], ['D', 'Removed from upstream — D']]
const CLONE_TIMEOUT_MS = 120_000

const git = (cwd, gitArgs, options = {}) => execFileSync('git', gitArgs, { cwd, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...options })
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const sectionPattern = (title) => new RegExp(`(## ${escape(title)} \\()\\d+(\\)\\n\\n\`\`\`text\\n)([\\s\\S]*?)(\\n\`\`\`)`)
const sort = (set) => [...set].sort((a, b) => a.localeCompare(b, 'en'))

function lastLine(value) {
  const text = typeof value === 'string' ? value : value?.toString?.('utf8') ?? ''
  return text.trim().split(/\r?\n/).filter(Boolean).at(-1) ?? ''
}

export function parseArgs(args) {
  let write = false
  let upstream = null
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--write') write = true
    else if (args[i] === '--upstream') {
      const value = args[i + 1]
      if (!value || value.startsWith('--')) throw new Error(`--upstream needs a path to a local ${UPSTREAM_TAG} checkout`)
      upstream = path.resolve(value)
      i += 1
    } else if (args[i] === '--help' || args[i] === '-h') return { help: true, write: false, upstream: null }
    else throw new Error(`Unknown or incomplete argument: ${args[i]}`)
  }
  return { help: false, write, upstream }
}

// A local checkout is preferred over the network. Explicit arguments win over the environment,
// which wins over the snapshot kept beside the repository.
export function resolveUpstreamDir({ repo: repository = repo, upstream = null, env = process.env, exists = existsSync } = {}) {
  if (upstream) {
    if (!exists(upstream)) throw new Error(`--upstream checkout not found: ${upstream}. Pass a local ${UPSTREAM_TAG} checkout (${UPSTREAM_REVISION}).`)
    return { dir: upstream, source: '--upstream' }
  }
  const fromEnv = env[UPSTREAM_ENV]?.trim()
  if (fromEnv) {
    const dir = path.resolve(fromEnv)
    if (!exists(dir)) throw new Error(`${UPSTREAM_ENV} points to a checkout that does not exist: ${dir}. Unset it or point it at a local ${UPSTREAM_TAG} checkout (${UPSTREAM_REVISION}); --upstream <path> also works.`)
    return { dir, source: UPSTREAM_ENV }
  }
  const snapshot = path.resolve(repository, '..', `upstream-${UPSTREAM_TAG}`)
  if (exists(snapshot)) return { dir: snapshot, source: `../upstream-${UPSTREAM_TAG}` }
  return { dir: null, source: null }
}

function usage() {
  return [
    `Usage: node scripts/check-modifications.mjs [--write] [--upstream <${UPSTREAM_TAG} checkout>]`,
    '',
    `Compares MODIFICATIONS.md with the full diff against upstream ${UPSTREAM_TAG} (${UPSTREAM_REVISION}).`,
    'Upstream checkout, first available wins:',
    '  --upstream <path>                local snapshot given on the command line',
    `  ${UPSTREAM_ENV}=<path>       local snapshot from the environment`,
    `  ../upstream-${UPSTREAM_TAG}              sibling snapshot next to the repository`,
    '  shallow clone                    only when no local snapshot exists (needs network)',
    '',
    'If no local snapshot exists and the clone fails, check out the fixed snapshot and pass',
    `--upstream <path> or set ${UPSTREAM_ENV}=<path>.`,
  ].join('\n')
}

function cloneUpstream(scratch) {
  try {
    git(repo, ['clone', '--quiet', '--depth', '1', '--branch', UPSTREAM_TAG, '--single-branch', UPSTREAM_URL, scratch], {
      stdio: ['ignore', 'ignore', 'pipe'],
      timeout: CLONE_TIMEOUT_MS,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
    })
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw new Error(`No local upstream snapshot at ${DEFAULT_UPSTREAM_DIR}, and git was not found to clone ${UPSTREAM_URL}. Install Git, or use a local ${UPSTREAM_TAG} checkout with --upstream <path> (or set ${UPSTREAM_ENV}=<path>).`)
    }
    const timedOut = error?.code === 'ETIMEDOUT'
    const detail = timedOut ? `timed out after ${CLONE_TIMEOUT_MS / 1000}s` : lastLine(error?.stderr) || lastLine(error?.message)
    throw new Error(`No local upstream snapshot at ${DEFAULT_UPSTREAM_DIR}, and cloning ${UPSTREAM_URL} failed${detail ? `: ${detail}` : ''}. If you are offline or behind a proxy, use a local ${UPSTREAM_TAG} checkout: --upstream <path> or ${UPSTREAM_ENV}=<path>.`)
  }
}

// expectedRevision is injectable so fixture tests can exercise the index and --write paths without
// the real upstream commit; the CLI always checks the fixed UPSTREAM_REVISION.
export function runCheckModifications({ repository = repo, upstreamDir, write = false, expectedRevision = UPSTREAM_REVISION, log = console.log, errorLog = console.error }) {
  if (!upstreamDir) throw new Error('An upstream checkout directory is required')
  let upstreamHead
  try {
    upstreamHead = git(upstreamDir, ['rev-parse', 'HEAD']).trim()
  } catch (error) {
    throw new Error(`Cannot read the upstream revision from ${upstreamDir}: ${lastLine(error?.stderr) || lastLine(error?.message) || 'git rev-parse failed'}. Use the fixed ${UPSTREAM_TAG} snapshot: --upstream <path> or ${UPSTREAM_ENV}=<path>.`)
  }
  if (upstreamHead !== expectedRevision) {
    throw new Error(`Upstream checkout ${upstreamDir} is at ${upstreamHead}, expected ${expectedRevision} (${UPSTREAM_TAG}); refresh the snapshot or use the fixed ${UPSTREAM_TAG} checkout with --upstream <path> (or ${UPSTREAM_ENV}=<path>).`)
  }

  const upstream = new Map()
  for (const line of git(upstreamDir, ['-c', 'core.quotepath=false', 'ls-tree', '-r', '-z', 'HEAD']).split('\0').filter(Boolean)) {
    const tab = line.indexOf('\t')
    const [, , hash] = line.slice(0, tab).split(' ')
    upstream.set(line.slice(tab + 1), hash)
  }

  // The publication tree: tracked files plus untracked, non-ignored source files, present on disk.
  const candidates = [...new Set(git(repository, ['-c', 'core.quotepath=false', 'ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter(Boolean))]
  const current = candidates.filter((name) => {
    const file = path.join(repository, name)
    return existsSync(file) && statSync(file).isFile()
  })
  const currentSet = new Set(current)
  const hashes = execFileSync('git', ['hash-object', '--stdin-paths'], { cwd: repository, input: `${current.join('\n')}\n`, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 }).trim().split(/\r?\n/)
  if (hashes.length !== current.length) throw new Error(`Hashed ${hashes.length} files for ${current.length} paths`)

  const actual = { M: new Set(), A: new Set(), D: new Set() }
  current.forEach((name, index) => {
    if (!upstream.has(name)) actual.A.add(name)
    else if (upstream.get(name) !== hashes[index]) actual.M.add(name)
  })
  for (const name of upstream.keys()) if (!currentSet.has(name)) actual.D.add(name)

  const counts = { modified: actual.M.size, added: actual.A.size, removed: actual.D.size }
  const mdPath = path.join(repository, 'MODIFICATIONS.md')
  const md = readFileSync(mdPath, 'utf8')
  const listed = { M: new Set(), A: new Set(), D: new Set() }
  for (const [key, title] of SECTIONS) {
    const match = md.match(sectionPattern(title))
    if (!match) throw new Error(`MODIFICATIONS.md is missing the ${key} section`)
    for (const line of match[3].split(/\r?\n/).filter(Boolean)) {
      if (!line.startsWith(`${key} `)) throw new Error(`MODIFICATIONS.md ${key} section has an unexpected line: ${line}`)
      listed[key].add(line.slice(2))
    }
  }

  if (write) {
    let next = md
    for (const [key, title] of SECTIONS) {
      next = next.replace(sectionPattern(title), (_, head, middle, _old, tail) => {
        const list = sort(actual[key])
        return head + list.length + middle + list.map((name) => `${key} ${name}`).join('\n') + tail
      })
    }
    next = next.replace(/Current index: \d+ modified, \d+ added, \d+ removed\./, `Current index: ${actual.M.size} modified, ${actual.A.size} added, ${actual.D.size} removed.`)
    writeFileSync(mdPath, next)
    log(`[Curia] MODIFICATIONS.md updated: ${actual.M.size} modified, ${actual.A.size} added, ${actual.D.size} removed`)
    return { ok: true, problems: [], counts }
  }

  const problems = []
  for (const [key] of SECTIONS) {
    const missing = sort(actual[key]).filter((name) => !listed[key].has(name))
    const stale = sort(listed[key]).filter((name) => !actual[key].has(name))
    for (const name of missing.slice(0, 20)) problems.push(`missing ${key} ${name}`)
    for (const name of stale.slice(0, 20)) problems.push(`stale ${key} ${name}`)
    if (missing.length || stale.length) problems.push(`${key}: ${missing.length} missing, ${stale.length} stale (${actual[key].size} actual, ${listed[key].size} listed)`)
  }
  const header = md.match(/Current index: (\d+) modified, (\d+) added, (\d+) removed\./)
  if (!header || Number(header[1]) !== actual.M.size || Number(header[2]) !== actual.A.size || Number(header[3]) !== actual.D.size) {
    problems.push(`index header does not match ${actual.M.size} modified, ${actual.A.size} added, ${actual.D.size} removed`)
  }
  if (problems.length) {
    for (const problem of problems) errorLog(problem)
    errorLog('MODIFICATIONS.md is out of date; refresh it with: node scripts/check-modifications.mjs --write')
    return { ok: false, problems, counts }
  }
  log(`[Curia] MODIFICATIONS.md covers the upstream diff: ${actual.M.size} modified, ${actual.A.size} added, ${actual.D.size} removed`)
  return { ok: true, problems: [], counts }
}

export function main(argv = process.argv.slice(2), env = process.env) {
  let options
  try {
    options = parseArgs(argv)
  } catch (error) {
    console.error(`[Curia] ${error instanceof Error ? error.message : String(error)}`)
    return 1
  }
  if (options.help) {
    console.log(usage())
    return 0
  }

  let scratch = null
  try {
    const resolved = resolveUpstreamDir({ repo, upstream: options.upstream, env })
    let upstreamDir = resolved.dir
    if (!upstreamDir) {
      scratch = mkdtempSync(path.join(tmpdir(), 'curia-upstream-'))
      cloneUpstream(scratch)
      upstreamDir = scratch
    }
    const result = runCheckModifications({ repo, upstreamDir, write: options.write })
    return result.ok ? 0 : 1
  } catch (error) {
    console.error(`[Curia] ${error instanceof Error ? error.message : String(error)}`)
    return 1
  } finally {
    if (scratch) rmSync(scratch, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
  }
}

function isDirectRun() {
  if (import.meta.main === true) return true
  if (!process.argv[1]) return false
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isDirectRun()) process.exitCode = main()
