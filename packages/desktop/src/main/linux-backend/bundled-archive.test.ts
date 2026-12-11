import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bundledLinuxBackend } from './bundled-archive'

let folder: string
const manifest = { product: 'Curia', arch: 'x64', file: 'backend-linux-x64.tar.gz', sha256: 'a'.repeat(64), size: 3 }

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'curia-linux-bundle-test-'))
  await writeFile(join(folder, manifest.file), 'tar')
})
afterEach(async () => { await rm(folder, { recursive: true, force: true }) })

function record(overrides = {}) {
  return writeFile(join(folder, 'backend-linux-x64.json'), JSON.stringify({ ...manifest, ...overrides }))
}

describe('bundled Linux backend availability', () => {
  it('only offers a present, matching Curia archive', async () => {
    await record()
    expect(await bundledLinuxBackend(folder, 'x64', '')).toEqual({ file: join(folder, manifest.file), sha256: manifest.sha256 })
    expect(await bundledLinuxBackend(folder, 'arm64', '')).toBeNull()
  })
  it('rejects incorrect package brands, architectures, paths and file sizes', async () => {
    for (const overrides of [{ product: 'Antumi' }, { arch: 'arm64' }, { file: '../backend.tar.gz' }, { size: 4 }]) {
      await record(overrides)
      expect(await bundledLinuxBackend(folder, 'x64', '')).toBeNull()
    }
    await record()
    await rm(join(folder, manifest.file))
    expect(await bundledLinuxBackend(folder, 'x64', '')).toBeNull()
  })
})
