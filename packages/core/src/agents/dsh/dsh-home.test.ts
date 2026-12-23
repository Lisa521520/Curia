// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { knownDshHomes, rememberDshHome } from './dsh-home'

const cli = vi.hoisted(() => ({ requireDsh: vi.fn(), resolveDshHome: vi.fn() }))
vi.mock('./dsh-cli', () => cli)

describe('known DSH homes', () => {
  const roots: string[] = []
  let root: string
  let curia: string
  let fallback: string

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-home-store-'))
    roots.push(root)
    curia = path.join(root, 'curia')
    fallback = path.join(root, 'fallback')
    vi.stubEnv('ANTUMI_HOME', curia)
    vi.stubEnv('DSH_HOME', fallback)
    cli.requireDsh.mockReset()
    cli.resolveDshHome.mockReset()
    cli.requireDsh.mockRejectedValue(new Error('no CLI'))
  })
  afterEach(async () => {
    vi.unstubAllEnvs()
    await Promise.all(roots.splice(0).map((each) => rm(each, { recursive: true, force: true })))
  })

  it('merges the current launcher, stored homes and the configured fallback', async () => {
    const oldHome = path.join(root, 'old')
    const currentHome = path.join(root, 'current')
    await rememberDshHome(oldHome)
    cli.requireDsh.mockResolvedValue('/tmp/dsh')
    cli.resolveDshHome.mockResolvedValue(currentHome)
    expect(await knownDshHomes()).toEqual([currentHome, oldHome, fallback])
  })

  it('falls back to stored and configured homes when no CLI can run', async () => {
    const oldHome = path.join(root, 'old')
    await rememberDshHome(oldHome)
    expect(await knownDshHomes()).toEqual([oldHome, fallback])
    expect(cli.resolveDshHome).not.toHaveBeenCalled()
  })

  it('rejects malformed, relative, oversized and wrong-version stores', async () => {
    await mkdir(curia, { recursive: true })
    const file = path.join(curia, 'dsh-homes.json')
    const invalid = [
      '{not json',
      JSON.stringify({ version: 2, homes: [fallback] }),
      JSON.stringify({ version: 1, homes: ['relative/home'] }),
      JSON.stringify({ version: 1, homes: Array.from({ length: 17 }, (_, index) => path.join(root, `home-${index}`)) })
    ]
    for (const contents of invalid) {
      await writeFile(file, contents)
      expect(await knownDshHomes()).toEqual([fallback])
    }
  })

  it('keeps only the sixteen most recently used absolute homes', async () => {
    await mkdir(curia, { recursive: true })
    const file = path.join(curia, 'dsh-homes.json')
    const existing = Array.from({ length: 16 }, (_, index) => path.join(root, `home-${index}`))
    await writeFile(file, JSON.stringify({ version: 1, homes: existing }))
    const current = path.join(root, 'newest')
    await rememberDshHome(current)
    const saved = JSON.parse(await readFile(file, 'utf8'))
    expect(saved.homes).toHaveLength(16)
    expect(saved.homes[0]).toBe(current)
    expect(saved.homes).not.toContain(existing.at(-1))
  })

  it('does not let a persistence failure block history or launch work', async () => {
    const blocked = path.join(root, 'not-a-directory')
    await writeFile(blocked, 'file')
    vi.stubEnv('ANTUMI_HOME', blocked)
    await expect(rememberDshHome(path.join(root, 'home'))).resolves.toBeUndefined()
    expect(await knownDshHomes()).toEqual([fallback])
  })
})
