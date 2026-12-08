import type { ResolvedFile } from '@antumi/protocol'
import { showError } from './core-store'
import { openFile, openWith, type OpenWithApp } from './desktop-bridge'
import { setPreference, usePreferences } from './preferences'

export function openWithType(file: ResolvedFile): string {
  return file.kind === 'directory' ? 'directory' : (/\.([^./\\]+)$/.exec(file.path)?.[1]?.toLowerCase() ?? 'file')
}

const DOCUMENT_TYPES = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'pdf']
export function fileOpenWithApps(apps: readonly OpenWithApp[], file: ResolvedFile): OpenWithApp[] {
  const ext = openWithType(file)
  return apps.filter((app) => file.kind === 'directory'
    ? app.kind !== 'viewer' && app.id !== 'notepad'
    : app.extensions ? app.extensions.includes(ext) : app.id !== 'notepad' || !DOCUMENT_TYPES.includes(ext))
}

export async function rememberOpenWith(file: ResolvedFile, app: OpenWithApp | null): Promise<void> {
  const error = app ? await openWith(file.path, app.id) : await openFile(file.path)
  if (error) { showError(error); return }
  setPreference('openWithByType', { ...usePreferences.getState().openWithByType, [openWithType(file)]: app?.id ?? 'default' })
}
