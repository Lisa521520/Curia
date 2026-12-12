import { researchParts, researchRound, type Discussion, type DiscussionPost } from '@antumi/protocol'
export { researchAssignments, researchParts } from '@antumi/protocol'

// What research does next once nothing is out, decided from what its posts say.
export type ResearchNext =
  | { kind: 'ask'; round: number; memberIds: string[] }
  | { kind: 'pause'; notice: string }
  | { kind: 'done' }

type Facts = Pick<Discussion, 'round' | 'chairId' | 'members' | 'formerMembers' | 'anonymous' | 'step'>
type Post = Pick<DiscussionPost, 'round' | 'memberId' | 'stage' | 'state' | 'text'>

// retry: the user asked to go on after a pause, so what failed is asked again. A concluded research
// (step 'summary') goes to the report with the findings it has.
export function nextResearchStep(discussion: Facts, posts: readonly Post[], retry = false): ResearchNext {
  const chair = discussion.chairId
  const researchers = discussion.members.filter((member) => member.id !== chair)
  const name = (id: string) => discussion.members.find((member) => member.id === id)?.name ?? id
  if (discussion.round === 0) return { kind: 'ask', round: 1, memberIds: [chair] }
  const round = discussion.round
  const stage = researchRound(round)
  // A direct reply during a pause is in this round too, but cannot stand in for an assignment.
  const expected = stage === 'report' ? 'final' : stage
  const answers = new Map<string, Post>()
  for (const post of posts) {
    if (post.round === round && post.stage === expected && post.memberId) answers.set(post.memberId, post)
  }
  // An older session may already have reached research with an empty assignment.
  if (stage === 'split' || stage === 'research') {
    const split = posts.findLast((post) => post.stage === 'split' && post.memberId === chair)
    if (split?.state !== 'done') return retry ? { kind: 'ask', round: 1, memberIds: [chair] } : { kind: 'pause', notice: '主持人没能拆好题，调研已暂停；继续时重试。' }
    const parts = researchParts(discussion, split.text)
    const missing = researchers.filter((member) => !parts.has(member.id))
    if (missing.length > 0) {
      return retry ? { kind: 'ask', round: 1, memberIds: [chair] } : { kind: 'pause', notice: `拆题没有给 ${missing.map((member) => member.name).join('、')} 分配要查的事，调研已暂停；继续时请主持人重新拆题。` }
    }
    if (stage === 'split') return { kind: 'ask', round: 2, memberIds: researchers.map((member) => member.id) }
  }
  if (stage === 'research') {
    const missing = researchers.filter((member) => answers.get(member.id)?.state !== 'done')
    const concluded = discussion.step === 'summary'
    if (missing.length > 0 && !(concluded && missing.length < researchers.length)) {
      if (retry) return { kind: 'ask', round, memberIds: missing.map((member) => member.id) }
      return { kind: 'pause', notice: `${missing.map((member) => name(member.id)).join('、')} 没有查完，调研已暂停；继续时只重试没查完的。` }
    }
    return { kind: 'ask', round: 3, memberIds: [chair] }
  }
  const report = answers.get(chair)
  if (report?.state === 'done') return { kind: 'done' }
  return retry ? { kind: 'ask', round, memberIds: [chair] } : { kind: 'pause', notice: '主持人没能写出报告，调研已暂停；继续时重试。' }
}
