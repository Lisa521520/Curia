import { useMemo, useState } from 'react'
import { MAX_DETAILS_LENGTH, type DiscussionPost } from '@antumi/protocol'
import { openConversationTarget, selectDiscussion, setNewTaskOpen, showError, useCore } from '../core-store'
import { getLocale, t } from '../i18n'
import { addAnswerClip, addClip, availableClip, clipSource, clipDraft, clipTitle, compareClips, moveClip, removeClip, selectClips, useClips, type Clip } from '../work-clips'
import { CopyButton } from './CopyButton'
import { DiffLines } from './DiffLines'
import { SlidingSegments } from './SlidingSegments'
import { ArrowUpIcon, ArrowDownIcon, BookmarkIcon, CompareIcon, TrashIcon } from './icons'

export function ClipButton({ conversationId, block, text }: { conversationId: string; block: string; text: string }) {
  const chat = useCore(s => s.rpc ? s.conversations[conversationId] : undefined)
  if (!clipSource(chat) || !text.trim()) return null
  return <Bookmark source={conversationId} block={block} text={text} collect={() => addClip(chat, block, text)} />
}

export function AnswerClipButton({ post }: { post: DiscussionPost }) {
  const group = useCore(s => s.rpc ? s.discussions[post.discussionId] : undefined)
  if (!group || group.archivedAt != null || !post.memberId || post.state !== 'done' || !post.text.trim()) return null
  return <Bookmark source={group.id} block={post.id} memberId={post.memberId} text={post.text} collect={() => addAnswerClip(group, post)} />
}

function Bookmark({ source, block, text, memberId, collect }: Pick<Clip, 'source' | 'block' | 'text' | 'memberId'> & { collect: () => boolean }) {
  const item = useClips(s => s.items.find(clip => clip.source === source && clip.block === block && clip.memberId === memberId && clip.text === text))
  const label = t(item ? 'Clips.clipRemove' : 'Clips.clipAdd')
  return <button className="copy-button wb-clip" type="button" aria-label={label} title={label} aria-pressed={!!item} onClick={() => {
    if (item) removeClip(item.id)
    else if (!collect()) showError(t('Clips.clipLimit'))
  }}><BookmarkIcon /></button>
}

function ClipComparison({ first, second }: { first: Clip; second: Clip }) {
  const chats = useCore(s => s.conversations)
  const groups = useCore(s => s.discussions)
  const [reverse, setReverse] = useState(false)
  const [split, setSplit] = useState(true)
  const left = reverse ? second : first
  const right = reverse ? first : second
  const result = useMemo(() => compareClips(left.text, right.text), [left.text, right.text])
  if (result && !result.added && !result.removed) return <p role="status" className="wb-note">{t('Clips.identical')}</p>
  return <section className="wb-compare" aria-label={t('Clips.compare')}>
    <div className="wb-tools">
      {result && <SlidingSegments className="task-workspace-view-switch" role="group" selection={split} aria-label={t('Clips.compareLayout')}>
        <button type="button" aria-pressed={split} onClick={() => setSplit(true)}>{t('Clips.sideBySide')}</button>
        <button type="button" aria-pressed={!split} onClick={() => setSplit(false)}>{t('Clips.unified')}</button>
      </SlidingSegments>}
      <button className="button" type="button" onClick={() => setReverse(!reverse)}><CompareIcon />{t('Clips.swap')}</button>
      {result && <>
        <span className="chat-diff-added">+{result.added}</span>
        <span className="chat-diff-removed">−{result.removed}</span>
        <CopyButton text={result.patch} label={t('Clips.copyDiff')} />
      </>}
    </div>
    <p className="wb-note wb-compare-grid">
      {[left, right].map(clip => <span key={clip.id}>{t('Clips.clipSide', {
        count: clip === first ? 1 : 2, title: clipTitle(clip, chats, groups)
      })}</span>)}
    </p>
    {result ? <DiffLines patch={result.patch} path="clips.txt" split={split} /> : <>
      <p className="wb-note">{t('Clips.longCompare')}</p>
      <div className="wb-compare-grid"><pre className="wb-preview">{left.text}</pre><pre className="wb-preview">{right.text}</pre></div>
    </>}
  </section>
}

export function ClipCollection({ onClose }: { onClose: () => void }) {
  const items = useClips(s => s.items)
  const chats = useCore(s => s.conversations)
  const groups = useCore(s => s.discussions)
  const newTaskOpen = useCore(s => s.newTaskOpen)
  const selected = items.filter(item => item.selected && availableClip(item, chats, groups))
  const count = selected.length
  const pair = count === 2 ? selected.map(item => item.id).join(':') : null
  const [comparison, setComparison] = useState<string | null>(null)
  const all = count === items.length
  const draft = clipDraft(items, chats, groups)
  const size = draft?.details.length ?? 0
  const tooLong = size > MAX_DETAILS_LENGTH
  return <section>
    <p className="wb-note">{t('Clips.clipScope')}</p>
    {!items.length ? <div className="task-workspace-empty">{t('Clips.clipHelp')}</div> : <>
      <div className="wb-tools wb-selection">
        <button className="link-button" onClick={() => selectClips(!all)}>{t(all ? 'Clips.clipDeselect' : 'Clips.clipSelect')}</button>
        <span aria-live="polite">{t('Clips.clipCount', { count, size: size.toLocaleString(getLocale()) })}</span>
        {pair && <button className="button" type="button" aria-expanded={comparison === pair}
          onClick={() => setComparison(comparison === pair ? null : pair)}><CompareIcon />{t('Clips.compare')}</button>}
        {draft && <CopyButton text={draft.details} label={t('Common.copyReport')}>{t('Common.copyReport')}</CopyButton>}
        <button className="button primary" disabled={!draft || tooLong || newTaskOpen} onClick={() => {
          if (!draft || tooLong || useCore.getState().newTaskOpen) return
          onClose()
          setNewTaskOpen(true, draft)
        }}>{t('Clips.clipDraft')}</button>
      </div>
      {tooLong && <p className="wb-warning" role="alert">{t('Clips.clipTooLong', { count: MAX_DETAILS_LENGTH })}</p>}
      {pair && comparison === pair && <ClipComparison key={pair} first={selected[0]!} second={selected[1]!} />}
      <p className="wb-note">{t('Clips.clipInspect')} {items.length > 1 && !pair && t('Clips.compareHelp')}</p>
      <ol className="wb-list">{items.map((item, index) => {
        if (!availableClip(item, chats, groups)) return null
        const title = clipTitle(item, chats, groups)
        return <li key={item.id} className="wb-excerpt">
          <div className="wb-tools">
            <label><input type="checkbox" checked={item.selected} onChange={event => selectClips(event.target.checked, item.id)} />{title}</label>
            <button className="link-button" onClick={() => {
              onClose()
              if (item.memberId) selectDiscussion(item.source)
              else openConversationTarget(item.source)
            }}>{t('Clips.clipSource')}</button>
            <button className="icon-button" aria-label={t('Clips.clipEarlier')} disabled={!index} onClick={() => moveClip(item.id, -1)}><ArrowUpIcon /></button>
            <button className="icon-button" aria-label={t('Clips.clipLater')} disabled={index === items.length - 1} onClick={() => moveClip(item.id, 1)}><ArrowDownIcon /></button>
            <button className="icon-button" aria-label={t('Clips.clipRemove')} onClick={() => removeClip(item.id)}><TrashIcon /></button>
          </div>
          <details><summary>{item.text.slice(0, 110).replace(/\s+/g, ' ')}{item.text.length > 110 && '…'}</summary><pre className="wb-preview">{item.text}</pre></details>
        </li>
      })}</ol>
      {draft && <details><summary>{t('Clips.clipPreview')}</summary><pre className="wb-preview">{draft.details}</pre></details>}
    </>}
  </section>
}
