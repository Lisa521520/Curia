// Modified for Curia; see MODIFICATIONS.md.
import { t } from './i18n'
import { perform, useCore } from './core-store'
import { canPickFolder, pickFolder } from './desktop-bridge'
import { revealFilesFolder } from './file-actions'

// Keep the current chat and any unsent input. A cancelled picker or a change of
// backend while it is open must never attach a folder to another session.
export function chooseSearchFolder(): boolean {
  const owner = useCore.getState().rpc
  if (!owner?.features.includes('project-files') || !canPickFolder()) return false
  void perform(async () => {
    const folder = await pickFolder(undefined, t('SearchPalette.openFolder'))
    if (folder && useCore.getState().rpc === owner) revealFilesFolder({ roots: [folder], conversationId: null }, folder)
  })
  return true
}
