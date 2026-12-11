// Modified for Curia; see MODIFICATIONS.md.
import type { ReactNode } from 'react'
import { ArrowLeftIcon } from './icons'

export function AgentsPageHeader({ title, description, back, actions, identity }: {
  title: string
  description?: ReactNode
  back?: { label: string; onClick(): void }
  actions?: ReactNode
  identity?: ReactNode
}) {
  return <header className="management-header agents-page-header">
    <div className="agents-heading">
      <div className="agents-heading-title">
        {back && <button type="button" className="tool-button agents-heading-back" aria-label={back.label} data-tooltip={back.label} onClick={back.onClick}><ArrowLeftIcon /></button>}
        {identity}
        <h2>{title}</h2>
      </div>
      {description && <p>{description}</p>}
    </div>
    {actions && <div className="management-header-actions">{actions}</div>}
  </header>
}
