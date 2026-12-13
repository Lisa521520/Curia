import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { maskedCredentialText, type Discussion, type DiscussionPost, type RpcConnection } from '@antumi/protocol'
import { useOccludesBrowser } from '../browser-occlusion'
import { useCore } from '../core-store'
import { discussionModelId } from '../discussion-model-identity'
import { agentLabel } from '../labels'
import { t } from '../i18n'
import { AnswerClipButton } from './ClipCollection'
import { CopyButton } from './CopyButton'
import { CloseIcon } from './icons'
import './blind-choice.css'

type Entry = { post: DiscussionPost; identity: string }

function shuffle(entries: Entry[]) {
  const copy = entries.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const item = copy[i]!
    copy[i] = copy[j]!
    copy[j] = item
  }
  return copy
}

// Only the latest opening for each member is eligible. No titles, avatars, model
// labels, links or copy metadata are rendered until the user reveals the order.
export function BlindChoice({ discussion, posts }: { discussion: Discussion; posts: readonly DiscussionPost[] }) {
  const rpc = useCore(s => s.connection === 'connected' ? s.rpc : null)
  const [session, setSession] = useState<{ owner: RpcConnection; entries: Entry[] } | null>(null)
  const members = discussion.members
  const eligible = rpc && discussion.parallel && !discussion.anonymous && discussion.archivedAt === null &&
    discussion.round === 1 && !discussion.topicStart && (discussion.state === 'paused' || discussion.state === 'done') &&
    !posts.some(p => p.state === 'pending') && members.every(m => m.status === 'idle')
  const openings = new Map<string, DiscussionPost>()
  if (eligible) for (const post of posts) {
    if (post.memberId && post.discussionId === discussion.id && post.round === 1 && post.kind === 'opening') {
      const prior = openings.get(post.memberId)
      if (!prior || post.sequence > prior.sequence) openings.set(post.memberId, post)
    }
  }
  const entries = [...openings.values()].flatMap(post => {
    const member = members.find(m => m.id === post.memberId)
    if (!member || post.state !== 'done' || !post.text.trim()) return []
    const model = discussionModelId(member.agent, member.model) || t('Parallel.defaultModel')
    return [{ post, identity: maskedCredentialText([member.name, agentLabel(member.agent), model].join(' · ')) }]
  })
  const valid = session && session.owner === rpc && session.entries.length === entries.length && session.entries.every(a =>
    entries.some(b => b.post.id === a.post.id && b.post.discussionId === a.post.discussionId &&
      b.post.memberId === a.post.memberId && b.post.text === a.post.text && b.identity === a.identity))
  useLayoutEffect(() => { if (session && !valid) setSession(null) }, [valid, session])
  if (!eligible || entries.length < 2) return null
  return <>
    <button className="link-button blind-start" type="button" onClick={() => setSession({ owner: rpc, entries: shuffle(entries) })}>
      {t('Parallel.blind')}
    </button>
    {session && valid && createPortal(<Review entries={session.entries} close={() => setSession(null)} />, document.body)}
  </>
}

function Review({ entries, close }: { entries: Entry[]; close: () => void }) {
  useOccludesBrowser()
  const dialog = useRef<HTMLDialogElement>(null)
  const after = useRef<HTMLButtonElement>(null)
  const [chosen, choose] = useState<number | null>(null)
  useLayoutEffect(() => {
    const box = dialog.current
    box?.showModal()
    return () => box?.close()
  }, [])
  useLayoutEffect(() => { if (chosen !== null) after.current?.focus({ preventScroll: true }) }, [chosen])
  return <dialog className="modal blind-review" ref={dialog} aria-labelledby="blind-title" aria-describedby="blind-hint"
    onClick={event => { if (event.target === event.currentTarget) close() }}
    onCancel={event => { event.preventDefault(); close() }}>
    <div className="modal-body">
      <header className="modal-header">
        <h2 id="blind-title">{t('Parallel.blindTitle')}</h2>
        <button type="button" className="icon-button modal-close" aria-label={t('Common.close')} onClick={close}><CloseIcon /></button>
      </header>
      <p className="muted" id="blind-hint">{t('Parallel.blindHint')}</p>
      <ol className="blind-answers">
        {entries.map(({ post, identity }, i) => {
          const letter = String.fromCharCode(65 + i)
          return <li key={i} data-chosen={chosen === i || undefined}>
            <header>
              <strong>{t('Parallel.letter', { letter })}</strong>
              {chosen === null
                ? <button type="button" className="link-button" onClick={() => choose(i)}>{t('Parallel.prefer', { letter })}</button>
                : <>{chosen === i && <span role="status">{t('Parallel.choice')}</span>}
                  <AnswerClipButton post={post} /><CopyButton text={post.text} label={t('DiscussionView.copyPost')} /></>}
            </header>
            {chosen !== null && <p className="muted blind-identity">{identity}</p>}
            <div className="blind-text" dir="auto">{maskedCredentialText(post.text)}</div>
          </li>
        })}
      </ol>
      <div className="blind-footer">
        {chosen === null ? <button type="button" className="button" onClick={() => choose(-1)}>{t('Parallel.reveal')}</button>
          : <button ref={after} type="button" className="button" onClick={close}>{t('Common.close')}</button>}
      </div>
    </div>
  </dialog>
}
