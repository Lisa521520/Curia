import { useId } from 'react'
import { FolderIcon } from './icons'

// Project marks stay the grey folder the other entries use. A folder that lives on a server (a WSL
// share or an SSH host) carries a small blue globe on its lower-right corner. The mark is one SVG:
// the folder line is masked away around the globe, so at 20px the globe reads cleanly instead of
// sitting in a blob where the blue disc used to be.
export function ProjectIcon(_project: { path: string; remote?: boolean }) {
  return <span className="project-icon" data-remote={_project.remote || undefined} aria-hidden="true">
    {_project.remote ? <RemoteFolderMark /> : <FolderIcon />}
  </span>
}

function RemoteFolderMark() {
  const mask = `remote-mark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg viewBox="0 0 20 20" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <defs>
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="20" height="20">
          <rect x="0" y="0" width="20" height="20" fill="#fff" />
          <circle cx="15" cy="15" r="5.55" fill="#000" />
        </mask>
      </defs>
      <g mask={`url(#${mask})`} stroke="currentColor" strokeWidth="1.7">
        <path d="M2.8 14.4V5.6A1.6 1.6 0 0 1 4.4 4h3l1.7 1.9h5.3a1.6 1.6 0 0 1 1.6 1.6V9" />
        <path d="M2.9 15 5 10a1.6 1.6 0 0 1 1.5-1h10a.9.9 0 0 1 .8 1.3l-2 4.8a1.6 1.6 0 0 1-1.5.9H4.4A1.5 1.5 0 0 1 2.9 15z" />
      </g>
      <g stroke="var(--info)" strokeWidth="1.25">
        <circle cx="15" cy="15" r="4.05" />
        <path d="M10.95 15h8.1" strokeWidth="1.1" />
        <path d="M15 10.95c1.8 2.15 1.75 5.95 0 8.1M15 10.95c-1.8 2.15-1.75 5.95 0 8.1" strokeWidth="1.1" />
      </g>
    </svg>
  )
}
