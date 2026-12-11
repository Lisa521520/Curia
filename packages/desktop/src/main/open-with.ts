// Modified for Curia; see MODIFICATIONS.md.
import { spawn, execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { dirname, posix, win32 } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

export type OpenWithKind = 'editor' | 'terminal' | 'viewer'
type KnownApp = { id: string; name: string; kind: OpenWithKind; bundles: readonly string[] }
export type InstalledApp = { id: string; name: string; kind: OpenWithKind; path: string; extensions?: readonly string[] }

// The editors and terminals a project file is opened in, under the bundle names their installers
// use. Only these can be opened from the renderer: it names one by id, never a path to run.
export const OPEN_WITH_APPS: readonly KnownApp[] = [
  { id: 'vscode', name: 'VS Code', kind: 'editor', bundles: ['Visual Studio Code.app'] },
  { id: 'cursor', name: 'Cursor', kind: 'editor', bundles: ['Cursor.app'] },
  { id: 'zed', name: 'Zed', kind: 'editor', bundles: ['Zed.app'] },
  { id: 'sublime', name: 'Sublime Text', kind: 'editor', bundles: ['Sublime Text.app'] },
  { id: 'idea', name: 'IntelliJ IDEA', kind: 'editor', bundles: ['IntelliJ IDEA.app', 'IntelliJ IDEA Ultimate.app', 'IntelliJ IDEA CE.app', 'IntelliJ IDEA Community Edition.app'] },
  { id: 'webstorm', name: 'WebStorm', kind: 'editor', bundles: ['WebStorm.app'] },
  { id: 'pycharm', name: 'PyCharm', kind: 'editor', bundles: ['PyCharm.app', 'PyCharm Professional Edition.app', 'PyCharm CE.app', 'PyCharm Community Edition.app'] },
  { id: 'goland', name: 'GoLand', kind: 'editor', bundles: ['GoLand.app'] },
  { id: 'xcode', name: 'Xcode', kind: 'editor', bundles: ['Xcode.app'] },
  { id: 'terminal', name: '终端', kind: 'terminal', bundles: ['Terminal.app'] },
  { id: 'iterm', name: 'iTerm2', kind: 'terminal', bundles: ['iTerm.app'] },
  { id: 'warp', name: 'Warp', kind: 'terminal', bundles: ['Warp.app'] },
  { id: 'ghostty', name: 'Ghostty', kind: 'terminal', bundles: ['Ghostty.app'] }
]

// Where macOS keeps applications: the system's and its utilities, the user's, and JetBrains
// Toolbox's own folder for the IDEs it installs.
export function applicationFolders(home: string): string[] {
  return ['/Applications', '/Applications/Utilities', '/System/Applications/Utilities', posix.join(home, 'Applications'), posix.join(home, 'Applications', 'JetBrains Toolbox')]
}

type WindowsApp = { id: string; name: string; kind: OpenWithKind; paths: string[]; extensions?: string[] }
const DOCUMENT_TYPES = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'pdf']
export function windowsApps(home: string, env: NodeJS.ProcessEnv = process.env): WindowsApp[] {
  const local = env.LOCALAPPDATA || win32.join(home, 'AppData', 'Local')
  const programFiles = env.ProgramFiles || 'C:\\Program Files'
  const programFiles86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
  const windows = env.SystemRoot || 'C:\\Windows'
  const office = (exe: string) => [programFiles, programFiles86].flatMap((folder) =>
    ['Microsoft Office\\root\\Office16', 'Microsoft Office\\Office16', 'Microsoft Office\\Office15'].map((place) => win32.join(folder, place, exe)))
  return [
    { id: 'vscode', name: 'VS Code', kind: 'editor', paths: [win32.join(local, 'Programs', 'Microsoft VS Code', 'Code.exe'), win32.join(programFiles, 'Microsoft VS Code', 'Code.exe')] },
    { id: 'cursor', name: 'Cursor', kind: 'editor', paths: [win32.join(local, 'Programs', 'cursor', 'Cursor.exe'), win32.join(programFiles, 'Cursor', 'Cursor.exe')] },
    { id: 'notepad', name: 'Notepad', kind: 'editor', paths: [win32.join(windows, 'System32', 'notepad.exe')] },
    { id: 'word', name: 'Word', kind: 'viewer', paths: office('WINWORD.EXE'), extensions: ['doc', 'docx', 'rtf', 'odt'] },
    { id: 'excel', name: 'Excel', kind: 'viewer', paths: office('EXCEL.EXE'), extensions: ['xls', 'xlsx', 'csv', 'tsv', 'ods'] },
    { id: 'powerpoint', name: 'PowerPoint', kind: 'viewer', paths: office('POWERPNT.EXE'), extensions: ['ppt', 'pptx', 'odp'] },
    { id: 'edge', name: 'Edge', kind: 'viewer', paths: [programFiles86, programFiles].map((folder) => win32.join(folder, 'Microsoft', 'Edge', 'Application', 'msedge.exe')), extensions: ['pdf', 'html', 'htm', 'svg', 'png', 'jpg', 'jpeg', 'gif', 'webp'] },
    { id: 'chrome', name: 'Chrome', kind: 'viewer', paths: [programFiles, programFiles86, local].map((folder) => win32.join(folder, 'Google', 'Chrome', 'Application', 'chrome.exe')), extensions: ['pdf', 'html', 'htm', 'svg', 'png', 'jpg', 'jpeg', 'gif', 'webp'] },
    { id: 'acrobat', name: 'Adobe Acrobat', kind: 'viewer', paths: [programFiles, programFiles86].flatMap((folder) => ['Acrobat DC', 'Acrobat Reader DC'].map((name) => win32.join(folder, 'Adobe', name, 'Acrobat', 'Acrobat.exe'))), extensions: ['pdf'] }
  ]
}

export function supportsOpenWith(app: Pick<InstalledApp, 'id' | 'kind' | 'extensions'>, file: string, directory = false): boolean {
  if (directory) return app.kind !== 'viewer' && app.id !== 'notepad'
  const ext = /\.([^./\\]+)$/.exec(file)?.[1]?.toLowerCase() ?? ''
  if (app.extensions) return app.extensions.includes(ext)
  return app.id !== 'notepad' || !DOCUMENT_TYPES.includes(ext)
}

// The known apps installed here, each at the first place one of its bundles is found. macOS only so
// far: Windows also discovers installed editors and file-type-specific viewers.
export async function installedApps(platform: NodeJS.Platform, home: string, exists: (path: string) => Promise<boolean>, env: NodeJS.ProcessEnv = process.env): Promise<InstalledApp[]> {
  if (platform === 'win32') {
    const found: InstalledApp[] = []
    for (const { paths, ...app } of windowsApps(home, env)) {
      for (const path of paths) {
        if (await exists(path)) { found.push({ ...app, path }); break }
      }
    }
    return found
  }
  if (platform !== 'darwin') return []
  const found: InstalledApp[] = []
  for (const app of OPEN_WITH_APPS) {
    const places = app.bundles.flatMap((bundle) => applicationFolders(home).map((folder) => posix.join(folder, bundle)))
    for (const path of places) {
      if (await exists(path)) {
        found.push({ id: app.id, name: app.name, kind: app.kind, path })
        break
      }
    }
  }
  return found
}

// A terminal opens in the file's folder; an editor opens the file itself.
export async function openWith(app: InstalledApp, file: string): Promise<void> {
  const info = await stat(file)
  if ((!info.isFile() && !info.isDirectory()) || !supportsOpenWith(app, file, info.isDirectory())) throw new Error('Unsupported file type')
  const target = app.kind === 'terminal' && info.isFile() ? dirname(file) : file
  if (process.platform === 'win32') {
    // The executable is a discovered fixed app, not user input. Spawn without a shell and
    // acknowledge startup rather than blocking on the lifetime of Word, Excel, etc.
    await new Promise<void>((resolve, reject) => {
      const child = spawn(app.path, [target], { detached: true, stdio: 'ignore', shell: false })
      child.once('error', reject)
      child.once('spawn', () => { child.unref(); resolve() })
    })
  } else await run('open', ['-a', app.path, target])
}
