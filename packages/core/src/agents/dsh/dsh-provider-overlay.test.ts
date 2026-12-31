// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest'
import { parse as parseYaml } from 'yaml'
import { DSH_PROVIDER_KEY_ENV } from '@antumi/protocol'
import type { AgentLaunch } from '../agent-adapter'
import type { ProviderLaunch } from '../../provider-launch'
import { dshCommand, dshProviderName, DSH_PROVIDER_ENV } from './dsh-command'
import { dshOverlay, dshProviderOverlayScript } from './dsh-cli'

const launch: AgentLaunch = { providerSessionId: null, resume: false, handoffPath: null, extraProjects: [] }
const personal = {
  'personal-gateway': {
    displayName: 'Personal gateway', apiKeyEnv: 'PERSONAL_GATEWAY_KEY',
    baseURL: 'https://personal.example/v1', api: 'openai-completions',
    headers: { authorization: 'Bearer personal-secret', Authorization: 'Basic dXNlcjpwYXNz' },
    models: [{ id: 'personal-model' }]
  },
  'moonshotai-cn': { apiKeyEnv: 'MOONSHOT_API_KEY' }
}
const curiaProvider: ProviderLaunch = {
  headers: {}, providerId: 'test', apiKey: 'curia-secret-key',
  endpoint: { wire: 'anthropic', baseUrl: 'https://curia.example/v1', anthropic: { baseUrl: 'https://curia.example/v1', auth: 'auth_token', env: {} } },
  defaultModel: 'model', smallModel: 'model',
  models: [{ id: 'model', label: 'Model', contextWindow: 32000, maxOutput: 4096, efforts: ['high'] }]
}
const PLACEHOLDER = `Bearer \${${DSH_PROVIDER_KEY_ENV}}`

type OverlayProviders = Record<string, { apiKeyEnv?: string; headers?: Record<string, string>; [key: string]: unknown } | null>

// What DSH does when it loads a `!!js` overlay: evaluate the expression against process.env.
function runOverlay(antumiProvider: string | null, env: NodeJS.ProcessEnv): OverlayProviders {
  const script = dshProviderOverlayScript(antumiProvider)
  return new Function('process', `return ${script}`)({ env })
}

describe('the llm-pi-ai provider overlay', () => {
  it('expands Curia’s bearer placeholder and leaves personal providers’ own Authorization untouched', () => {
    const command = dshCommand({ ...launch, provider: curiaProvider }, personal)
    const providers = runOverlay(dshProviderName('test'), command.env ?? {})
    expect(providers['antumi-test']).toMatchObject({ apiKeyEnv: DSH_PROVIDER_KEY_ENV, headers: { authorization: 'Bearer curia-secret-key' } })
    expect(providers['personal-gateway']).toEqual(personal['personal-gateway'])
    expect(providers['moonshotai-cn']).toEqual(personal['moonshotai-cn'])
    // The Curia key is never written into any personal provider, under any header name.
    expect(JSON.stringify(providers['personal-gateway'])).not.toContain('curia-secret-key')
    expect(JSON.stringify(providers['moonshotai-cn'])).not.toContain('curia-secret-key')
  })

  it('matches the authorization header name case-insensitively for Curia’s provider', () => {
    const providers = runOverlay(dshProviderName('test'), {
      [DSH_PROVIDER_ENV]: JSON.stringify({
        [dshProviderName('test')]: { apiKeyEnv: DSH_PROVIDER_KEY_ENV, headers: { Authorization: PLACEHOLDER, 'x-api-key': 'keep-me' } },
        'personal-gateway': { headers: { authorization: 'Bearer personal-secret' } }
      }),
      [DSH_PROVIDER_KEY_ENV]: 'curia-secret-key'
    })
    expect(providers['antumi-test']?.headers).toEqual({ Authorization: 'Bearer curia-secret-key', 'x-api-key': 'keep-me' })
    expect(providers['personal-gateway']?.headers).toEqual({ authorization: 'Bearer personal-secret' })
  })

  it('never touches a personal provider, even one shaped like Curia’s, when the injected id differs', () => {
    const providers = runOverlay(dshProviderName('test'), {
      [DSH_PROVIDER_ENV]: JSON.stringify({
        'personal-gateway': { apiKeyEnv: DSH_PROVIDER_KEY_ENV, headers: { authorization: PLACEHOLDER } },
        [dshProviderName('other')]: { apiKeyEnv: DSH_PROVIDER_KEY_ENV, headers: { authorization: PLACEHOLDER } },
        [dshProviderName('test')]: { apiKeyEnv: DSH_PROVIDER_KEY_ENV, headers: { authorization: PLACEHOLDER } }
      }),
      [DSH_PROVIDER_KEY_ENV]: 'curia-secret-key'
    })
    expect(providers['personal-gateway']?.headers).toEqual({ authorization: PLACEHOLDER })
    expect(providers['antumi-other']?.headers).toEqual({ authorization: PLACEHOLDER })
    expect(providers['antumi-test']?.headers).toEqual({ authorization: 'Bearer curia-secret-key' })
  })

  it('rewrites nothing when the overlay was not told which provider Curia injected', () => {
    const providers = runOverlay(null, {
      [DSH_PROVIDER_ENV]: JSON.stringify({
        [dshProviderName('test')]: { apiKeyEnv: DSH_PROVIDER_KEY_ENV, headers: { authorization: PLACEHOLDER } },
        'personal-gateway': { apiKeyEnv: DSH_PROVIDER_KEY_ENV, headers: { authorization: 'Bearer personal-secret' } }
      }),
      [DSH_PROVIDER_KEY_ENV]: 'curia-secret-key'
    })
    expect(providers['antumi-test']?.headers).toEqual({ authorization: PLACEHOLDER })
    expect(providers['personal-gateway']?.headers).toEqual({ authorization: 'Bearer personal-secret' })
  })

  it('leaves a provider without an auth header and a Curia provider without a key env alone', () => {
    const openai: ProviderLaunch = {
      ...curiaProvider,
      endpoint: { wire: 'openai-chat', baseUrl: 'https://curia.example/v1', anthropic: null }
    }
    const command = dshCommand({ ...launch, provider: openai }, personal)
    const providers = runOverlay(dshProviderName('test'), command.env ?? {})
    expect(providers['antumi-test']).not.toHaveProperty('headers')
    expect(providers['personal-gateway']).toEqual(personal['personal-gateway'])

    const noKey = runOverlay(dshProviderName('test'), {
      [DSH_PROVIDER_ENV]: JSON.stringify({
        [dshProviderName('test')]: { apiKeyEnv: DSH_PROVIDER_KEY_ENV, headers: { authorization: PLACEHOLDER } },
        'personal-gateway': { headers: { authorization: 'Bearer personal-secret' } }
      })
    })
    expect(noKey['antumi-test']?.headers).toEqual({ authorization: 'Bearer ' })
    expect(noKey['personal-gateway']?.headers).toEqual({ authorization: 'Bearer personal-secret' })
  })

  it('tolerates a missing or non-object provider map and writes the injected id into the overlay', () => {
    expect(runOverlay('antumi-test', {})).toEqual({})
    expect(runOverlay('antumi-test', { [DSH_PROVIDER_ENV]: 'null' })).toBeNull()
    expect(runOverlay('antumi-test', { [DSH_PROVIDER_ENV]: '[]' })).toEqual([])
    const overlay = dshOverlay(true, false, dshProviderName('test'))
    expect(overlay).toContain(dshProviderName('test'))
    expect(overlay).toContain('- id: llm-pi-ai')
    // The YAML double-quoted scalar DSH reads evaluates to exactly the script the tests ran.
    const line = overlay.split('\n').find((each) => each.trimStart().startsWith('providers: !!js '))!
    expect(parseYaml(line.slice(line.indexOf('!!js ') + '!!js '.length))).toBe(dshProviderOverlayScript(dshProviderName('test')))
    expect(dshOverlay(false)).not.toContain('llm-pi-ai')
  })
})
