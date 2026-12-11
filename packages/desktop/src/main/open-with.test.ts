// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest'
import { installedApps, supportsOpenWith } from './open-with'

describe('installedApps', () => {
  const home = '/Users/me'
  const on = (...paths: string[]) => async (path: string) => paths.includes(path)

  it('finds each known app at the first bundle and folder it is in', async () => {
    const apps = await installedApps('darwin', home, on(
      '/Applications/Visual Studio Code.app',
      '/Users/me/Applications/JetBrains Toolbox/IntelliJ IDEA Ultimate.app',
      '/Applications/IntelliJ IDEA CE.app',
      '/System/Applications/Utilities/Terminal.app'
    ))
    expect(apps).toEqual([
      { id: 'vscode', name: 'VS Code', kind: 'editor', path: '/Applications/Visual Studio Code.app' },
      { id: 'idea', name: 'IntelliJ IDEA', kind: 'editor', path: '/Users/me/Applications/JetBrains Toolbox/IntelliJ IDEA Ultimate.app' },
      { id: 'terminal', name: '终端', kind: 'terminal', path: '/System/Applications/Utilities/Terminal.app' }
    ])
  })

  it('finds installed Office and Windows apps at fixed executable paths', async () => {
    const root = 'C:\\Program Files'
    const word = root + '\\Microsoft Office\\root\\Office16\\WINWORD.EXE'
    const notepad = 'C:\\Windows\\System32\\notepad.exe'
    const apps = await installedApps('win32', 'C:\\Users\\me', on(word, notepad), { ProgramFiles: root, SystemRoot: 'C:\\Windows' })
    expect(apps.map(({ id, path }) => ({ id, path }))).toEqual([{ id: 'notepad', path: notepad }, { id: 'word', path: word }])
    expect(supportsOpenWith(apps[1]!, 'C:\\a.docx')).toBe(true)
    expect(supportsOpenWith(apps[1]!, 'C:\\a.csv')).toBe(false)
    expect(supportsOpenWith(apps[0]!, 'C:\\a.docx')).toBe(false)
  })
  it('offers none on linux without a known catalog', async () => {
    expect(await installedApps('linux', home, async () => true)).toEqual([])
  })
})
