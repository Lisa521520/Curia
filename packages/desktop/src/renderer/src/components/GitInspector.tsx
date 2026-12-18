import { t } from '../i18n'
import { useState } from 'react'
import type { ProjectHead } from '@antumi/protocol'
import { useCore } from '../core-store'
import { BranchStatusDetails, type BranchTarget } from './BranchStatus'
import { ChatPicker } from './ChatPicker'
import { FolderIcon, MaximizeIcon, RestoreIcon } from './icons'
import { projectName } from './ProjectPicker'
import { GitRepository } from './GitRepository'

// A failed branch read says why and offers the inspector's refresh; an empty one is not "loading".
function BranchLoadError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="inspector-empty" role="alert">
      <p>{message}</p>
      {onRetry && <button type="button" className="button" onClick={onRetry}>{t('Common.retry')}</button>}
    </div>
  )
}

export function GitInspector({ target, heads, updatedAt, refresh, maximized, onMaximize, error = null, loading = false, onRetry }: {
  target: BranchTarget; heads: readonly ProjectHead[]; updatedAt: number; refresh: number; maximized: boolean; onMaximize: () => void
  // A failed branch read, separate from a read that has not answered yet or one with no heads.
  error?: string | null
  loading?: boolean
  onRetry?: () => void
}) {
  const rpc = useCore((s) => s.rpc)
  const [project, setProject] = useState(heads[0]?.path ?? '')
  const selected = heads.some((head) => head.path === project) ? project : heads[0]?.path ?? ''
  if (error) return <BranchLoadError message={error} onRetry={onRetry} />
  if (!rpc?.features.includes('git-management')) {
    if (loading) return <p className="inspector-empty muted">{t('GitInspector.loadingProject')}</p>
    return heads.length > 0 ? <BranchStatusDetails heads={heads} /> : <p className="inspector-empty muted">{t('GitInspector.thisProjectIsNotInAGitRepository')}</p>
  }
  if (!selected) {
    return <p className="inspector-empty muted">{loading ? t('GitInspector.loadingProject') : t('GitInspector.thisProjectIsNotInAGitRepository')}</p>
  }
  return <div className="git-manager">
    <div className="git-project-bar">
      <ChatPicker
        label={t('GitInspector.gitProject')}
        value={selected}
        placeholder={projectName(selected)}
        size="large"
        placement="below"
        options={heads.map((head, index) => ({ value: head.path, label: `${index === 0 ? t('BranchStatus.primaryProject') : t('GitInspector.additionalProjects')} · ${projectName(head.path)}`, description: head.path, icon: <FolderIcon /> }))}
        onChange={setProject}
      />
      <button className="tool-button" aria-label={maximized ? t('GitInspector.restoreGitPanel') : t('GitInspector.maximizeGitPanel')} title={maximized ? t('BrowserSidePanel.restore') : t('BrowserSidePanel.maximize')} onClick={onMaximize}>{maximized ? <RestoreIcon /> : <MaximizeIcon />}</button>
    </div>
    <GitRepository key={`${target.kind}:${target.id}:${selected}`} target={{ ...target, project: selected }} updatedAt={updatedAt} refresh={refresh} />
  </div>
}
