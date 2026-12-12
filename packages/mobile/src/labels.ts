import { agentDescriptor, type AgentKind, type Conversation, type Task } from '@antumi/protocol'
import { locale, strings } from './i18n'

export function agentName(agent: AgentKind): string {
  return agentDescriptor(agent, locale === 'zh' ? 'zh-CN' : 'en').label
}

export function modeName(agent: AgentKind, mode: string): string {
  const known = agentDescriptor(agent, locale === 'zh' ? 'zh-CN' : 'en').modes
  return Object.entries(known).find(([name]) => name === mode)?.[1]?.label ?? mode
}

// Compare Windows paths case-insensitively while keeping the displayed spelling.
function pathKey(path: string): string {
  return /^(?:[a-zA-Z]:[\\/]|[\\/]{2})/.test(path) ? path.replace(/\\/g, '/').toLowerCase() : path
}

// Match only at the beginning of a path, including quoted paths in tool descriptions.
export function relativePath(text: string, roots: readonly string[]): string {
  const prefixes: string[] = []
  for (const root of roots) {
    if (!root) continue
    const prefix = pathKey(root).replace(/\/+$/, '') + '/'
    prefixes.push(prefix)
    if (/^\/(?:tmp|var)\//.test(prefix)) prefixes.push('/private' + prefix)
  }
  if (!prefixes.length) return text
  prefixes.sort((a: string, b: string) => b.length - a.length)

  const start = /(^|[\s"'`([{<“‘（【：])(?:\/|[a-zA-Z]:[\\/]|\\\\)/g
  let shown = ''
  let cursor = 0
  let match = start.exec(text)
  while (match !== null) {
    const at = match.index + match[1]!.length
    for (const prefix of prefixes) {
      const end = at + prefix.length
      if (end >= text.length || pathKey(text.slice(at, end)) !== prefix) continue
      if (/[\s"'`)\]}>”’）】\\/]/.test(text.charAt(end))) continue
      shown += text.slice(cursor, at)
      cursor = end
      start.lastIndex = end
      break
    }
    match = start.exec(text)
  }
  return shown + text.slice(cursor)
}

// Whether an approval is for running a command, whose title is then the command itself.
// A reasoning effort as the desktop names it; one it has no name for shows as the agent says it.
export function effortName(effort: string): string {
  const names: Record<string, string> = strings.efforts
  return names[effort] ?? effort
}

export function isCommandRequest(tool: string | null | undefined): boolean {
  return /bash|command|shell|terminal|exec/i.test(tool ?? '')
}

export function folderName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path
}

export function taskWhere(task: Task): string {
  return [task.agent ? agentName(task.agent) : null, ...task.repos.map((repo) => folderName(repo.path))].filter(Boolean).join(' · ')
}

export function where(conversation: Conversation): string {
  const project = conversation.projectPaths[0]
  return [agentName(conversation.agent), project ? folderName(project) : null].filter(Boolean).join(' · ')
}
