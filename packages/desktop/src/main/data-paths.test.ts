import { describe, expect, it } from 'vitest'
import { curiaDataPaths } from './data-paths'

describe('Curia data paths', () => {
  const appData = 'C:\\Users\\example\\AppData\\Roaming'
  const home = 'C:\\Users\\example'
  const paths = (env: NodeJS.ProcessEnv) => curiaDataPaths(env, appData, home, 'win32')

  it('preserves the existing ordinary Windows installation and explicit core/DSH homes', () => {
    expect(paths({})).toEqual({ userData: `${appData}\\Antumi Lite`, antumiHome: `${home}\\.antumi-lite` })
    expect(paths({ ANTUMI_HOME: 'D:\\configured-core', DSH_HOME: 'D:\\configured-dsh' })).toEqual({
      userData: `${appData}\\Antumi Lite`, antumiHome: 'D:\\configured-core', dshHome: 'D:\\configured-dsh'
    })
  })

  it('creates independent core and DSH locations by default for an alternate Chromium profile', () => {
    expect(paths({ CURIA_USER_DATA: 'D:\\qa\\user-data' })).toEqual({
      userData: 'D:\\qa\\user-data', antumiHome: 'D:\\qa\\user-data\\core-home', dshHome: 'D:\\qa\\user-data\\dsh-home'
    })
    expect(paths({ CURIA_USER_DATA: 'D:\\qa\\user-data', ANTUMI_HOME: 'D:\\qa\\core', DSH_HOME: 'D:\\qa\\dsh' })).toEqual({
      userData: 'D:\\qa\\user-data', antumiHome: 'D:\\qa\\core', dshHome: 'D:\\qa\\dsh'
    })
  })

  it('rejects missing, relative and ambiguous rooted override values instead of falling back to ordinary data', () => {
    for (const value of ['', ' ', 'qa', 'C:relative', '\\rooted']) {
      expect(() => paths({ CURIA_USER_DATA: value })).toThrow('absolute profile path')
    }
    expect(() => paths({ CURIA_USER_DATA: 'D:\\qa', ANTUMI_HOME: 'relative' })).toThrow('ANTUMI_HOME')
    expect(() => paths({ CURIA_USER_DATA: 'D:\\qa', DSH_HOME: '' })).toThrow('DSH_HOME')
  })

  it('rejects overlapping ordinary paths, even when the Windows case or trailing path differs', () => {
    expect(() => paths({ CURIA_USER_DATA: `${appData}\\ANTUMI LITE\\test` })).toThrow('ordinary')
    expect(() => paths({ CURIA_USER_DATA: home })).toThrow('ordinary')
    expect(() => paths({ CURIA_USER_DATA: 'D:\\qa', ANTUMI_HOME: `${home}\\.ANTUMI-LITE` })).toThrow('ordinary')
    expect(() => paths({ CURIA_USER_DATA: 'D:\\qa', DSH_HOME: `${home}\\.dsh\\profiles` })).toThrow('ordinary')
    expect(() => paths({ CURIA_USER_DATA: 'D:\\qa', ANTUMI_HOME: 'D:\\other', DSH_HOME: 'D:\\other\\dsh' })).toThrow('distinct')
  })
})
