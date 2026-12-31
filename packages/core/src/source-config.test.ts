import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SourceConfigStore, type InstanceConfig } from './source-config'

let dir: string
let file: string
let config: SourceConfigStore

const entry = (instance: string, overrides: Partial<InstanceConfig> = {}): InstanceConfig => ({
  provider: 'github', instance, enabled: true, settings: { site: `https://${instance}.test` }, ...overrides
})

const writeback = { start: { status: 'Doing' }, review: { status: '', comment: true }, done: { status: '', comment: false }, guidance: '' }

beforeEach(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'antumi-source-config-'))
  file = path.join(dir, 'sources.json')
  config = new SourceConfigStore(file)
  await config.load()
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('SourceConfigStore', () => {
  it('keeps both instances when two saves start at once', async () => {
    await Promise.all([config.save(entry('one')), config.save(entry('two'))])
    expect(config.list().map((each) => each.instance).sort()).toEqual(['one', 'two'])

    const reloaded = new SourceConfigStore(file)
    await reloaded.load()
    expect(reloaded.list().map((each) => each.instance).sort()).toEqual(['one', 'two'])
  })

  it('keeps both changes when two saves of one instance change different fields', async () => {
    await config.save(entry('default', { writeback }))
    const read = config.get('github', 'default')
    if (!read) throw new Error('the saved instance is missing')
    await Promise.all([
      config.save({ ...read, writeback: { ...writeback, guidance: 'new guidance' } }),
      config.save({ ...read, settings: { site: 'https://changed.test' } })
    ])
    const expected = {
      provider: 'github', instance: 'default', enabled: true,
      settings: { site: 'https://changed.test' }, writeback: { ...writeback, guidance: 'new guidance' }
    }
    expect(config.get('github', 'default')).toMatchObject(expected)

    const reloaded = new SourceConfigStore(file)
    await reloaded.load()
    expect(reloaded.get('github', 'default')).toMatchObject(expected)
  })

  it('still drops a settings key the edited value leaves out', async () => {
    await config.save(entry('default', { settings: { site: 'https://a.test', query: 'mine' } }))
    const read = config.get('github', 'default')
    if (!read) throw new Error('the saved instance is missing')
    await config.save({ ...read, settings: { site: 'https://a.test' } })
    expect(config.get('github', 'default')?.settings).toEqual({ site: 'https://a.test' })
  })

  it('keeps the old instance and file when a write fails, then saves again', async () => {
    await config.save(entry('kept'))
    const backup = path.join(dir, 'sources.backup.json')
    renameSync(file, backup)
    mkdirSync(file)

    await expect(config.save(entry('lost'))).rejects.toThrow()
    expect(config.list().map((each) => each.instance)).toEqual(['kept'])
    expect(JSON.parse(readFileSync(backup, 'utf8')).instances.map((each: { instance: string }) => each.instance)).toEqual(['kept'])

    // The queue carries on after a failed write, and the next save starts from the file it left.
    rmSync(file, { recursive: true, force: true })
    renameSync(backup, file)
    await config.save(entry('after'))
    const reloaded = new SourceConfigStore(file)
    await reloaded.load()
    expect(reloaded.list().map((each) => each.instance).sort()).toEqual(['after', 'kept'])
  })

  it('keeps the old fields in memory when an edit fails to write', async () => {
    await config.save(entry('default', { settings: { site: 'https://a.test' } }))
    const read = config.get('github', 'default')
    if (!read) throw new Error('the saved instance is missing')
    const backup = path.join(dir, 'sources.backup.json')
    renameSync(file, backup)
    mkdirSync(file)

    await expect(config.save({ ...read, enabled: false })).rejects.toThrow()
    expect(config.get('github', 'default')).toMatchObject({ enabled: true, settings: { site: 'https://a.test' } })

    rmSync(file, { recursive: true, force: true })
    renameSync(backup, file)
    await config.save({ ...read, enabled: false })
    expect(config.get('github', 'default')?.enabled).toBe(false)
  })
})
