#!/usr/bin/env node
// Release safety: only inspect files eligible for publication, never read credentials from local app data.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// Source archives ship without .git; walk the same publication candidates instead,
// mirroring .gitignore's directory and credential-file exclusions.
const ignoredDirs = new Set(['node_modules', '.git', 'out', 'dist', 'work', '.idea', '.antumi-lite', '.codex', '.claude', '.dsh', '.opencode', '.gemini', '.pi', '.ssh', '.cursor'])
const ignoredFile = /(?:^|\/)(?:\.DS_Store|\.env[^/]*|auth\.json|credentials\.json|api-keys\.json|core\.json|[^/]+\.(?:log|sqlite3?|sqlite3?-wal|sqlite3?-shm|db|db-wal|db-shm|pem|key|p12|pfx|ppk))$/i
function publicationTree(directory, relative = '') {
  const found = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const name = relative ? `${relative}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      if (ignoredDirs.has(entry.name) || name === 'packages/desktop/build/linux-backend') continue
      // .antumi holds runtime state; only the root project.json is source.
      if (entry.name === '.antumi') {
        if (!relative && existsSync(join(directory, entry.name, 'project.json'))) found.push('.antumi/project.json')
        continue
      }
      found.push(...publicationTree(join(directory, entry.name), name))
    } else if (entry.isFile() && !ignoredFile.test(name)) found.push(name)
  }
  return found
}
let names
try {
  names = [...new Set(execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').split('\0').filter(Boolean))]
} catch {
  names = publicationTree(root)
  process.stderr.write('Git unavailable; scanning the working tree directly (gitignored paths excluded).\n')
}
// These fingerprints represent known synthetic test values, not real credentials. New values
// (even in these test files) require independent review before their fingerprint is allowed.
const synthetic = {
  // Upstream mobile notification redaction test uses the same synthetic GitHub token fixture.
  "packages/core/src/mobile-service.test.ts": ["f419886e26c74511ac3a28b1f9f8a7dff3ad6196518b8445d5b441c565b917e2"],
  "packages/core/src/agent-memory-service.test.ts": [
    "457643f44d19aed85fd756aa50cc0cd6b57376d4e8f5a72f9f85972a522002a3",
    "82be8a4d9cdebab78235e6d0618fdea34065fcb6f498073283ff4ec7376e551a",
    "dc983026fd00bc2e6d9cde76fb4c17bab3bfae669d2bad592af143e002280cc6",
    "f419886e26c74511ac3a28b1f9f8a7dff3ad6196518b8445d5b441c565b917e2"
  ],
  "packages/core/src/agents/zcode/zcode-conversation.test.ts": [
    "85f6e67de6930263ab3620ff6146e5bd130e59e9b84552ad3e78779223bbcaf8"
  ],
  "packages/core/src/channel-output.test.ts": [
    "1a5d44a2dca19669d72edf4c4f1c27c4c1ca4b4408fbb17f6ce4ad452d78ddb3",
    "8bcac7908eb950419537b91e19adc83ce2c9cbfdacf4f81157fdadfec11f7017",
    "b30ed53a935c7bd4e03c477bf646b382dcd7b7a075d1e93b97019196af4d64df",
    "f419886e26c74511ac3a28b1f9f8a7dff3ad6196518b8445d5b441c565b917e2"
  ],
  "packages/core/src/channel-tools/project.test.ts": [
    "3021d90eb9437b2d8f30e8363695c4418b5e5f1870801b5c317e9398ee0f572d"
  ],
  "packages/core/src/conversation-search.test.ts": [
    "3021d90eb9437b2d8f30e8363695c4418b5e5f1870801b5c317e9398ee0f572d",
    "cf8bfcc4747b12317935cd01bc9a9a6db07c0b16dd08a749f3455de47f92922d"
  ],
  "packages/core/src/mcp-memory-tools.test.ts": [
    "03aafb028d538b06c4341bf8cf2a692a3c6d1f36e34e0e0b376f407c6117a246"
  ],
  "packages/core/src/provider-launch.test.ts": [
    "bef9a31d63e4998ab4803c2e2e3898f8ca72a33a10286be298bd7224d2b0f058"
  ],
  "packages/desktop/src/renderer/src/components/ChatUserText.test.ts": [
    "bbfb2055dcd9730458c1703625c4cb0fe08a91d60a2e4b8f68223f7d1679907c",
    "cf8bfcc4747b12317935cd01bc9a9a6db07c0b16dd08a749f3455de47f92922d"
  ],
  "packages/desktop/src/renderer/src/credential-display.test.ts": [
    "3021d90eb9437b2d8f30e8363695c4418b5e5f1870801b5c317e9398ee0f572d",
    "72693614b0c035452bc2a1b724676262f98ae70e2375442dbf5b496667ebda9b",
    "7d6bb6e027c0409dce7fbc99337ba211d292535c2482a9f3f88503a8d444ba8f"
  ],
  "packages/desktop/src/renderer/src/support-report.test.ts": [
    "3021d90eb9437b2d8f30e8363695c4418b5e5f1870801b5c317e9398ee0f572d",
    "3193831645bd691450f50c575c8f3019bcd83b9be8448321f223ef36671e03c5",
    "457643f44d19aed85fd756aa50cc0cd6b57376d4e8f5a72f9f85972a522002a3",
    "8bcac7908eb950419537b91e19adc83ce2c9cbfdacf4f81157fdadfec11f7017",
    "d66f4cc7d7c08ec57ca73717f8625478602fd28781494d2876f871b01f4f35b9"
  ]
}
const secretShapes = [
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{40,}/g,
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /-----BEGIN (?:RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----/g,
]
const forbiddenPath = /(?:^|\/)(?:\.antumi-lite|\.codex|\.claude|\.dsh|\.ssh|user-data)(?:\/|$)|(?:^|\/)\.env(?:$|\.(?!example$))/i
// Personal workspace paths with a concrete home/user: Desktop, Documents/Codex and common
// development directories, on any Windows drive (both separators), WSL mounts, macOS and Linux.
// Ordinary portable path examples and upstream fixtures use generic paths instead.
const personalDirs = ['Desktop', 'Documents/Codex', 'source/repos', 'projects', 'repos', 'workspace', 'workspaces']
const posixDirs = personalDirs.join('|')
const windowsDirs = personalDirs.map((dir) => dir.split('/').join('\\\\')).join('|')
const personalWorkspace = new RegExp([
  String.raw`/home/[^/\s]+/(?:${posixDirs})/`,
  String.raw`/Users/[^/\s]+/(?:${posixDirs})/`,
  String.raw`/mnt/[a-z]/Users/[^/\s]+/(?:${posixDirs})/`,
  String.raw`[A-Z]:\\Users\\[^\\\s]+\\(?:${windowsDirs})\\`,
  String.raw`[A-Z]:/Users/[^/\s]+/(?:${posixDirs})/`,
].join('|'), 'i')
const errors = []
const warnings = []
for (const name of names) {
  const file = resolve(root, name)
  if (!existsSync(file) || !statSync(file).isFile()) continue
  // Private runtime directories and env files cannot enter the publication tree.
  if (forbiddenPath.test(name)) errors.push([name, 'local-data path'])
  if (/\.(?:sqlite3?|db|db-wal|db-shm|pfx|p12|pem|key|log)$/i.test(name)) errors.push([name, 'local/binary credential or database file'])
  const stat = statSync(file)
  if (stat.size > 20 * 1024 * 1024) {
    warnings.push([name, 'oversized file (>20 MiB); content not scanned'])
    continue
  }
  const bytes = readFileSync(file)
  if (bytes.includes(0)) {
    warnings.push([name, 'binary file; content not scanned'])
    continue
  }
  const text = bytes.toString('utf8')
  for (const pattern of secretShapes) {
    for (const match of text.matchAll(pattern)) {
      const fingerprint = createHash('sha256').update(match[0]).digest('hex')
      // This check never prints the actual matching value.
      if (!(synthetic[name] ?? []).includes(fingerprint)) errors.push([name, 'unreviewed credential-shaped text'])
    }
  }
  if (personalWorkspace.test(text)) errors.push([name, 'concrete local workspace path'])
}
const warningLines = [...new Set(warnings.map(x => x.join(' · ')))]
if (warningLines.length) {
  for (const entry of warningLines) process.stderr.write(`WARN ${entry}\n`)
  process.stderr.write('Binary/oversized files were not content-scanned; review them manually before release.\n')
}
if (errors.length) {
  for (const entry of new Set(errors.map(x => x.join(' · ')))) process.stderr.write(entry + '\n')
  process.stderr.write('Release privacy check FAILED. Review listed files before pushing.\n')
  process.exitCode = 1
} else process.stdout.write(`Release privacy check PASS: ${names.length} candidate files${warningLines.length ? ` (${warningLines.length} warnings)` : ''}.\n`)
