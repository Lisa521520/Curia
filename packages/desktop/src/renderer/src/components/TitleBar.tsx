// Modified for Curia; see MODIFICATIONS.md.
import { useRef, useState } from 'react'
import { t } from '../i18n'
import { setNewTaskOpen } from '../core-store'
import { useShortcutLabel } from '../keyboard-shortcuts'
import { useCompactToolbar } from '../toolbar-layout'
import { ContextMenu, MenuItem, type MenuPoint } from './ContextMenu'
import { newConversation } from './ConversationActions'
import { BoardIcon, ChatIcon, PlusIcon } from './icons'
import { UtilityPanelButtons } from './StatusBar'
import './window-frame.css'

// The row above the workspace: new chats and tasks, and the dock's panels.
// After the workspace and before the brand: where drag regions overlap, the later one wins.
export function TitleBar() {
  const bar = useCompactToolbar()
  return (
    <header ref={bar} className="title-bar">
      <div className="title-bar-end">
        <NewMenu />
        <span className="title-bar-divider" aria-hidden="true" />
        <UtilityPanelButtons />
      </div>
    </header>
  )
}

function NewMenu() {
  const trigger = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<MenuPoint | null>(null)
  const taskShortcut = useShortcutLabel('new-task')
  const select = (action: () => void) => { setAt(null); action() }
  return (
    <>
      <button ref={trigger} type="button" className="tool-button title-bar-new" aria-label={t('TitleBar.new')} aria-haspopup="menu" aria-expanded={at !== null}
        data-tooltip={t('TitleBar.new')}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          setAt(at ? null : { x: box.right, y: box.bottom + 4 })
        }}>
        <PlusIcon />
      </button>
      {at && <ContextMenu at={at} align="end" trigger={trigger.current} label={t('TitleBar.new')} onClose={() => setAt(null)}>
        <MenuItem icon={<ChatIcon />} label={t('ConversationList.newConversation')} onSelect={() => select(() => newConversation())} />
        <MenuItem icon={<BoardIcon />} label={t('SettingsPage.newTask')} hint={taskShortcut} onSelect={() => select(() => setNewTaskOpen(true))} />
      </ContextMenu>}
    </>
  )
}
