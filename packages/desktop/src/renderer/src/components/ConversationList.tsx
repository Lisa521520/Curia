// Modified for Curia; see MODIFICATIONS.md.
import { LayoutFoldList } from './LayoutReveal'
import { maskedCredentialTitle } from '../credential-display'
import { PullRequestChip } from './PullRequestChip'
import { livePullRequests, usePullRequests } from '../pull-requests'
import { t } from '../i18n'
import { useCallback, useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { sourceLabel, type Conversation, type Discussion, type RpcConnection, type Task } from '@antumi/protocol'
import { openBeside, openSearch, selectConversation, selectDiscussion, selectTask, useCore, useDiscussionsSupported, useProjectConfigEditSupported, useSplitPanes, type ConnectionState } from '../core-store'
import { arrangeItems, conversationItem, discussionItem, itemArchived, taskItem, type ItemGroup, type ListItem } from '../conversation-list-items'
import { useShortcutHint } from '../keyboard-shortcuts'
import { isListedConversation } from '../search-palette'
import { attentionSummaryMode } from '../attention-summaries'
import { saveTaskText } from '../unsaved-edits'
import { agentLabel, STATUS_LABEL } from '../labels'
import { StatusIcon } from './StatusIcon'
import { TaskContextMenu } from './TaskActions'
import { discussionProgress, renameDiscussion } from '../discussions'
import { DiscussionContextMenu, DiscussionMark, DiscussionMarks } from './DiscussionActions'
import { canSplit } from '../conversation-split'
import { endConversationDrag, startConversationDrag } from '../conversation-drag'
import { hasPrimaryModifier } from '../shortcut-keys'
import { conversationGlyph, conversationState, timeAgo } from '../conversation-state'
import { MAX_PROJECT_NAME, setPreference, usePreferences } from '../preferences'
import { beginHandoff, ConversationContextMenu, newConversation, newConversationInProject, renameConversation } from './ConversationActions'
import { ConversationMark } from './ConversationStatus'
import { ConversationGroupActivity } from './ConversationGroupActivity'
import { ConversationPeek, DiscussionPeek, useConversationPeek } from './ConversationPeek'
import { conversationActivity } from '../work-activity'
import { ContextMenu, MenuItem, menuPoint, type MenuPoint } from './ContextMenu'
import { AgentIcon, BoardIcon, ChevronDownIcon, FolderIcon, PencilIcon, PinIcon, PlusIcon, SearchIcon, SlidersIcon } from './icons'
import { ProjectIcon } from './ProjectIcon'
import { ProjectConfigDialog } from './ProjectConfigDialog'
import { TitleEditor } from './TitleEditor'
import { ConversationListToggle, useConversationListHidden, useSidebarCollapsing } from './ConversationListToggle'
import { projectCaption, projectName, renameProject } from '../project-names'
import { projectPlace } from '../project-remote'
import { useBackendLocation } from '../backend-location-state'

type GroupHeading = 'none' | 'project'

function groupMark(group: ItemGroup, remote = false) {
  if (group.key === 'pinned') return <PinIcon />
  return group.project ? <ProjectIcon path={group.project} remote={remote} /> : <FolderIcon />
}

// Under a project's heading, the primary project goes without saying: only the others it reaches.
export function metaProjects(paths: readonly string[], underProject: boolean): string | null {
  const names = (underProject ? paths.slice(1) : paths).map(projectCaption).filter(name => name !== null)
  return names.length ? (underProject ? '+' : '') + names.join('、') : null
}

// The compact icon rail keeps the title in aria-label, so the status the mark shows must be said
// there too; the full list gets it from the mark inside the row.
export function rowStatusText(conversation: Conversation, unseen: boolean): string {
  return conversationGlyph(conversation, unseen) === 'unseen'
    ? t('ConversationStatus.newActivity')
    : conversationState(conversation).label
}

// Waiting for the first answer: until then, an empty cache is not a confirmed empty list.
export function waitsForConnection(connection: ConnectionState | undefined): boolean {
  return connection === 'connecting' || connection === 'waiting-for-core'
}

// A task's chat is listed as its task's row only on a core that lists task summaries. Before the
// connection answers, the cached tasks and their chats are still the best account of what was there.
export function listsTaskRows(rpc: Pick<RpcConnection, 'features'> | null, connection: ConnectionState | undefined): boolean {
  return rpc ? attentionSummaryMode(rpc) === 'complete' : waitsForConnection(connection)
}

// A saved agent's name stays beside the topic, including when a source mark leads the row.
function ConversationIdentity({ profile }: { profile: Conversation['profile'] }) {
  if (!profile) return null
  return <span className="conversation-identity" title={profile.name} aria-label={`${t('ConversationPeek.agent')}: ${profile.name}`}>
    <span className="conversation-identity-name">{profile.name}</span>
  </span>
}

// The agent by its mark, which reads faster than its name and leaves room for the project; the name
// is its label and tooltip.
// Its agent and projects, then how it stands: while its agent works, what it is on; while it waits
// on the user, what it asked. `heading` is what the group it is listed under is named after, which
// the row leaves out.
function ConversationMeta({ conversation, heading = 'none' }: { conversation: Conversation; heading?: GroupHeading }) {
  const agent = agentLabel(conversation.agent)
  const activity = conversationActivity(conversation, conversation.agent)
  const label = conversationState(conversation).label
  const state = activity?.detail ?? (label === t('SquadWorkPanel.idle') ? null : label)
  const projects = metaProjects(conversation.projectPaths, heading === 'project')
  const agentMark = Boolean(conversation.profile || conversation.source)
  const afterSource = Boolean(conversation.autoInvestigationId || agentMark || projects !== null || state)
  return (
    <>
      {conversation.source && <><span className="conversation-source-info" title={sourceLabel(conversation.source)}>{sourceLabel(conversation.source)}</span>{afterSource && <span aria-hidden="true">·</span>}</>}
      {conversation.autoInvestigationId && <span className="conversation-auto-label">{t('AutoInvestigation.automatic')}</span>}
      {/* The source or a saved agent's avatar can take the main icon's place. */}
      {agentMark && <span className="conversation-agent" role="img" aria-label={agent} title={agent}><AgentIcon agent={conversation.agent} /></span>}
      {projects !== null && <><span className="conversation-projects">{projects}</span>{state && ' · '}</>}
      {state && <span className="conversation-live" data-state={activity?.state}>{state}</span>}
    </>
  )
}

// A task's row carries the board's icon, as the sidebar's 任务 entry has it, in the same status ring
// as a conversation's mark; the task's own status is the pill in the meta line.
function TaskMark({ task, conversation }: { task: Task; conversation: Conversation }) {
  const unseen = useCore((s) => Boolean(s.unseen[conversation.id]))
  const glyph = conversationGlyph(conversation, unseen)
  const state = conversationState(conversation)
  const label = glyph === 'unseen' ? t('ConversationStatus.newActivity') : state.label
  return (
    <span className="agent-status-mark task-mark" data-glyph={glyph} role="img" aria-label={`${t('sidebar.tasks')} · ${STATUS_LABEL[task.status]} · ${label}`} title={`${STATUS_LABEL[task.status]} · ${state.detail ?? label}`}>
      <BoardIcon />
      {glyph !== 'idle' && <span className="agent-status-ring" aria-hidden="true" />}
    </span>
  )
}

// As a conversation's, with the task's status between the projects and how its chat stands.
function TaskMeta({ task, conversation, heading = 'none' }: { task: Task; conversation: Conversation; heading?: GroupHeading }) {
  const agent = agentLabel(conversation.agent)
  const activity = conversationActivity(conversation, conversation.agent)
  const label = conversationState(conversation).label
  const state = activity?.detail ?? (label === t('SquadWorkPanel.idle') ? null : label)
  const projects = metaProjects(task.repos.map((repo) => repo.path), heading === 'project')
  const pullRequest = livePullRequests(usePullRequests(task.id))[0]
  return (
    <>
      <span className="conversation-agent" role="img" aria-label={agent} title={agent}><AgentIcon agent={conversation.agent} /></span>
      {projects !== null && <>{projects}{' · '}</>}
      <span className="status-pill conversation-task-status" data-status={task.status}>{STATUS_LABEL[task.status]}</span>{(pullRequest || state) && ' · '}
      {pullRequest && <><PullRequestChip link={pullRequest} />{state && ' · '}</>}
      {state && <span className="conversation-live" data-state={activity?.state}>{state}</span>}
    </>
  )
}

// Its members' marks and where it stands; that it is a group chat, its status mark says.
function DiscussionMeta({ discussion, heading = 'none' }: { discussion: Discussion; heading?: GroupHeading }) {
  const projects = metaProjects(discussion.projectPaths, heading === 'project')
  return (
    <>
      <DiscussionMarks discussion={discussion} />
      {projects !== null && <>{projects}{' · '}</>}
      <span className="conversation-live">{discussionProgress(discussion)}</span>
    </>
  )
}

// The time, a minute at a time, for how long ago each row last changed.
function useMinute(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function ConversationList() {
  const listHidden = useConversationListHidden()
  // While the drawer is sliding closed, keep the expanded fields mounted so the labels and the
  // toolbar actions are clipped by the narrowing viewport instead of vanishing on the click.
  const collapsing = useSidebarCollapsing()
  const fieldsVisible = !listHidden || collapsing
  const searchHint = useShortcutHint('search', t('SearchPalette.label'))
  const newChatHint = useShortcutHint('new-chat', t('ConversationList.newConversation'))
  const backend = useBackendLocation((s) => s.state)
  const connection = useCore((s) => s.connection)
  const connected = connection === 'connected'
  const now = useMinute()
  const conversations = useCore((s) => s.conversations)
  const discussions = useCore((s) => s.discussions)
  const tasks = useCore((s) => s.tasks)
  const unseen = useCore((s) => s.unseen)
  const selected = useCore((s) => s.selectedConversationId)
  const selectedDiscussion = useCore((s) => s.selectedDiscussionId)
  const selectedTask = useCore((s) => s.selectedId)
  const panes = useSplitPanes()
  const projectConfigSupported = useProjectConfigEditSupported()
  // Opening beside the conversation in front: there has to be one, and another to put next to it.
  const splitWith = (conversation: Conversation): 'right' | 'other' | null => {
    const front = section === 'conversations' && selected ? conversations[selected] : undefined
    if (!front || front.id === conversation.id || !canSplit(front) || !canSplit(conversation) || panes?.includes(conversation.id)) return null
    return panes ? 'other' : 'right'
  }
  const section = useCore((s) => s.section)
  const discussionsSupported = useDiscussionsSupported()
  const tasksListed = useCore((s) => listsTaskRows(s.rpc, s.connection))
  const free = [
    ...Object.values(conversations).filter(isListedConversation).map(conversationItem),
    ...(discussionsSupported ? Object.values(discussions).map(discussionItem) : []),
    ...(tasksListed ? Object.values(tasks).flatMap((task) => {
      const conversation = task.conversationId ? conversations[task.conversationId] : undefined
      return conversation ? [taskItem(task, conversation)] : []
    }) : [])
  ].filter((item) => !itemArchived(item))
  const byId = new Map(free.map((item) => [item.id, item]))
  const groups = arrangeItems(free)
  const automaticGroups = groups.filter(group => group.project && projectCaption(group.project) === null)
  const savedFolds = usePreferences((p) => p.foldedConversationGroups)
  const foldKey = (key: string) => `project:${key}`
  const folded = new Set(savedFolds)
  // Older preferences used a project name, sometimes shared by more than one folder.
  if (savedFolds.length) {
    for (const group of groups) {
      if (!group.project) continue
      const legacy = foldKey(`group:${projectName(group.project)}`)
      if (legacy !== foldKey(`group:${t('ProjectPicker.noProject')}`) && savedFolds.includes(legacy)) {
        folded.delete(legacy)
        folded.add(foldKey(group.key))
      }
    }
  }
  const isFolded = (key: string) => folded.has(foldKey(key))
  const toggleFold = (key: string) => {
    const id = foldKey(key)
    if (!folded.delete(id)) folded.add(id)
    setPreference('foldedConversationGroups', [...folded])
  }
  const [menu, setMenu] = useState<{ id: string; at: MenuPoint } | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [projectMenu, setProjectMenu] = useState<{ path: string; at: MenuPoint } | null>(null)
  const closeProjectMenu = useCallback(() => setProjectMenu(null), [])
  const [renamingProject, setRenamingProject] = useState<string | null>(null)
  const [configProject, setConfigProject] = useState<string | null>(null)
  const menuItem = menu ? byId.get(menu.id) : undefined
  const { peek, rowProps } = useConversationPeek()
  const peekable = peek && !menu && !renamingId ? peek : null
  const peekedItem = peekable ? byId.get(peekable.id) : undefined
  // A task's row peeks at its chat, which is what the row's activity is about.
  const peeked = peekedItem && peekedItem.kind !== 'discussion' ? peekedItem.conversation : undefined
  const peekedDiscussion = peekedItem?.kind === 'discussion' ? peekedItem.discussion : undefined
  const openMenu = (id: string) => (event: MouseEvent<HTMLElement>) => {
    event.preventDefault()
    setMenu({ id, at: menuPoint(event) })
  }
  // ContextMenu / Shift+F10 on a focused row opens the same menu under it, as in the Git lists.
  const keyboardMenu = (id: string) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return
    event.preventDefault()
    const bounds = event.currentTarget.getBoundingClientRect()
    setMenu({ id, at: { x: bounds.left + 12, y: bounds.bottom, origin: event.currentTarget } })
  }

  // Renaming replaces the row button with an in-place input; when that input finishes, put the
  // keyboard back on the row (now showing the saved title) rather than on the page body.
  const finishRename = (id: string) => {
    setRenamingId(null)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (window.document.activeElement !== window.document.body) return
      window.document.querySelector<HTMLElement>(`#sidebar-conversations [data-conversation-id="${CSS.escape(id)}"], #sidebar-conversations [data-discussion-id="${CSS.escape(id)}"], #sidebar-conversations [data-task-id="${CSS.escape(id)}"]`)?.focus()
    }))
  }

  const finishProjectRename = (path: string) => {
    setRenamingProject(null)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (window.document.activeElement !== window.document.body) return
      window.document.querySelector<HTMLElement>(`#sidebar-conversations [data-project="${CSS.escape(path)}"] .conversation-group-fold`)?.focus()
    }))
  }

  // heading: what the group the row is listed under is named after (its primary project, its agent).
  const conversationRow = (conversation: Conversation, heading: GroupHeading) => {
    const compactLabel = `${maskedCredentialTitle(conversation.title)} · ${rowStatusText(conversation, Boolean(unseen[conversation.id]))}`
    return <li key={conversation.id}>
      {renamingId === conversation.id
        ? <div className="task-row conversation-row" data-renaming>
          <ConversationMark conversation={conversation} />
          <span className="conversation-row-title">
            <ConversationIdentity profile={conversation.profile} />
            <TitleEditor title={conversation.title} label={t('ConversationList.conversationTitle')} onSave={(title) => void renameConversation(conversation.id, title)} onDone={() => finishRename(conversation.id)} />
          </span>
          <span className="task-row-meta" data-source={Boolean(conversation.source) || undefined}><ConversationMeta conversation={conversation} heading={heading} /></span>
        </div>
        : <button
          type="button"
          className="task-row conversation-row"
          data-conversation-id={conversation.id}
          data-menu-open={menu?.id === conversation.id || undefined}
          aria-current={section === 'conversations' && selected === conversation.id}
          aria-label={listHidden ? compactLabel : undefined}
          title={maskedCredentialTitle(conversation.title)}
          draggable={canSplit(conversation)}
          {...rowProps(conversation.id)}
          onDragStart={(event) => startConversationDrag(event.dataTransfer, conversation.id)}
          onDragEnd={endConversationDrag}
          // ⌘-click opens it beside the one in front, as a link opens in a new tab.
          onClick={(event) => (hasPrimaryModifier(event) && splitWith(conversation) ? openBeside(conversation.id) : selectConversation(conversation.id))}
          onContextMenu={openMenu(conversation.id)}
          onKeyDown={keyboardMenu(conversation.id)}
        >
          <ConversationMark conversation={conversation} />
          <span className="conversation-row-title">
            <ConversationIdentity profile={conversation.profile} />
            <span className="task-row-title">{maskedCredentialTitle(conversation.title)}</span>
          </span>
          <span className="conversation-trailing">
            {panes?.includes(conversation.id)
              ? <span className="pane-chip" data-active={selected === conversation.id} aria-label={t('ConversationList.inPane', { value1: panes.indexOf(conversation.id) + 1 })}>{panes.indexOf(conversation.id) + 1}</span>
              : <span className="conversation-age">{timeAgo(conversation.updatedAt, now)}</span>}
          </span>
          <span className="task-row-meta" data-source={Boolean(conversation.source) || undefined}><ConversationMeta conversation={conversation} heading={heading} /></span>
        </button>}
    </li>
  }

  // A group chat opens its page: it is not dragged into a split, as its members' conversations are not.
  const discussionRow = (discussion: Discussion, heading: GroupHeading) => (
    <li key={discussion.id}>
      {renamingId === discussion.id
        ? <div className="task-row conversation-row" data-renaming>
          <DiscussionMark discussion={discussion} />
          <TitleEditor title={discussion.title} label={t('DiscussionView.groupChatTitle')} onSave={(title) => void renameDiscussion(discussion.id, title)} onDone={() => finishRename(discussion.id)} />
          <span className="task-row-meta"><DiscussionMeta discussion={discussion} heading={heading} /></span>
        </div>
        : <button
          type="button"
          className="task-row conversation-row"
          data-discussion-id={discussion.id}
          data-menu-open={menu?.id === discussion.id || undefined}
          aria-current={section === 'discussions' && selectedDiscussion === discussion.id}
          aria-label={listHidden ? `${maskedCredentialTitle(discussion.title)} · ${discussionProgress(discussion)}` : undefined}
          title={maskedCredentialTitle(discussion.title)}
          {...rowProps(discussion.id)}
          onClick={() => selectDiscussion(discussion.id)}
          onContextMenu={openMenu(discussion.id)}
          onKeyDown={keyboardMenu(discussion.id)}
        >
          <DiscussionMark discussion={discussion} />
          <span className="task-row-title">{maskedCredentialTitle(discussion.title)}</span>
          <span className="conversation-age">{timeAgo(discussion.updatedAt, now)}</span>
          <span className="task-row-meta"><DiscussionMeta discussion={discussion} heading={heading} /></span>
        </button>}
    </li>
  )

  // A task's row opens the task on its chat, where the task's own header and toolbar are; it is not
  // dragged into a split, as its chat cannot stand beside a conversation.
  const taskRow = (task: Task, conversation: Conversation, heading: GroupHeading) => {
    const compactLabel = `${task.title} · ${STATUS_LABEL[task.status]} · ${rowStatusText(conversation, Boolean(unseen[conversation.id]))}`
    return <li key={task.id}>
      {renamingId === task.id
        ? <div className="task-row conversation-row" data-renaming>
          <TaskMark task={task} conversation={conversation} />
          <span className="conversation-row-title">
            <TitleEditor title={task.title} label={t('NewTaskDialog.taskTitle')} onSave={(title) => saveTaskText(task.id, 'title', title)} onDone={() => finishRename(task.id)} />
          </span>
          <span className="task-row-meta"><TaskMeta task={task} conversation={conversation} heading={heading} /></span>
        </div>
        : <button
          type="button"
          className="task-row conversation-row"
          data-task-id={task.id}
          data-menu-open={menu?.id === task.id || undefined}
          aria-current={section === 'tasks' && selectedTask === task.id}
          aria-label={listHidden ? compactLabel : undefined}
          title={task.title}
          {...rowProps(task.id)}
          onClick={() => selectTask(task.id, 'chat')}
          onContextMenu={openMenu(task.id)}
          onKeyDown={keyboardMenu(task.id)}
        >
          <TaskMark task={task} conversation={conversation} />
          <span className="conversation-row-title">
            <span className="task-row-title">{task.title}</span>
          </span>
          <span className="conversation-trailing">
            <span className="conversation-age">{timeAgo(Math.max(task.updatedAt, conversation.updatedAt), now)}</span>
          </span>
          <span className="task-row-meta"><TaskMeta task={task} conversation={conversation} heading={heading} /></span>
        </button>}
    </li>
  }

  const row = (item: ListItem, heading: GroupHeading = 'none') => {
    switch (item.kind) {
      case 'conversation': return conversationRow(item.conversation, heading)
      case 'discussion': return discussionRow(item.discussion, heading)
      case 'task': return taskRow(item.task, item.conversation, heading)
    }
  }

  const awaitingConnection = waitsForConnection(connection)

  return (
    <nav className="conversation-list" data-icon-list={listHidden || undefined} aria-label={t('ConversationList.conversations')}>
      <header className="task-list-header conversation-list-toolbar">
        <ConversationListToggle shown={!listHidden} />
        {fieldsVisible && <div className="conversation-list-actions">
          <button type="button" className="icon-button sidebar-search-toggle"
            aria-label={t('ConversationList.searchConversations')} aria-haspopup="dialog" data-tooltip={searchHint}
            onClick={() => openSearch()}>
            <SearchIcon />
          </button>
          <button type="button" className="icon-button task-list-add sidebar-add"
            aria-label={t('ConversationList.newConversation')} data-tooltip={newChatHint} onClick={() => newConversation()}><PlusIcon /></button>
        </div>}
      </header>
      <div id="sidebar-conversations" className="sidebar-section-content" aria-busy={free.length === 0 && awaitingConnection ? true : undefined} onKeyDown={(event) => {
        // Rows are separate buttons; arrows move focus without opening anything, Enter still does.
        if (!(event.target instanceof HTMLButtonElement) || !event.target.matches('.conversation-row')) return
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
        const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button.conversation-row')]
        const index = rows.indexOf(event.target)
        if (index < 0 || rows.length === 0) return
        event.preventDefault()
        const next = event.key === 'Home' ? rows[0] : event.key === 'End' ? rows.at(-1) : rows[Math.max(0, Math.min(rows.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))]
        next?.focus()
      }}>
      {free.length === 0 && (awaitingConnection
        ? <p className="task-list-empty" role="status">{t(connection === 'waiting-for-core' ? 'SettingsPage.waitingForCoreToStart' : 'SettingsPage.connecting')}</p>
        : <p className="task-list-empty">{t('ConversationList.noConversationsYetClickAtTheTopRight')}</p>)}
      {groups.map((group) => {
          const place = group.project ? projectPlace(group.project, backend) : null
    const placeText = place ? place.kind === 'wsl' ? t('ProjectPlace.wsl', { distro: place.distro }) : t('ProjectPlace.ssh', { host: place.host }) : null
    const mark = groupMark(group, place !== null)
    const autoGroup = automaticGroups.length === 1 && automaticGroups[0] === group
    const iconOnly = (listHidden && !collapsing) || autoGroup
          return <section key={group.key} className="conversation-group" data-tree="" data-project={group.project ?? undefined} aria-label={group.label}>
            <h3 className="conversation-group-title">
              {group.project && renamingProject === group.project
                ? <TitleEditor title={projectName(group.project)} label={t('ConversationList.projectName')} maxLength={MAX_PROJECT_NAME} onSave={(name) => group.project && renameProject(group.project, name)} onDone={() => group.project && finishProjectRename(group.project)} />
                : <button
                  type="button"
                  className="conversation-group-fold"
                  aria-expanded={!isFolded(group.key)}
                  aria-label={iconOnly ? (placeText ? `${group.label} · ${placeText}` : group.label) : undefined} title={placeText ? `${group.label} · ${placeText}` : group.label}
                  onClick={() => toggleFold(group.key)}
                  onContextMenu={group.project ? (event) => {
                    event.preventDefault()
                    if (group.project) setProjectMenu({ path: group.project, at: menuPoint(event) })
                  } : undefined}
                >
                  <span className="conversation-group-mark">{mark}</span>
        {/* Kept in the DOM in every mode: the icon layout hides it in CSS, so the collapse can slide
            it under the drawer edge and the expand can bring it back like the row titles. */}
        {!autoGroup && <span className="conversation-group-label">{group.label}</span>}
        {isFolded(group.key) && <ConversationGroupActivity items={group.items} />}
        {!autoGroup && placeText && <span className="conversation-group-place">
                    <span className="conversation-group-place-text">{placeText}</span>
                    <span className="project-place-dot" data-online={connected || undefined} aria-hidden="true" />
                  </span>}
                  <ChevronDownIcon />
                </button>}
              {group.project && renamingProject !== group.project && (
                <button
                  type="button"
                  className="icon-button conversation-group-new sidebar-add"
                  aria-label={t('ConversationList.newConversationIn', { value1: group.label })}
                  title={t('ConversationList.newConversationIn', { value1: group.label })}
                  onClick={() => group.project && void newConversationInProject(group.project)}
                >
                  <PlusIcon />
                </button>
              )}
            </h3>
            <LayoutFoldList open={!isFolded(group.key)}>
              {group.items.map((item) => row(item, group.key === 'pinned' ? 'none' : 'project'))}
            </LayoutFoldList>
          </section>
        })}
      </div>
      {peekable && peeked && <ConversationPeek conversation={peeked} row={peekable.row} />}
      {peekable && peekedDiscussion && <DiscussionPeek discussion={peekedDiscussion} row={peekable.row} />}
      {projectMenu && (
        <ContextMenu at={projectMenu.at} label={t('GitInspector.actionsFor', { value1: projectName(projectMenu.path) })} onClose={closeProjectMenu}>
          <MenuItem label={t('ConversationList.renameProject')} icon={<PencilIcon />} onSelect={() => {
            closeProjectMenu()
            setPreference('sidebarHidden', false)
            setRenamingProject(projectMenu.path)
          }} />
          {projectConfigSupported && <MenuItem label={t('ProjectConfigDialog.projectConfiguration')} icon={<SlidersIcon />} onSelect={() => {
            closeProjectMenu()
            setConfigProject(projectMenu.path)
          }} />}
        </ContextMenu>
      )}
      {configProject && <ProjectConfigDialog projectPath={configProject} onClose={() => setConfigProject(null)} />}
      {menu && menuItem?.kind === 'conversation' && (
        <ConversationContextMenu
          conversation={menuItem.conversation}
          at={menu.at}
          onClose={closeMenu}
          onRename={() => { setPreference('sidebarHidden', false); setRenamingId(menuItem.id) }}
          onHandoff={() => beginHandoff(menuItem.conversation)}
          split={splitWith(menuItem.conversation)}
        />
      )}
      {menu && menuItem?.kind === 'discussion' && (
        <DiscussionContextMenu discussion={menuItem.discussion} at={menu.at} onClose={closeMenu} onRename={() => { setPreference('sidebarHidden', false); setRenamingId(menuItem.id) }} />
      )}
      {menu && menuItem?.kind === 'task' && (
        <TaskContextMenu task={menuItem.task} chat={menuItem.conversation} at={menu.at} onClose={closeMenu} onRename={() => { setPreference('sidebarHidden', false); setRenamingId(menuItem.id) }} />
      )}
    </nav>
  )
}
