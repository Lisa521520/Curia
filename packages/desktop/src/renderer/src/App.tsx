// Modified for Curia; see MODIFICATIONS.md.
import { AgentsView } from './components/AgentProfiles'
import { t, useLocale } from './i18n'
import { useEffect, useState } from 'react'
import { conversationDraftKey, selectTask, setSettingsOpen, useCore, useSplitPanes } from './core-store'
import { showsHomeDraft } from './conversation-page'
import { NewTaskDialog } from './components/NewTaskDialog'
import { SettingsPage } from './components/SettingsPage'
import { HistoryConsent, LegacyHistoryNotice } from './components/HistoryConsent'
import { ProjectTrustDialog } from './components/ProjectTrustDialog'
import { TaskDetail } from './components/TaskDetail'
import { TaskBoard } from './components/TaskBoard'
import { TaskChat } from './components/TaskChat'
import { ConversationList } from './components/ConversationList'
import { Sidebar } from './components/Sidebar'
import { SidebarNavigation } from './components/SidebarNavigation'
import { TitleBar } from './components/TitleBar'
import { compactTitleBar } from './desktop-bridge'
import { COLLAPSED_NAVIGATION_WIDTH } from './sidebar-width'
import { ConversationView } from './components/ConversationView'
import { ConversationSplit } from './components/ConversationSplit'
import { ConversationDraft } from './components/ConversationDraft'
import { EnvironmentNotice } from './components/EnvironmentNotice'
import { BackendLocationNotice } from './components/BackendLocationNotice'
import { StatusBar } from './components/StatusBar'
import { UtilityPanelDock } from './components/UtilityPanelDock'
import type { UtilityPanelKind } from './utility-panel-order'
import { SearchPalette } from './components/SearchPalette'
import { WorktreeManager } from './components/WorktreeManager'
import { DiscussionView } from './components/DiscussionView'
import { DiscussionDraft } from './components/DiscussionDraft'
import { SetupGuide } from './components/SetupGuide'
import { useFirstRunSetup } from './setup-controller'
import { WindowBrand } from './components/WindowBrand'
import { ErrorToast } from './components/ErrorToast'
import { TaskLaunchDialog } from './components/TaskLaunchDialog'
import { usePreferences } from './preferences'
import { usePortPolling } from './port-state'
import { useMaintenancePolling } from './maintenance-updates'
import { useBackendLocationFeed } from './backend-location-state'
import { recordingPanelShortcut, usePanelShortcuts } from './panel-shortcuts'
import { useExternalSessionsWhen } from './external-sessions'
import { useOccludesBrowser } from './browser-occlusion'

// Esc goes from a task back to the board, unless it is meant for what has the focus:
// typing (the composer interrupts the agent with it), a terminal, or a menu or dialog, which close first.
function leavesTask(event: KeyboardEvent): boolean {
  const s = useCore.getState()
  if (event.defaultPrevented || s.section !== 'tasks' || s.selectedId === null) return false
  if (s.settingsOpen || s.newTaskOpen || s.taskLaunchId || s.worktreesOpen) return false
  const typing = event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"], .xterm, [role="menu"], dialog')
  return !typing && !document.querySelector('dialog[open]')
}

export function App() {
  usePanelShortcuts()
  useLocale((state) => state.locale)
  // projectName reads them outside React, as t reads the language.
  usePreferences((state) => state.projectNames)
  usePortPolling()
  useMaintenancePolling()
  useBackendLocationFeed()
  // Buffer the history list in the background so the draft page and Settings open it instantly.
  useExternalSessionsWhen(true)
  const selectedId = useCore((s) => s.selectedId)
  const section = useCore((s) => s.section)
  const selectedConversationId = useCore((s) => s.selectedConversationId)
  const splitPanes = useSplitPanes()
  const conversationDraft = useCore((s) => s.conversationDraft)
  const conversationDraftFrom = useCore((s) => s.conversationDraftFrom)
  const draftProfileId = useCore((s) => s.draftProfileId)
  const selectedDiscussionId = useCore((s) => s.selectedDiscussionId)
  const draftMode = useCore((s) => s.conversationDraftMode)
  const homeDraft = useCore(showsHomeDraft)
  const discussionDraftFrom = useCore((s) => s.discussionDraftFrom)
  const view = useCore((s) => s.view)
  const error = useCore((s) => s.error)
  const newTaskOpen = useCore((s) => s.newTaskOpen)
  const taskLaunchId = useCore((s) => s.taskLaunchId)
  const errorToast = Boolean(error && !newTaskOpen && !taskLaunchId)
  useOccludesBrowser(errorToast)
  const settingsOpen = useCore((s) => s.settingsOpen)
  const [settingsVisited, setSettingsVisited] = useState(settingsOpen)
  useEffect(() => { if (settingsOpen) setSettingsVisited(true) }, [settingsOpen])
  const gitPanelOpen = useCore((s) => s.gitPanelOpen)
  const gitMaximized = useCore((s) => s.gitMaximized)
  const worktreesOpen = useCore((s) => s.worktreesOpen)
  useFirstRunSetup()
  const terminalPanelOpen = useCore((s) => s.terminalPanelOpen)
  const terminalMaximized = useCore((s) => s.terminalMaximized)
  const browserPanelOpen = useCore((s) => s.browserPanelOpen)
  const browserMaximized = useCore((s) => s.browserMaximized)
  const portsPanelOpen = useCore((s) => s.portsPanelOpen)
  const portsMaximized = useCore((s) => s.portsMaximized)
  const filesPanelOpen = useCore((s) => s.filesPanelOpen)
  const filesMaximized = useCore((s) => s.filesMaximized)
  const search = useCore((s) => s.search)
  const utilityPanelOrder = useCore((s) => s.utilityPanelOrder)
  const maximizedUtility = browserPanelOpen && browserMaximized
    ? 'browser'
    : terminalPanelOpen && terminalMaximized
      ? 'terminal'
      : portsPanelOpen && portsMaximized
        ? 'ports'
        : filesPanelOpen && filesMaximized
          ? 'files'
          : gitPanelOpen && gitMaximized
            ? 'git'
            : undefined

  // Leave the old workspace underneath the expanding dock until it reaches the window edge.
  // Restoring brings that workspace back before the dock moves, without remounting a conversation.
  const [settledMaximizedUtility, setSettledMaximizedUtility] = useState<UtilityPanelKind | undefined>(maximizedUtility)
  const layoutMaximizedUtility = settledMaximizedUtility === maximizedUtility ? maximizedUtility : undefined

  // Expanding the navigation changes its width only; keep the same window frame and toolbar.
  // Settings live inside the same frame: the toolbar, brand and icon rail stay, the page is a pane.
  const framed = settingsOpen || !layoutMaximizedUtility
  useEffect(() => { compactTitleBar(framed) }, [framed])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat || recordingPanelShortcut()) return
      const target = event.target instanceof Element ? event.target : null
      // Fields on the settings page do not consume Escape (the search box is empty or a native
      // search input clears only its text); Escape there should still leave settings. Menus and
      // dialogs inside settings keep their own Escape layer.
      const settingsField = target !== null && target.closest('.settings') !== null && target.closest('[role="menu"], dialog') === null
      const typing = target !== null && !settingsField && target.closest('input, textarea, select, [contenteditable="true"], .xterm, [role="menu"], dialog') !== null
      if (event.key === 'Escape' && useCore.getState().settingsOpen && !useCore.getState().newTaskOpen && !document.querySelector('dialog[open]') && !typing) {
        setSettingsOpen(false)
      } else if (event.key === 'Escape' && leavesTask(event)) {
        selectTask(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Files dragged anywhere but a drop target are swallowed here rather than opened by the window.
  useEffect(() => {
    const swallow = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) {
        event.preventDefault()
      }
    }
    window.addEventListener('dragover', swallow)
    window.addEventListener('drop', swallow)
    return () => {
      window.removeEventListener('dragover', swallow)
      window.removeEventListener('drop', swallow)
    }
  }, [])

  return (
    <div className="app" data-framed={framed || undefined} style={{ '--sidebar-navigation-width': `${COLLAPSED_NAVIGATION_WIDTH}px` }}>
      {(settingsOpen || settingsVisited) && (
        <main className="workspace" data-settings-hidden={!settingsOpen || undefined} inert={!settingsOpen || undefined}>
          <aside className="sidebar" data-rail-only="true" data-menu-collapsed="true">
            <SidebarNavigation />
          </aside>
          <SettingsPage />
        </main>
      )}
      <main className="workspace utility-workspace" data-utility-maximized={layoutMaximizedUtility} data-settings-hidden={settingsOpen || undefined} inert={settingsOpen || undefined}>
        <Sidebar>
          <EnvironmentNotice />
          <BackendLocationNotice />
          <LegacyHistoryNotice />
          <ConversationList />
        </Sidebar>
        {worktreesOpen ? (
          <WorktreeManager />
        ) : section === 'squads' ? (
          <AgentsView />
        ) : section === 'discussions' ? (
          selectedDiscussionId ? <DiscussionView key={selectedDiscussionId} id={selectedDiscussionId} /> :
            <section className="detail-empty"><div className="detail-empty-body">{t('App.chooseOrCreateAGroupChat')}</div></section>
        ) : section === 'conversations' ? (
          splitPanes && selectedConversationId ? <ConversationSplit panes={splitPanes} active={selectedConversationId} /> :
          selectedConversationId ? <ConversationView key={selectedConversationId} id={selectedConversationId} /> :
            conversationDraft && draftMode === 'group' ? <DiscussionDraft key={discussionDraftFrom?.discussion.id ?? 'blank'} from={discussionDraftFrom?.discussion ?? null} /> :
            <ConversationDraft key={homeDraft ? 'home' : conversationDraftKey(draftProfileId, conversationDraftFrom)} home={homeDraft} />
        ) : selectedId && view === 'chat' ? (
          <TaskChat key={selectedId} taskId={selectedId} />
        ) : selectedId ? (
          <TaskDetail key={selectedId} taskId={selectedId} />
        ) : (
          <TaskBoard />
        )}
        <UtilityPanelDock
          open={{ browser: browserPanelOpen, terminal: terminalPanelOpen, ports: portsPanelOpen, files: filesPanelOpen, git: gitPanelOpen }}
          maximized={maximizedUtility}
          order={utilityPanelOrder}
          onMaximizeSettled={setSettledMaximizedUtility}
        />
      </main>
      <SetupGuide />
      {/* After the workspace: where drag regions overlap, the later one wins, and the sidebar and
          pane headers under it are drag regions. */}
      {framed && <TitleBar />}
      {framed && <WindowBrand />}
      <StatusBar panelsInTitleBar={framed} />
      {search && <SearchPalette initial={search} allowSessionImport />}
      {newTaskOpen && <NewTaskDialog />}
      {taskLaunchId && <TaskLaunchDialog key={taskLaunchId} taskId={taskLaunchId} />}
      <ProjectTrustDialog />
      <HistoryConsent />
      {errorToast && error && <ErrorToast message={error} />}
    </div>
  )
}
