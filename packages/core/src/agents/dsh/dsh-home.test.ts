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
    vi.useRealTimers()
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

  it('probes once for repeated calls in the same environment', async () => {
    const current = path.join(root, 'current')
    cli.requireDsh.mockResolvedValue('/tmp/dsh')
    cli.resolveDshHome.mockResolvedValue(current)
    const first = await knownDshHomes()
    const second = await knownDshHomes()
    expect(first).toEqual([current, fallback])
    expect(second).toEqual(first)
    expect(cli.requireDsh).toHaveBeenCalledTimes(1)
    expect(cli.resolveDshHome).toHaveBeenCalledTimes(1)
  })

  it('probes again and picks up a new home once the current home expires', async () => {
    const current = path.join(root, 'current')
    const next = path.join(root, 'next')
    const start = Date.UTC(2026, 0, 1)
    cli.requireDsh.mockResolvedValue('/tmp/dsh')
    cli.resolveDshHome.mockResolvedValueOnce(current).mockResolvedValueOnce(next)
    vi.useFakeTimers({ now: start, toFake: ['Date'] })
    expect(await knownDshHomes()).toEqual([current, fallback])
    vi.setSystemTime(start + 30_000)
    expect(await knownDshHomes()).toEqual([next, fallback])
    expect(cli.requireDsh).toHaveBeenCalledTimes(2)
    expect(cli.resolveDshHome).toHaveBeenCalledTimes(2)
  })

  it('probes again when DSH_HOME or PATH changes', async () => {
    const first = path.join(root, 'first')
    const second = path.join(root, 'second')
    const third = path.join(root, 'third')
    const otherFallback = path.join(root, 'other-fallback')
    cli.requireDsh.mockResolvedValue('/tmp/dsh')
    cli.resolveDshHome.mockResolvedValueOnce(first).mockResolvedValueOnce(second).mockResolvedValueOnce(third)
    expect(await knownDshHomes()).toEqual([first, fallback])
    vi.stubEnv('DSH_HOME', otherFallback)
    expect(await knownDshHomes()).toEqual([second, otherFallback])
    vi.stubEnv('PATH', path.join(root, 'other-bin'))
    expect(await knownDshHomes()).toEqual([third, otherFallback])
    expect(cli.requireDsh).toHaveBeenCalledTimes(3)
    expect(cli.resolveDshHome).toHaveBeenCalledTimes(3)
  })

  it('shows a newly remembered home without probing again', async () => {
    const current = path.join(root, 'current')
    const remembered = path.join(root, 'remembered')
    cli.requireDsh.mockResolvedValue('/tmp/dsh')
    cli.resolveDshHome.mockResolvedValue(current)
    expect(await knownDshHomes()).toEqual([current, fallback])
    await rememberDshHome(remembered)
    expect(await knownDshHomes()).toEqual([current, remembered, fallback])
    expect(cli.requireDsh).toHaveBeenCalledTimes(1)
    expect(cli.resolveDshHome).toHaveBeenCalledTimes(1)
  })

  it('retries a failed probe after a short backoff', async () => {
    const oldHome = path.join(root, 'old')
    const recovered = path.join(root, 'recovered')
    const start = Date.UTC(2026, 0, 1)
    await rememberDshHome(oldHome)
    vi.useFakeTimers({ now: start, toFake: ['Date'] })
    expect(await knownDshHomes()).toEqual([oldHome, fallback])
    vi.setSystemTime(start + 4_000)
    expect(await knownDshHomes()).toEqual([oldHome, fallback])
    expect(cli.requireDsh).toHaveBeenCalledTimes(1)
    cli.requireDsh.mockResolvedValue('/tmp/dsh')
    cli.resolveDshHome.mockResolvedValue(recovered)
    vi.setSystemTime(start + 6_000)
    expect(await knownDshHomes()).toEqual([recovered, oldHome, fallback])
    expect(cli.requireDsh).toHaveBeenCalledTimes(2)
    expect(cli.resolveDshHome).toHaveBeenCalledTimes(1)
  })

  it('shares one probe between concurrent calls', async () => {
    const current = path.join(root, 'current')
    cli.requireDsh.mockImplementation(() => new Promise<string>((resolve) => setTimeout(() => resolve('/tmp/dsh'), 25)))
    cli.resolveDshHome.mockResolvedValue(current)
    const [first, second] = await Promise.all([knownDshHomes(), knownDshHomes()])
    expect(first).toEqual([current, fallback])
    expect(second).toEqual(first)
    expect(cli.requireDsh).toHaveBeenCalledTimes(1)
    expect(cli.resolveDshHome).toHaveBeenCalledTimes(1)
  })
})
