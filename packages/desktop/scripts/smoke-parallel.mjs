// Windows, after a local build. From the root: node --import tsx packages/desktop/scripts/smoke-parallel.mjs
import assert from 'node:assert/strict'
import { copyFile, mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { _electron } from 'playwright-core'
import { connectRpc } from '@antumi/protocol'
import { runningCore, stopBackendForInstall } from '@antumi/protocol/node'

assert.equal(process.platform, 'win32')
const executablePath = fileURLToPath(new URL('../dist/win-unpacked/Curia.exe', import.meta.url))
const version = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version
const tmp = path.resolve(os.tmpdir())
const profile = await mkdtemp(path.join(tmp, 'curia-parallel-'))
const folder = name => path.join(profile, name)
const bin = folder('bin')
const core = folder('core')
const renderer = folder('renderer')
const home = folder('user')

// Give the real daemon one CLI, no inherited service credentials and no user configuration.
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(systemroot|windir|comspec|pathext|systemdrive|programdata|processor_architecture|number_of_processors|username|os|programfiles(\(x86\))?|commonprogramfiles(\(x86\))?|public)$/i.test(key))),
  // Electron asks Windows for these known folders relative to USERPROFILE at startup.
  USERPROFILE: home, HOME: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
  TEMP: folder('tmp'), TMP: folder('tmp'), PATH: [bin, process.env.SystemRoot, path.join(process.env.SystemRoot, 'System32')].join(';'),
  CURIA_USER_DATA: renderer, ANTUMI_HOME: core, DSH_HOME: folder('dsh'), CODEX_HOME: folder('codex'), CLAUDE_CONFIG_DIR: folder('claude')
}
const readCalls = async () => (await readFile(path.join(bin, 'activity.log'), 'utf8')).trim().split('\n').map(line => JSON.parse(line))
let app, rpc, id, isolated = false
try {
  for (const directory of [bin, home, env.LOCALAPPDATA, env.APPDATA, env.TEMP]) await mkdir(directory, { recursive: true })
  await copyFile(process.execPath, path.join(bin, 'node.exe'))
  await copyFile(new URL('parallel-cli-fixture.cjs', import.meta.url), path.join(bin, 'fixture.cjs'))
  const shim = path.join(bin, 'claude.cmd')
  await writeFile(shim, [
    '@IF EXIST "%~dp0\\node.exe" (', '  "%~dp0\\node.exe" "%~dp0\\fixture.cjs" %*',
    ') ELSE (', '  @SET PATHEXT=%PATHEXT:;.JS;=;%', '  node "%~dp0\\fixture.cjs" %*', ')'
  ].join('\r\n'))
  app = await _electron.launch({ executablePath, env, args: ['--lang=zh-CN'], timeout: 45000 })
  const facts = await app.evaluate(({ app }) => ({ version: app.getVersion(), packaged: app.isPackaged, renderer: app.getPath('userData') }))
  assert.deepEqual(facts, { version, packaged: true, renderer })
  const window = await app.firstWindow()
  const errors = []
  window.on('pageerror', error => errors.push(error.message))
  window.setDefaultTimeout(15000)
  const rail = window.locator('#sidebar-navigation:visible').first()
  await rail.waitFor()
  assert.equal(await rail.locator('.workbench-launch').count(), 0)
  assert.doesNotMatch(await rail.textContent(), /工作台|workbench/i)
  let endpoint
  for (let i = 0; i < 100 && !endpoint; i++) {
    endpoint = await runningCore(core)
    if (!endpoint) await delay(150)
  }
  assert.equal(endpoint?.version, version)
  rpc = await connectRpc('ws://127.0.0.1:' + endpoint.port + '/?token=' + encodeURIComponent(endpoint.token))
  assert.equal(path.resolve(rpc.home.path).toLowerCase(), home.toLowerCase())
  isolated = true
  assert.ok(rpc.features.includes('discussion-parallel'))
  const checks = (await rpc.call('system.environment', { refresh: true })).checks
  const cli = checks.find(check => check.tool === 'claude')
  assert.equal(cli?.path?.toLowerCase(), shim.toLowerCase())
  assert.equal(cli.version, '2.1.310')
  const catalog = await rpc.call('conversations.chatCatalog', { agent: 'claude' })
  assert.ok(catalog?.models.some(model => model.id === 'sample-b'))
  assert.equal((await rpc.call('discussions.list', {})).length, 0)

  await window.keyboard.press('Control+Shift+J')
  const panel = window.locator('dialog.action-dialog[open]')
  const openAction = async (name) => {
    await window.keyboard.press('Control+k')
    const input = window.locator('.search-palette input').first()
    await input.fill('> ' + name)
    await window.locator('.search-palette-row').filter({ hasText: name }).first().waitFor()
    await input.press('Enter')
    await panel.waitFor()
    assert.equal(await panel.locator('.modal-header h2').innerText(), name)
    assert.equal(await panel.locator('nav, .wb-pages, .wb-create').count(), 0)
    assert.equal(await panel.locator('.action-content > *').count(), 1)
  }
  await openAction('并行提问')
  assert.equal(await window.locator('dialog.workbench').count(), 0)
  assert.equal(await panel.locator('.pa-topic').evaluate(node => document.activeElement === node), true)
  const question = '怎样验证这次桌面升级？'
  await panel.locator('.pa-topic').fill(question)
  const people = panel.locator('.pa-person')
  assert.equal(await people.count(), 2)
  for (const [index, role] of ['给出方案', '只审查风险'].entries()) {
    const person = people.nth(index)
    if (!await person.locator('.chat-picker').first().innerText().then(text => text.includes('Claude'))) {
      await person.locator('.chat-picker').first().click()
      await window.locator('.chat-picker-item').filter({ hasText: 'Claude' }).first().click()
    }
    await person.locator('.pa-role summary').click()
    await person.locator('.pa-role input').fill(role)
  }
  await people.last().locator('.chat-picker').last().click()
  await window.locator('.chat-picker-item').filter({ hasText: '本地模拟 B' }).click()
  await panel.locator('.pa-submit button').click()
  const view = window.locator('.discussion-view')
  const retry = view.getByRole('button', { name: '仅重试此回答' })
  await retry.waitFor()
  id = (await rpc.call('discussions.list', {}))[0].id
  const group = await rpc.call('discussions.get', { id })
  assert.equal(group.parallel, true)
  assert.deepEqual(group.projectPaths, [])
  assert.equal(group.state, 'paused')
  assert.equal(group.members[1].model, 'sample-b')
  assert.equal(await view.locator('.discussion-action').filter({ hasText: '继续' }).count(), 0)
  const first = await readCalls()
  assert.equal(first.length, 2)
  assert.ok(first.every(call => call.prompt.includes(question) && call.prompt.includes(call.second ? '只审查风险' : '给出方案')
    && !call.prompt.includes(call.second ? '给出方案' : '只审查风险')))
  await retry.click()
  const replies = view.locator('.discussion-openings .discussion-msg[data-state=done]')
  await replies.nth(1).waitFor()
  const retried = await readCalls()
  assert.equal(retried.length, 3)
  assert.deepEqual(retried[2], first.find(call => call.second))
  assert.equal((await rpc.call('discussions.posts', { id })).filter(post => post.kind === 'summary').length, 0)
  await view.locator('.blind-start').click()
  const blind = window.locator('dialog.blind-review[open]')
  const answers = blind.locator('.blind-text')
  const order = await answers.allInnerTexts()
  assert.equal(order.length, 2)
  assert.doesNotMatch(await blind.innerText(), /Claude|sample-b/i)
  await blind.locator('.blind-answers button').first().click()
  await blind.locator('[data-chosen]').waitFor()
  assert.deepEqual(await answers.allInnerTexts(), order)
  assert.match(await blind.innerText(), /sample-b/i)
  await window.keyboard.press('Escape')
  await blind.waitFor({ state: 'hidden' })
  assert.equal((await readCalls()).length, 3)
  for (const reply of await replies.all()) {
    await reply.hover()
    await reply.locator('.wb-clip').click()
  }
  await openAction('摘录')
  await panel.locator('.wb-selection [aria-expanded]').click()
  await panel.locator('.diff-view-split').waitFor()
  assert.equal(await panel.locator('.chat-diff-added').innerText(), '+1')
  assert.equal(await panel.locator('.chat-diff-removed').innerText(), '−1')
  await window.keyboard.press('Escape')
  await view.locator('.discussion-action').filter({ hasText: '立即总结' }).click()
  await view.locator('.discussion-summary-body').waitFor()
  assert.equal((await readCalls()).length, 4)
  // A new question only borrows the previous roster. A partial summary needs
  // an explicit decision after the missing reply is visible, even in auto mode.
  await rm(path.join(bin, 'failed-once'))
  await openAction('并行提问')
  await panel.locator('.pa-heading .chat-picker').click()
  await window.locator('.chat-picker-item').filter({ hasText: '历史分工' }).first().click()
  assert.equal(await panel.locator('.pa-topic').inputValue(), '')
  assert.equal(await people.last().locator('.pa-role input').inputValue(), '只审查风险')
  await panel.locator('.pa-topic').fill('请只分析兼容性。')
  await panel.locator('.pa-mode .task-workspace-view-switch button').last().click()
  await panel.locator('.pa-submit button').click()
  await retry.waitFor()
  const partial = view.getByRole('button', { name: '仅总结已有 1 份回答' })
  await partial.waitFor()
  const secondGroup = (await rpc.call('discussions.list', {})).find(item => item.id !== id)
  assert.equal(secondGroup?.state, 'paused')
  const nextBatch = (await readCalls()).slice(4)
  assert.equal(nextBatch.length, 2)
  assert.ok(nextBatch.every(c => c.prompt.includes('请只分析兼容性') && !c.prompt.includes(question)))
  // A delayed "summarize this round" is not approval to use an incomplete set.
  await assert.rejects(rpc.call('discussions.control', { id: secondGroup.id, action: 'conclude' }), { reason: 'discussion-answers-changed' })
  assert.equal((await rpc.call('discussions.get', { id: secondGroup.id })).state, 'paused')
  assert.equal((await readCalls()).length, 6)
  assert.equal(await view.locator('.discussion-summary-body').count(), 0)
  await partial.click()
  await view.locator('.discussion-summary-body').waitFor()
  assert.equal((await readCalls()).length, 7)
  assert.equal((await rpc.call('discussions.posts', { id: secondGroup.id })).filter(p => p.kind === 'summary').length, 1)
  assert.deepEqual(errors, [])
  console.log('PASS two models, isolated prompts, single retry, blind review, compare, roster reuse, full and explicitly partial summaries')
} finally {
  try {
    if (isolated && rpc) {
      for (const group of await rpc.call('discussions.list', {})) await rpc.call('discussions.delete', { id: group.id })
    }
  } finally {
    rpc?.close()
    await closeFixture()
  }
}

async function closeFixture() {
  const closing = app?.close()
  await delay(1500)
  const active = await runningCore(core)
  if (active) {
    assert.equal(active.version, version)
    assert.equal((await stopBackendForInstall(version, core)).stopped, true)
  }
  await closing
  assert.ok(path.dirname(profile) === tmp && path.basename(profile).startsWith('curia-parallel-'))
  // A system IME may create independent, locked files under AppData/LocalLow.
  // Only recurse into directories that the fixture explicitly owns.
  for (const dir of [bin, core, renderer, env.DSH_HOME, env.CODEX_HOME, env.CLAUDE_CONFIG_DIR, env.TEMP]) {
    assert.equal(path.dirname(dir), profile)
    await rm(dir, { recursive: true, force: true, maxRetries: 0 })
  }
  for (const dir of [env.APPDATA, env.LOCALAPPDATA, path.join(home, 'AppData'), home, profile]) {
    try { await rmdir(dir) } catch (error) {
      if (error.code === 'ENOENT') continue
      if (error.code !== 'ENOTEMPTY') throw error
      if (dir === profile) console.warn('Retained external Windows profile files in', path.basename(profile))
    }
  }
}
