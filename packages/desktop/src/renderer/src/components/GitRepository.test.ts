import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// This checkout has no DOM test runtime, so the dialog and warning transitions are covered through
// the pure helpers in git-push-retry.test.ts; these guards keep the component wired to them.
const source = readFileSync(new URL('./GitRepository.tsx', import.meta.url), 'utf8')
const between = (start: string, end: string) => {
  const from = source.indexOf(start)
  const to = source.indexOf(end, from + start.length)
  if (from < 0 || to < 0) throw new Error(`missing source section: ${start}`)
  return source.slice(from, to)
}

describe('the remembered update after a rejected push', () => {
  const pushTo = between('const pushTo = async', 'const updateAndPush = async')
  const updateAndPush = between('const updateAndPush = async', '// Opened on the state')

  it('closes the Push dialog for both choices, only opening the prompt when asking', () => {
    expect(pushTo).toContain('const plan = pushRejectionPlan(usePreferences.getState().gitPushRejectedUpdate)')
    expect(pushTo).toContain('setDialog(plan.dialog)')
    expect(pushTo).toContain("if (plan.action === 'ask') setRejected({ remote, name })")
    expect(pushTo).toContain('else await updateAndPush(plan.method, remote, name)')
  })

  it('closes the Push dialog before updating and applies the outcome even when the update fails or stops', () => {
    expect(updateAndPush).toContain('setRejected(null)')
    expect(updateAndPush).toContain('setDialog(null)')
    expect(updateAndPush.indexOf('setDialog(null)')).toBeLessThan(updateAndPush.indexOf("await execute({ kind: 'update'"))
    expect(updateAndPush).toContain('const outcome = pushRetryOutcome(updated)')
    expect(updateAndPush.indexOf('setDialog(outcome.dialog)')).toBeGreaterThan(updateAndPush.indexOf("await execute({ kind: 'update'"))
    expect(updateAndPush).toContain("if (outcome.warning === 'stopped') setNote({ message: t('GitPush.updateStopped'), persistent: true })")
    expect(updateAndPush).toContain("else if (outcome.step === 'push') await pushTo(remote, name)")
  })
})

describe('a branch whose remote branch is gone', () => {
  it('says a push publishes it again instead of reading as up to date', () => {
    expect(source).toContain("role=\"status\" data-upstream-gone>{t('GitPush.creates'")
    expect(source).toContain("status.upstreamGone ? t('GitPush.creates'")
  })

  it('does not call a gone upstream already pushed when amending', () => {
    expect(source).toContain('const pushed = Boolean(status.upstream) && !status.upstreamGone && status.ahead === 0')
  })
})
