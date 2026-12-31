import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { branchKey, branchSlug, normalizeRepoPath, prepareConversationWorktrees, prepareRefineWorkspace, prepareWorkspace, projectHead, removePlanningCheckouts, withKnownWorktrees } from './workspace'

describe('branchKey', () => {
  it('keeps an issue key as it is, and strips what a branch name should not carry', () => {
    expect(branchKey('PROJ-7')).toBe('PROJ-7')
    expect(branchKey('bug.12..lock')).toBe('bug-12-lock')
    expect(branchKey('-x-')).toBe('x')
  })
})

describe('branchSlug', () => {
  it('keeps ascii words and drops everything else', () => {
    expect(branchSlug('Fix: login (OAuth)!')).toBe('fix-login-oauth')
    expect(branchSlug('重构登录')).toBe('')
  })
})

describe('normalizeRepoPath', () => {
  it('expands ~ and rejects relative paths', () => {
    expect(normalizeRepoPath('~/code/app')).toBe(path.join(os.homedir(), 'code/app'))
    expect(() => normalizeRepoPath('code/app')).toThrow(/absolute/)
  })
})

describe('projectHead', () => {
  const dirs: string[] = []
  afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })))
  const tempDir = () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'antumi-head-'))
    dirs.push(dir)
    return dir
  }
  const git = (dir: string, ...args: string[]) =>
    execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim()

  it('reads the branch, even before the first commit, and a detached commit', async () => {
    const dir = tempDir()
    git(dir, 'init', '-q', '-b', 'main')
    expect(await projectHead(dir)).toMatchObject({ branch: 'main', detached: false, upstream: null, changes: 0 })
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'init')
    git(dir, 'checkout', '-q', '-b', 'feature/login')
    expect(await projectHead(dir)).toMatchObject({ branch: 'feature/login', detached: false })
    git(dir, 'checkout', '-q', '--detach')
    expect(await projectHead(dir)).toMatchObject({ branch: git(dir, 'rev-parse', 'HEAD').slice(0, 7), detached: true })
  })

  it('counts uncommitted changes, untracked files included, and commits against the upstream', async () => {
    const remote = tempDir()
    git(remote, 'init', '-q', '--bare', '-b', 'main')
    const dir = tempDir()
    git(dir, 'init', '-q', '-b', 'main')
    writeFileSync(path.join(dir, 'a.txt'), 'a')
    git(dir, 'add', 'a.txt')
    git(dir, 'commit', '-q', '-m', 'a')
    git(dir, 'remote', 'add', 'origin', remote)
    git(dir, 'push', '-q', '-u', 'origin', 'main')
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'local')
    writeFileSync(path.join(dir, 'a.txt'), 'changed')
    writeFileSync(path.join(dir, 'new.txt'), 'new')
    expect(await projectHead(dir)).toEqual({ branch: 'main', detached: false, upstream: 'origin/main', upstreamGone: false, ahead: 1, behind: 0, changes: 2 })
  })

  it('tells an upstream whose branch was deleted and pruned from one that is still there', async () => {
    const remote = tempDir()
    git(remote, 'init', '-q', '--bare', '-b', 'main')
    const dir = tempDir()
    git(dir, 'init', '-q', '-b', 'main')
    writeFileSync(path.join(dir, 'a.txt'), 'a')
    git(dir, 'add', 'a.txt')
    git(dir, 'commit', '-q', '-m', 'a')
    git(dir, 'remote', 'add', 'origin', remote)
    git(dir, 'checkout', '-q', '-b', 'feature')
    git(dir, 'push', '-q', '-u', 'origin', 'feature')
    expect(await projectHead(dir)).toMatchObject({ branch: 'feature', upstream: 'origin/feature', upstreamGone: false, ahead: 0, behind: 0 })
    git(remote, 'branch', '-D', 'feature')
    git(dir, 'fetch', '-q', '--prune')
    expect(await projectHead(dir)).toEqual({ branch: 'feature', detached: false, upstream: 'origin/feature', upstreamGone: true, ahead: 0, behind: 0, changes: 0 })
  })

  it('has no branch outside a git repo', async () => {
    expect(await projectHead(tempDir())).toMatchObject({ branch: null, detached: false })
  })
})

describe('prepareWorkspace', () => {
  const dirs: string[] = []
  afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })))
  const tempDir = () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'antumi-workspace-'))
    dirs.push(dir)
    return dir
  }
  const git = (dir: string, ...args: string[]) =>
    execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim()
  const repo = () => {
    const dir = tempDir()
    git(dir, 'init', '-q', '-b', 'main')
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'init')
    return dir
  }
  const task = (repoPath: string) => ({ id: '76b8c0de-0000-4000-8000-000000000000', title: 'Fix login', repos: [{ path: repoPath, worktreePath: null, branch: null, startRef: null, start: null }], source: null })
  const registered = (dir: string) => git(dir, 'worktree', 'list', '--porcelain')

  it('says which start laid a worktree out, for setup to run there once', async () => {
    const source = repo()
    const root = tempDir()
    const first = await prepareWorkspace(task(source), [], root)
    expect(first.entries[0]).toMatchObject({ created: true, topLevel: path.normalize(git(source, 'rev-parse', '--show-toplevel')) })
    const again = await prepareWorkspace({ ...task(source), repos: first.repos }, [], root)
    expect(again.entries[0]?.created).toBe(false)
  })

  it('reads a reference project where it is, git repo or plain folder, and never makes the primary one', async () => {
    const primary = repo()
    const extra = repo()
    const docs = tempDir()
    mkdirSync(path.join(primary, 'spec'))
    const repos = [primary, extra, docs, path.join(primary, 'spec')].map((repoPath) => ({ path: repoPath, worktreePath: null, branch: null, startRef: null, start: null, reference: true }))
    const all = { ...task(primary), repos }

    const workspace = await prepareWorkspace(all, [], tempDir())
    expect(workspace.cwd).not.toBe(primary)
    expect(workspace.extraDirs).toEqual([])
    expect(workspace.referenceDirs).toEqual([extra, docs, path.join(primary, 'spec')])
    expect(workspace.repos[1]).toEqual({ path: extra, worktreePath: null, branch: null, startRef: null, start: null, reference: true })
    expect(workspace.repos[0]?.reference).toBeUndefined()
    expect(registered(extra)).not.toMatch(/refs\/heads\/antumi\//)

    const planning = await prepareRefineWorkspace(all, [], tempDir())
    expect(planning.dirs.slice(1)).toEqual([extra, docs, path.join(primary, 'spec')])
    expect([...planning.references]).toEqual([extra, docs, path.join(primary, 'spec')])
    // Made primary, a project is edited after all.
    expect(withKnownWorktrees(repos, [extra, primary]).map((each) => each.reference)).toEqual([false, true])
  })

  it('lays out again, on its branch, a worktree whose folder was deleted by hand', async () => {
    const source = repo()
    const root = tempDir()
    const first = await prepareWorkspace(task(source), [], root)
    git(first.cwd, 'commit', '-q', '--allow-empty', '-m', 'work')
    const work = git(first.cwd, 'rev-parse', 'HEAD')
    // Another worktree git has lost track of is the user's, and stays recorded.
    const elsewhere = path.join(tempDir(), 'elsewhere')
    git(source, 'worktree', 'add', '-q', '-b', 'mine', elsewhere)
    rmSync(elsewhere, { recursive: true, force: true })
    rmSync(first.cwd, { recursive: true, force: true })

    const again = await prepareWorkspace({ ...task(source), repos: first.repos }, [], root)
    expect(again.cwd).toBe(first.cwd)
    expect(git(again.cwd, 'rev-parse', 'HEAD')).toBe(work)
    expect(git(again.cwd, 'symbolic-ref', '--short', 'HEAD')).toBe(first.repos[0]?.branch)
    expect(registered(source)).toMatch(/^worktree .*elsewhere$/m)
    expect(again.repos[0]?.start).toEqual(first.repos[0]?.start)
  })

  it('starts a new branch from origin\'s default branch, not what the project has checked out', async () => {
    const source = path.join(tempDir(), 'clone')
    execFileSync('git', ['clone', '-q', repo(), source])
    git(source, 'checkout', '-q', '-b', 'feature/mine')
    git(source, 'commit', '-q', '--allow-empty', '-m', 'mine')
    const main = git(source, 'rev-parse', 'origin/main')

    const workspace = await prepareWorkspace(task(source), [], tempDir(), 5)
    expect(git(workspace.cwd, 'rev-parse', 'HEAD')).toBe(main)
    expect(workspace.repos[0]).toMatchObject({ startRef: null, start: { ref: 'origin/main', commit: main, note: null, at: 5 } })
    // The branch is the task's own: it does not track the branch it started from.
    expect(() => git(workspace.cwd, 'rev-parse', '--abbrev-ref', '@{upstream}')).toThrow()
  })

  it('starts where the task picked over a dependency\'s branch, and stacks on that when nothing is picked', async () => {
    const source = repo()
    git(source, 'branch', 'antumi/aaaaaaaa-dep')
    git(source, 'branch', 'release')
    const dependency = { repos: [{ path: source, worktreePath: null, branch: 'antumi/aaaaaaaa-dep', startRef: null, start: null }] }
    const [only] = task(source).repos

    const picked = await prepareWorkspace({ ...task(source), repos: [{ ...only!, startRef: 'refs/heads/release' }] }, [dependency], tempDir())
    expect(picked.entries[0]?.base).toBeNull()
    expect(picked.repos[0]?.start).toMatchObject({ ref: 'release', note: null })
    const stacked = await prepareWorkspace({ ...task(source), id: '5e1a0000-0000-4000-8000-000000000000' }, [dependency], tempDir())
    expect(stacked.entries[0]?.base).toBe('antumi/aaaaaaaa-dep')
    expect(stacked.repos[0]?.start).toMatchObject({ ref: 'antumi/aaaaaaaa-dep', note: null })
  })

  it('leaves a worktree the user locked as it is', async () => {
    const source = repo()
    const root = tempDir()
    const first = await prepareWorkspace(task(source), [], root)
    git(source, 'worktree', 'lock', first.cwd)
    rmSync(first.cwd, { recursive: true, force: true })

    await expect(prepareWorkspace({ ...task(source), repos: first.repos }, [], root)).rejects.toMatchObject({ reason: 'worktree-failed' })
    expect(registered(source)).toMatch(/^locked$/m)
  })

  const clone = (origin: string, name: string) => {
    const dir = path.join(tempDir(), name)
    execFileSync('git', ['clone', '-q', origin, dir])
    return dir
  }

  it('plans in a checkout of origin\'s default branch with no branch of its own, moved on only when asked', async () => {
    const origin = repo()
    const source = clone(origin, 'app')
    const root = tempDir()
    const first = await prepareRefineWorkspace(task(source), [], root)
    expect(first.cwd).toBe(path.join(root, '76b8c0de', '.planning', 'app'))
    expect(first.starts.get(first.cwd)).toMatchObject({ ref: 'origin/main', commit: git(origin, 'rev-parse', 'HEAD') })
    expect(git(first.cwd, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('HEAD')

    git(origin, 'commit', '-q', '--allow-empty', '-m', 'later')
    const latest = git(origin, 'rev-parse', 'HEAD')
    const resumed = await prepareRefineWorkspace(task(source), [], root, { refresh: false })
    expect(git(resumed.cwd, 'rev-parse', 'HEAD')).not.toBe(latest)
    const again = await prepareRefineWorkspace(task(source), [], root)
    expect(again.cwd).toBe(first.cwd)
    expect(git(again.cwd, 'rev-parse', 'HEAD')).toBe(latest)
  })

  it('plans where the repo is when the start is what it has checked out', async () => {
    const source = repo()
    const workspace = await prepareRefineWorkspace(task(source), [], tempDir())
    expect(workspace).toMatchObject({ cwd: source, dirs: [source] })
    expect(workspace.starts.size).toBe(0)
  })

  it('removes planning checkouts, except one holding changes or a commit no ref has', async () => {
    const origin = repo()
    const sources = ['clean', 'edited', 'committed'].map((name) => clone(origin, name))
    const root = tempDir()
    const planning = { ...task(sources[0]!), repos: sources.map((source) => ({ path: source, worktreePath: null, branch: null, startRef: null, start: null })) }
    const [clean, edited, committed] = (await prepareRefineWorkspace(planning, [], root)).dirs
    writeFileSync(path.join(edited!, 'notes.md'), 'draft')
    git(committed!, 'commit', '-q', '--allow-empty', '-m', 'only here')

    await removePlanningCheckouts(planning.id, root)
    expect([clean, edited, committed].map((dir) => existsSync(dir!))).toEqual([false, true, true])
    expect(git(sources[0]!, 'worktree', 'list')).not.toContain('.planning')
    rmSync(edited!, { recursive: true, force: true })
    rmSync(committed!, { recursive: true, force: true })
    await removePlanningCheckouts(planning.id, root)
    expect(existsSync(path.join(root, '76b8c0de'))).toBe(false)
  })

  it('refuses a plain folder at a task worktree\'s path and leaves it alone', async () => {
    const source = repo()
    const root = tempDir()
    const worktree = path.join(root, '76b8c0de', path.basename(git(source, 'rev-parse', '--show-toplevel')))
    mkdirSync(worktree, { recursive: true })
    writeFileSync(path.join(worktree, 'mine.txt'), 'mine')
    await expect(prepareWorkspace(task(source), [], root)).rejects.toMatchObject({ reason: 'worktree-failed' })
    expect(existsSync(path.join(worktree, 'mine.txt'))).toBe(true)
    expect(registered(source).replaceAll('\\', '/')).not.toContain(worktree.replaceAll('\\', '/'))
  })

  it('accepts the main checkout as the same workspace', async () => {
    const source = repo()
    const root = tempDir()
    const workspace = await prepareWorkspace({ ...task(source), repos: [{ ...task(source).repos[0]!, worktreePath: source }] }, [], root)
    expect(workspace.cwd).toBe(source)
    expect(workspace.repos[0]?.worktreePath).toBeNull()
  })

  it('refuses a copied worktree whose .git still points at the original', async () => {
    const source = repo()
    const root = tempDir()
    const first = await prepareWorkspace(task(source), [], root)
    const copy = path.join(tempDir(), 'copied')
    cpSync(first.cwd, copy, { recursive: true })
    await expect(prepareWorkspace({ ...task(source), repos: [{ ...first.repos[0]!, worktreePath: copy }] }, [], root)).rejects.toMatchObject({ reason: 'worktree-failed' })
    expect(existsSync(path.join(copy, '.git'))).toBe(true)
    expect(existsSync(first.cwd)).toBe(true)
  })

  it('refuses a plain folder at a planning checkout\'s path and leaves it alone', async () => {
    const source = clone(repo(), 'app')
    const root = tempDir()
    const checkout = path.join(root, '76b8c0de', '.planning', 'app')
    mkdirSync(checkout, { recursive: true })
    writeFileSync(path.join(checkout, 'mine.txt'), 'mine')
    await expect(prepareRefineWorkspace(task(source), [], root)).rejects.toMatchObject({ reason: 'worktree-failed' })
    expect(existsSync(path.join(checkout, 'mine.txt'))).toBe(true)
  })

  it('reuses a conversation worktree only when it is a worktree of the project', async () => {
    const source = repo()
    const root = tempDir()
    const topLevel = git(source, 'rev-parse', '--show-toplevel')
    const id = '0000000c-0000-4000-8000-000000000000'
    const worktree = path.join(root, id.slice(0, 8), path.basename(topLevel))
    mkdirSync(worktree, { recursive: true })
    writeFileSync(path.join(worktree, 'mine.txt'), 'mine')
    await expect(prepareConversationWorktrees(id, [source], root)).rejects.toMatchObject({ reason: 'worktree-failed' })
    expect(existsSync(path.join(worktree, 'mine.txt'))).toBe(true)
    expect(registered(source).replaceAll('\\', '/')).not.toContain(worktree.replaceAll('\\', '/'))

    const other = repo()
    const foreignId = '0000000d-0000-4000-8000-000000000000'
    const foreign = path.join(root, foreignId.slice(0, 8), path.basename(topLevel))
    mkdirSync(path.dirname(foreign), { recursive: true })
    git(other, 'worktree', 'add', '-q', '-b', 'foreign', foreign)
    await expect(prepareConversationWorktrees(foreignId, [source], root)).rejects.toMatchObject({ reason: 'worktree-failed' })
    expect(git(foreign, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('foreign')
  })

  it('reuses its own conversation worktree when tried again', async () => {
    const source = repo()
    const root = tempDir()
    const id = '0000000e-0000-4000-8000-000000000000'
    const [first] = await prepareConversationWorktrees(id, [source], root)
    const [again] = await prepareConversationWorktrees(id, [source], root)
    expect(first?.created).toBe(true)
    expect(again).toMatchObject({ dir: first?.dir, created: false })
  })

  // A start that fails part-way rolls back what it laid out. The worktree goes whenever this start
  // made it, even on a branch that was already there; only a branch this start made goes with it.
  const blockedSecond = (source: string, other: string, root: string, id: string) => {
    const shortId = id.slice(0, 8)
    const otherTop = git(other, 'rev-parse', '--show-toplevel')
    const blocked = path.join(root, shortId, path.basename(otherTop))
    mkdirSync(blocked, { recursive: true })
    writeFileSync(path.join(blocked, 'mine.txt'), 'mine')
    return { shortId, blocked }
  }

  it('rolls back a worktree it made on an existing branch, keeping that branch', async () => {
    const source = repo()
    const other = repo()
    const root = tempDir()
    const id = '0000000f-0000-4000-8000-000000000000'
    const branch = `antumi/${id.slice(0, 8)}`
    // The branch is already there: the worktree is new, the branch is not.
    git(source, 'branch', branch)
    const topLevel = git(source, 'rev-parse', '--show-toplevel')
    const worktree = path.join(root, id.slice(0, 8), path.basename(topLevel))
    const { blocked } = blockedSecond(source, other, root, id)

    await expect(prepareConversationWorktrees(id, [source, other], root)).rejects.toMatchObject({ reason: 'worktree-failed' })
    expect(existsSync(worktree)).toBe(false)
    expect(registered(source).replaceAll('\\', '/')).not.toContain(worktree.replaceAll('\\', '/'))
    expect(git(source, 'branch', '--list', branch)).toContain(branch)
    expect(existsSync(path.join(blocked, 'mine.txt'))).toBe(true)
  })

  it('rolls back both the worktree and the branch when this start made them', async () => {
    const source = repo()
    const other = repo()
    const root = tempDir()
    const id = '00000010-0000-4000-8000-000000000000'
    const branch = `antumi/${id.slice(0, 8)}`
    const topLevel = git(source, 'rev-parse', '--show-toplevel')
    const worktree = path.join(root, id.slice(0, 8), path.basename(topLevel))
    blockedSecond(source, other, root, id)

    await expect(prepareConversationWorktrees(id, [source, other], root)).rejects.toMatchObject({ reason: 'worktree-failed' })
    expect(existsSync(worktree)).toBe(false)
    expect(git(source, 'branch', '--list', branch)).not.toContain(branch)
  })
})
