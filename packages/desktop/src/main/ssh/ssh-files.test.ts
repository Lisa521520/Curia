// Modified for Curia; see MODIFICATIONS.md.
import { ChildProcess, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { PassThrough } from 'node:stream'
import { describe, expect, it } from 'vitest'
import { nodeSshHost, shellQuote, type SshHost } from './ssh-command'
import { putOnServer, readServerFile, remoteEditorUrl, serverIsDirectory } from './ssh-files'

class FakeChild extends ChildProcess {
  readonly out = new PassThrough()
  readonly err = new PassThrough()
  constructor() {
    super()
    this.stdin = new PassThrough()
    this.stdout = this.out
    this.stderr = this.err
  }
}

type Call = { script: string; argv: string[]; input: Buffer }

// A server that answers each program from what it was asked and fed: the script sh would unpack,
// and its simple (unquoted-quote) words.
function server(answer: (call: Call) => { code: number; stdout?: Buffer | string; stderr?: string }) {
  const calls: Call[] = []
  const host: SshHost = {
    ...nodeSshHost(null),
    isFile: () => true,
    spawn(_file, args) {
      const encoded = /echo ([A-Za-z0-9+/=]+) \|/.exec(args.at(-1) ?? '')?.[1] ?? ''
      const script = Buffer.from(encoded, 'base64').toString('utf8')
      const argv = [...script.matchAll(/'([^']*)'/g)].map((match) => match[1] ?? '')
      const child = new FakeChild()
      const chunks: Buffer[] = []
      child.stdin?.on('data', (chunk: Buffer) => chunks.push(chunk))
      child.stdin?.on('finish', () => {
        const call = { script, argv, input: Buffer.concat(chunks) }
        calls.push(call)
        const reply = answer(call)
        child.out.end(reply.stdout ?? '')
        child.err.end(reply.stderr ?? '')
        child.emit('exit', reply.code, null)
      })
      return child
    }
  }
  return { host, calls }
}

function systemTar(): string {
  return process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : '/usr/bin/tar'
}

// What the server's tar -xf would unpack, using this machine's tar on the archive it was sent.
function unpack(archive: Buffer): { dir: string; names: string[] } {
  const dir = mkdtempSync(join(tmpdir(), 'antumi-unpack-'))
  const tar = systemTar()
  const extracted = spawnSync(tar, ['-xf', '-', '-C', dir], { input: archive })
  if (extracted.status !== 0) throw new Error(`tar could not unpack the archive: ${String(extracted.stderr ?? extracted.error?.message)}`)
  const listed = spawnSync(tar, ['-tf', '-'], { input: archive })
  if (listed.status !== 0) throw new Error(`tar could not list the archive: ${String(listed.stderr ?? listed.error?.message)}`)
  return { dir, names: listed.stdout.toString('utf8').split(/\r?\n/).filter((name) => name.length > 0) }
}

describe('readServerFile', () => {
  it('reads the bytes after the real path, and says why when it cannot', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0a, 0x00, 0xff])
    const { host, calls } = server(() => ({ code: 0, stdout: Buffer.concat([Buffer.from('/home/dev/real.png\n'), png]) }))
    const found = await readServerFile(host, 'box', '/home/dev/link.png', 1024)
    expect(found).toEqual({ kind: 'file', real: '/home/dev/real.png', bytes: png })
    expect(calls[0]?.argv.slice(-2)).toEqual(['/home/dev/link.png', '1024'])
    for (const [code, kind] of [[3, 'missing'], [4, 'not-a-file'], [5, 'too-large'], [255, 'unreachable']] as const) {
      expect((await readServerFile(server(() => ({ code })).host, 'box', '/x', 1)).kind).toBe(kind)
    }
    expect((await readServerFile(host, 'box', 'relative', 1)).kind).toBe('missing')
  })

  it('tells a folder from a file', async () => {
    expect(await serverIsDirectory(server(() => ({ code: 0 })).host, 'box', '/home')).toBe(true)
    expect(await serverIsDirectory(server(() => ({ code: 1 })).host, 'box', '/etc/hosts')).toBe(false)
    expect(await serverIsDirectory(server(() => ({ code: 255 })).host, 'box', '/x')).toBeNull()
  })
})

describe('putOnServer', () => {
  it('sends a file as itself into a folder of its own under ~/.antumi-lite/drops', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'antumi-drop-'))
    const file = join(folder, "it's notes.txt")
    writeFileSync(file, 'hello')
    const { host, calls } = server(() => ({ code: 0 }))
    const put = await putOnServer(host, 'box', '/home/dev', file)
    expect(put).toMatchObject({ kind: 'ok', path: expect.stringMatching(/^\/home\/dev\/\.antumi-lite\/drops\/[0-9a-f-]{36}\/it's notes\.txt$/) })
    expect(calls[0]?.input.toString()).toBe('hello')
    expect(calls[0]?.script.endsWith(` ${shellQuote("it's notes.txt")}`)).toBe(true)
  })

  it('sends a folder as a tar of it', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'antumi-drop-'))
    writeFileSync(join(folder, 'a.txt'), 'a')
    const { host, calls } = server(() => ({ code: 0 }))
    const put = await putOnServer(host, 'box', '/home/dev', folder)
    expect(put.kind).toBe('ok')
    if (put.kind !== 'ok') throw new Error('expected the folder to be put')
    // A tar's first header names its first member.
    expect(calls[0]?.input.subarray(0, 100).toString()).toContain('antumi-drop-')
    expect(basename(put.path)).toBe(basename(folder))
    const { dir, names } = unpack(calls[0]?.input ?? Buffer.alloc(0))
    try {
      expect(names).toContain(`${basename(folder)}/a.txt`)
      expect(readFileSync(join(dir, basename(folder), 'a.txt'), 'utf8')).toBe('a')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('sends the folder a link points at, not the link alone', async () => {
    const root = mkdtempSync(join(tmpdir(), 'antumi-link-'))
    try {
      const target = join(root, 'target')
      mkdirSync(target)
      writeFileSync(join(target, 'a.txt'), 'in target')
      const link = join(root, 'link')
      // A junction on Windows needs an absolute target; POSIX gets the relative link from the report.
      symlinkSync(process.platform === 'win32' ? target : 'target', link, process.platform === 'win32' ? 'junction' : 'dir')
      const { host, calls } = server(() => ({ code: 0 }))
      const put = await putOnServer(host, 'box', '/home/dev', link)
      expect(put).toMatchObject({ kind: 'ok', path: expect.stringMatching(/^\/home\/dev\/\.antumi-lite\/drops\/[0-9a-f-]{36}\/target$/) })
      if (put.kind !== 'ok') throw new Error('expected the linked folder to be put')
      const { dir, names } = unpack(calls[0]?.input ?? Buffer.alloc(0))
      try {
        // The archive is the pointed-at tree: a lone symlink entry would leave the server with no a.txt.
        expect(names).toContain('target/a.txt')
        expect(names).not.toContain('link')
        // The answered path names the folder the server unpacks, so the agent finds the files there.
        expect(basename(put.path)).toBe('target')
        expect(readFileSync(join(dir, basename(put.path), 'a.txt'), 'utf8')).toBe('in target')
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('sends folders whose names start with a dash as members, not tar options', async () => {
    for (const name of ['-x', '--exclude=a.txt']) {
      const root = mkdtempSync(join(tmpdir(), 'antumi-dash-'))
      const folder = join(root, name)
      mkdirSync(folder)
      writeFileSync(join(folder, 'a.txt'), name)
      try {
        const { host, calls } = server(() => ({ code: 0 }))
        const put = await putOnServer(host, 'box', '/home/dev', folder)
        expect(put.kind).toBe('ok')
        if (put.kind !== 'ok') throw new Error(`expected ${name} to be put`)
        expect(basename(put.path)).toBe(name)
        const { dir, names } = unpack(calls[0]?.input ?? Buffer.alloc(0))
        try {
          expect(names).toContain(`${name}/a.txt`)
          expect(readFileSync(join(dir, name, 'a.txt'), 'utf8')).toBe(name)
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    }
  })

  it('says what the server said when it fails', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'antumi-drop-'))
    const file = join(folder, 'x')
    writeFileSync(file, 'x')
    expect(await putOnServer(server(() => ({ code: 1, stderr: 'No space left on device' })).host, 'box', '/home/dev', file)).toEqual({ kind: 'failed', detail: 'No space left on device' })
  })
})

describe('remoteEditorUrl', () => {
  it('opens a file at its first line and a folder as a workspace, in each editor\'s own URL', () => {
    expect(remoteEditorUrl('vscode', 'dev@box', '/home/dev/a b.ts', true)).toBe('vscode://vscode-remote/ssh-remote+dev%40box/home/dev/a%20b.ts:1:1')
    expect(remoteEditorUrl('cursor', 'my-alias', '/home/dev/project', false)).toBe('cursor://vscode-remote/ssh-remote+my-alias/home/dev/project')
    expect(remoteEditorUrl('zed', 'dev@box', '/home/dev/project', false)).toBe('zed://ssh/dev@box/home/dev/project')
  })
})
