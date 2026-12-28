#!/usr/bin/env node
// Keep MODIFICATIONS.md in step with the real diff against the fixed upstream snapshot.
// The index is computed from the whole tree, never incrementally from the previous tag, so
// files added or first modified before an earlier release cannot stay missing.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = fileURLToPath(new URL('../', import.meta.url))
const UPSTREAM_URL = 'https://github.com/flyhero/antumi.git'
const UPSTREAM_TAG = 'v0.22.3'
const UPSTREAM_REVISION = '0e8f6737feb6c807ee729710136512e792ac267b'
const SECTIONS = [['M', 'Modified for Curia — M'], ['A', 'Added for Curia — A'], ['D', 'Removed from upstream — D']]

const args = process.argv.slice(2)
let write = false
let upstreamDir = null
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--write') write = true
  else if (args[i] === '--upstream' && args[i + 1] && !args[i + 1].startsWith('--')) upstreamDir = path.resolve(args[++i])
  else if (args[i] === '--help') {
    console.log('Usage: node scripts/check-modifications.mjs [--write] [--upstream <v0.22.3 checkout>]')
    process.exit(0)
  } else throw new Error(`Unknown or incomplete argument: ${args[i]}`)
}

const git = (cwd, gitArgs, options = {}) => execFileSync('git', gitArgs, { cwd, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, ...options })
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const sectionPattern = (title) => new RegExp(`(## ${escape(title)} \\()\\d+(\\)\\n\\n\`\`\`text\\n)([\\s\\S]*?)(\\n\`\`\`)`)
const sort = (set) => [...set].sort((a, b) => a.localeCompare(b, 'en'))

let scratch = null
try {
  if (!upstreamDir) {
    scratch = mkdtempSync(path.join(tmpdir(), 'curia-upstream-'))
    git(repo, ['clone', '--quiet', '--depth', '1', '--branch', UPSTREAM_TAG, '--single-branch', UPSTREAM_URL, scratch], { stdio: ['ignore', 'ignore', 'inherit'] })
    upstreamDir = scratch
  }
  const upstreamHead = git(upstreamDir, ['rev-parse', 'HEAD']).trim()
  if (upstreamHead !== UPSTREAM_REVISION) {
    throw new Error(`Upstream checkout is ${upstreamHead}, expected ${UPSTREAM_REVISION}; use the fixed ${UPSTREAM_TAG} snapshot`)
  }

  const upstream = new Map()
  for (const line of git(upstreamDir, ['-c', 'core.quotepath=false', 'ls-tree', '-r', '-z', 'HEAD']).split('\0').filter(Boolean)) {
    const tab = line.indexOf('\t')
    const [, , hash] = line.slice(0, tab).split(' ')
    upstream.set(line.slice(tab + 1), hash)
  }

  // The publication tree: tracked files plus untracked, non-ignored source files, present on disk.
  const candidates = [...new Set(git(repo, ['-c', 'core.quotepath=false', 'ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter(Boolean))]
  const current = candidates.filter((name) => {
    const file = path.join(repo, name)
    return existsSync(file) && statSync(file).isFile()
  })
  const currentSet = new Set(current)
  const hashes = execFileSync('git', ['hash-object', '--stdin-paths'], { cwd: repo, input: `${current.join('\n')}\n`, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 }).trim().split(/\r?\n/)
  if (hashes.length !== current.length) throw new Error(`Hashed ${hashes.length} files for ${current.length} paths`)

  const actual = { M: new Set(), A: new Set(), D: new Set() }
  current.forEach((name, index) => {
    if (!upstream.has(name)) actual.A.add(name)
    else if (upstream.get(name) !== hashes[index]) actual.M.add(name)
  })
  for (const name of upstream.keys()) if (!currentSet.has(name)) actual.D.add(name)

  const mdPath = path.join(repo, 'MODIFICATIONS.md')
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
    console.log(`[Curia] MODIFICATIONS.md updated: ${actual.M.size} modified, ${actual.A.size} added, ${actual.D.size} removed`)
  } else {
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
      for (const problem of problems) console.error(problem)
      console.error('MODIFICATIONS.md is out of date; refresh it with: node scripts/check-modifications.mjs --write')
      process.exitCode = 1
    } else {
      console.log(`[Curia] MODIFICATIONS.md covers the upstream diff: ${actual.M.size} modified, ${actual.A.size} added, ${actual.D.size} removed`)
    }
  }
} finally {
  if (scratch) rmSync(scratch, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
}
