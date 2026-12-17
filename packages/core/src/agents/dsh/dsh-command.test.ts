// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest'
import { DSH_CONFIG_ENV, DSH_PROVIDER_KEY_ENV } from '@antumi/protocol'
import type { AgentLaunch } from '../agent-adapter'
import type { ProviderLaunch } from '../../provider-launch'
import { dshCommand, dshProvider, dshProviderModels, dshRuntimeConfig, personalDshProviders, DSH_PROVIDER_ENV } from './dsh-command'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { dshInstallation } from './dsh-cli'

const launch: AgentLaunch = { providerSessionId: null, resume: false, handoffPath: null, extraProjects: ['/extra'] }
const provider: ProviderLaunch = {
  headers: {},
  providerId: 'test', apiKey: 'secret-test-key',
  endpoint: { wire: 'openai-chat', baseUrl: 'https://provider.example/v1/', anthropic: null },
  defaultModel: 'model', smallModel: 'model',
  models: [{ id: 'model', label: 'Test model', contextWindow: 32000, maxOutput: 4096, efforts: ['high', 'turbo'] }]
}

describe('DSH launch configuration', () => {
  it('keeps the provider key out of argv and configuration, with stable opaque model ids', () => {
    const command = dshCommand({ ...launch, provider })
    expect(command.args).toEqual(['--profile', 'antumi-lite'])
    expect(command.env?.[DSH_PROVIDER_KEY_ENV]).toBe(provider.apiKey)
    expect(command.env?.[DSH_CONFIG_ENV]).not.toContain(provider.apiKey)
    expect(command.env?.[DSH_PROVIDER_ENV]).not.toContain(provider.apiKey)
    expect(JSON.stringify(command.args)).not.toContain(provider.apiKey)
    expect(dshProviderModels(provider)).toEqual([{ id: '["antumi-test","model"]', label: 'Test model', description: null, efforts: ['high'], isDefault: true }])
    expect(dshProvider(provider)).toMatchObject({ 'antumi-test': { api: 'openai-completions', apiKeyEnv: DSH_PROVIDER_KEY_ENV, models: [{ reasoningEfforts: { high: 'high' } }] } })
  })

  it('selects the DSH adapter and endpoint for all three provider wires', () => {
    expect(dshProvider(provider)).toMatchObject({ 'antumi-test': { baseURL: 'https://provider.example/v1', api: 'openai-completions' } })
    expect(dshProvider({ ...provider, endpoint: { ...provider.endpoint, wire: 'openai-responses' } })).toMatchObject({ 'antumi-test': { api: 'openai-responses' } })
    const anthropic = dshProvider({ ...provider, endpoint: { wire: 'anthropic', baseUrl: 'https://provider.example/v1', anthropic: { baseUrl: 'https://provider.example/v1', auth: 'auth_token', env: {} } } })
    expect(anthropic).toMatchObject({ 'antumi-test': { api: 'anthropic-messages', baseURL: 'https://provider.example', headers: { authorization: 'Bearer ${ANTUMI_MODEL_PROVIDER_KEY}' } } })
    expect(JSON.stringify(anthropic)).not.toContain(provider.apiKey)
  })

  it('locks planning and read-only stages and gives the knowledge base only its configured access', () => {
    expect(dshRuntimeConfig({ ...launch, planOnly: { dirs: ['/project', '/extra'] }, allowBypass: true, preferred: { permissionMode: 'bypass' } })).toMatchObject({ mode: 'plan', lock: 'plan', allowBypass: false, noEdit: ['/project', '/extra'] })
    expect(dshRuntimeConfig({ ...launch, readOnly: { dirs: ['/project'] }, preferred: { permissionMode: 'acceptEdits' } })).toMatchObject({ mode: 'readOnly', lock: 'readOnly' })
    expect(dshRuntimeConfig({ ...launch, knowledgeBase: { path: '/vault', write: false } })).toMatchObject({ workDirs: ['/extra'], noEdit: ['/vault'] })
    expect(dshRuntimeConfig({ ...launch, knowledgeBase: { path: '/vault', write: true } })).toMatchObject({ workDirs: ['/extra', '/vault'], noEdit: [] })
  })

  it('keeps the user’s own DSH providers beside Curia’s when Curia supplies one', () => {
    const command = dshCommand({ ...launch, provider }, { 'moonshotai-cn': { apiKeyEnv: 'MOONSHOT_API_KEY' }, 'antumi-test': { displayName: 'theirs, replaced' } })
    const providers = JSON.parse(String(command.env?.[DSH_PROVIDER_ENV]))
    expect(providers['moonshotai-cn']).toEqual({ apiKeyEnv: 'MOONSHOT_API_KEY' })
    expect(providers['antumi-test']).toMatchObject({ apiKeyEnv: DSH_PROVIDER_KEY_ENV, api: 'openai-completions' })
    expect(Object.keys(providers)).toEqual(['moonshotai-cn', 'antumi-test'])
  })

  it('reads only the llm-pi-ai providers from the user’s desktop patch, ignoring its !!js tags', async () => {
    const home = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-providers-'))
    try {
      await mkdir(path.join(home, 'profiles', 'desktop'), { recursive: true })
      await writeFile(path.join(home, 'profiles', 'desktop', 'cordis.patch.yml'), [
        '- id: ui-theme', '  config: { preference: light }',
        '- id: llm-pi-ai', '  config:', '    providers:', '      moonshotai-cn:', '        apiKeyEnv: MOONSHOT_API_KEY',
        '- id: preset-cordis', '  config:', '    plugins:', '      - disabled: !!js process.platform === \'win32\''
      ].join('\n'))
      expect(personalDshProviders(home)).toEqual({ 'moonshotai-cn': { apiKeyEnv: 'MOONSHOT_API_KEY' } })
      expect(personalDshProviders(path.join(home, 'nowhere'))).toEqual({})
    } finally { await rm(home, { recursive: true, force: true }) }
  })

  it('installs the default npm release on each supported host platform', () => {
    expect(dshInstallation('win32')).toMatchObject({ agent: 'dsh', shell: 'powershell', command: 'npm install -g @deepseek-ai/dsh' })
    expect(dshInstallation('linux')?.shell).toBe('bash')
    expect(dshInstallation('freebsd')).toBeNull()
  })
})
