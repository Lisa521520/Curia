import { useCallback, useRef, useState, type KeyboardEvent } from 'react'
import { useCore } from '../core-store'
import { t, useLocale } from '../i18n'
import { avatarName } from '../agent-avatar-library'
import { teamAvatarName } from '../team-avatar-library'
import { AVATAR_LIMIT, profileAvatarAssignments, teamAvatarAssignments, teamAvatarKey } from '../agent-avatar-assignment'
import { AvatarGlyph, TeamAvatarGlyph } from './AgentAvatar'
import { CheckIcon, PencilIcon } from './icons'
import { Popover } from './Popover'
import './agent-avatar-picker.css'

export function AgentAvatarPicker({ kind = 'agent', profileId, teamId, selection, preview, disabled, onChange }: {
  kind?: 'agent' | 'team'
  profileId?: string
  teamId?: string
  selection?: number | null
  preview: number
  disabled?: boolean
  onChange: (id: number | null) => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setOpen(false), [])
  const locale = useLocale((state) => state.locale)
  const profiles = useCore((state) => state.agentProfiles)
  const teams = useCore((state) => state.squads)
  const assignments = kind === 'team' ? teamAvatarAssignments(teams) : profileAvatarAssignments(profiles)
  const Glyph = kind === 'team' ? TeamAvatarGlyph : AvatarGlyph
  const editingKey = kind === 'team' ? (teamId ? teamAvatarKey(teamId) : undefined) : profileId
  const occupied = new Map<number, string[]>()
  const owners = kind === 'team' ? Object.values(teams).map(team => ({ ...team, id: teamAvatarKey(team.id) })) : Object.values(profiles)
  for (const owner of owners) {
    const index = assignments.get(owner.id)
    if (owner.id === editingKey || index === undefined) continue
    occupied.set(index, [...(occupied.get(index) ?? []), owner.name])
  }
  const title = t(kind === 'team' ? 'TeamAvatar.title' : 'AgentAvatar.title')
  const select = (index: number | null) => {
    if (index !== selection && !(index === null && selection == null)) onChange(index)
    close(); trigger.current?.focus()
  }
  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')]
    const at = items.findIndex((item) => item === event.target)
    if (at < 0) return
    const columns = Math.max(1, getComputedStyle(event.currentTarget).gridTemplateColumns.split(' ').length)
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 :
      event.key === 'ArrowDown' ? columns : event.key === 'ArrowUp' ? -columns : 0
    if (!step && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    if (event.key === 'Home' || event.key === 'End') {
      const ordered = event.key === 'Home' ? items : [...items].reverse()
      ordered.find((item) => !item.disabled)?.focus()
      return
    }
    for (let next = at + step; next >= 0 && next < items.length; next += step) {
      if (!items[next]?.disabled) { items[next]?.focus(); return }
    }
  }
  return <span className="menu-anchor profile-avatar-picker">
    <button ref={trigger} type="button" className="button profile-avatar-trigger" aria-haspopup="dialog" aria-expanded={open}
      disabled={disabled} onClick={() => setOpen((value) => !value)}>
      <PencilIcon />{t('AgentAvatar.change')}
    </button>
    {open && !disabled && <Popover label={title} align="end" onClose={close}>
      <div className="avatar-gallery">
        <header className="avatar-gallery-heading">
          <h3>{title}</h3><span>{t('AgentAvatar.count', { count: AVATAR_LIMIT })}</span>
        </header>
        <button type="button" className="avatar-gallery-auto menu-item" aria-pressed={selection == null} onClick={() => select(null)}>
          <span className="avatar-gallery-auto-preview"><Glyph index={preview} /></span>
          <span>{t('AgentAvatar.automatic')}</span>
          {selection == null && <CheckIcon />}
        </button>
        <div className="avatar-gallery-grid" role="group" aria-label={t('AgentAvatar.choose')} onKeyDown={navigate}>
          {Array.from({ length: AVATAR_LIMIT }, (_, i) => {
            const index = i + 1
            const owners = occupied.get(index)
            const selected = selection === index
            const blocked = Boolean(owners?.length) && occupied.size < AVATAR_LIMIT && !selected
            const label = `${t('AgentAvatar.number', { number: String(index).padStart(3, '0') })} · ${(kind === 'team' ? teamAvatarName : avatarName)(index, locale === 'en' ? 'en' : 'zh')}`
            const title = owners?.length ? `${label} · ${t('AgentAvatar.usedBy', { name: owners.join('、') })}` : label
            return <button key={index} type="button" className="avatar-gallery-option" data-avatar-id={index}
              aria-label={title} title={title} aria-pressed={selected}
              disabled={blocked} onClick={() => select(index)}>
              <Glyph index={index} />
              {selected && <span className="avatar-gallery-check"><CheckIcon /></span>}
            </button>
          })}
        </div>
        {occupied.size > 0 && occupied.size < AVATAR_LIMIT && <p className="avatar-gallery-note">{t(kind === 'team' ? 'TeamAvatar.availableHint' : 'AgentAvatar.availableHint')}</p>}
        {occupied.size >= AVATAR_LIMIT && <p className="avatar-gallery-note">{t('AgentAvatar.fullHint')}</p>}
      </div>
    </Popover>}
  </span>
}
