import { t } from './i18n'
import { CHAT_COMMAND_ARGUMENTS, commandMatches, commandOf, type ChatCommand, type SavedChatCommand } from '@antumi/protocol'
import { isInside } from './terminal-commands'

// A command the composer offers: the user's own, which it expands into the input, or the agent's,
// which goes to the agent as typed.
export type CommandEntry =
  | { source: 'antumi'; name: string; description: string; argumentHint: string | null; command: SavedChatCommand }
  | (ChatCommand & { source: 'agent'; kind: 'command' | 'skill' })

export function antumiEntries(commands: readonly SavedChatCommand[], projectPaths: readonly string[]): CommandEntry[] {
  return commands
    .filter((command) => command.projectPath === null || projectPaths.some((project) => isInside(project, command.projectPath ?? '')))
    .map((command) => ({
      source: 'antumi',
      name: command.name,
      description: command.description || command.prompt.split('\n')[0] || '',
      argumentHint: takesArguments(command) ? t('chatCommands.arguments') : null,
      command
    }))
}

// The pinned ones a conversation on these projects shows above its composer, in the order pinned.
export function pinnedCommands(commands: readonly SavedChatCommand[], projectPaths: readonly string[]): SavedChatCommand[] {
  return antumiEntries(commands.filter((command) => command.pinnedAt != null), projectPaths)
    .flatMap((entry) => entry.source === 'antumi' ? [entry.command] : [])
    .sort((a, b) => (a.pinnedAt ?? 0) - (b.pinnedAt ?? 0))
}

export function agentEntries(commands: readonly ChatCommand[], builtIn: readonly ChatCommand[] = []): CommandEntry[] {
  return commands.map((command) => ({
    ...command,
    argumentMode: command.argumentMode ?? builtIn.find((entry) => entry.name === command.name)?.argumentMode,
    source: 'agent',
    kind: command.kind ?? 'command'
  }))
}

export function isAgentCommand(text: string, entries: readonly CommandEntry[]): boolean {
  const input = commandOf(text)
  return input !== null && entries.some((entry) => entry.source === 'agent' && commandMatches(entry, input))
}

// Drafts only complete names; skills always wait for the user's task before being sent.
export function commandSelection(entry: CommandEntry, complete: boolean): { text: string; send: boolean } {
  if (complete || (entry.source === 'antumi' && entry.argumentHint) || (entry.source === 'agent' && entry.kind === 'skill')) {
    return { text: `/${entry.name} `, send: false }
  }
  return entry.source === 'antumi'
    ? { text: expandPrompt(entry.command.prompt, ''), send: false }
    : { text: `/${entry.name}`, send: true }
}

// What picking an entry in the command menu does: completes its name, replaces the input with the
// user's expanded command, or sends an agent command as it stands. An agent command is flagged so
// the composer can tell it from the same name typed or picked among the user's own.
export type CommandPick =
  | { kind: 'replace'; text: string }
  | { kind: 'send'; text: string; fromAgentMenu: boolean }

export function commandPick(entry: CommandEntry, complete: boolean, completeOnly = false): CommandPick {
  const selected = commandSelection(entry, complete || (completeOnly && entry.source === 'agent'))
  return selected.send
    ? { kind: 'send', text: selected.text, fromAgentMenu: entry.source === 'agent' }
    : { kind: 'replace', text: selected.text }
}

// The prompt a user's command expands into, where the typed arguments start in the command text,
// and where each copy of them begins in the expansion: a prompt can put $ARGUMENTS more than once,
// at its end or in the middle, or take what follows the command as text appended after it.
export type CommandExpansion = {
  text: string
  argsStart: number
  argsLength: number
  argCopies: readonly number[]
}

// The prompt a message being sent expands into, and where its arguments went, or null when it is
// not the user's own command. A command picked from the agent's menu goes as it stands, even when
// the user has one of the same name: typing `/compact` still expands the user's macro, picking the
// agent's does not.
export function commandExpansionLayout(text: string, entries: readonly CommandEntry[], fromAgentMenu = false): CommandExpansion | null {
  if (fromAgentMenu) return null
  const typed = typedAntumiCommand(text, entries)
  if (!typed) return null
  const expanded = expandPromptAt(typed.command.prompt, typed.args)
  if (expanded.text === text.trim()) return null
  const trimmed = text.trim()
  return {
    text: expanded.text,
    argsStart: text.length - text.trimStart().length + trimmed.length - typed.args.length,
    argsLength: typed.args.length,
    argCopies: expanded.argCopies
  }
}

export function commandExpansion(text: string, entries: readonly CommandEntry[], fromAgentMenu = false): string | null {
  return commandExpansionLayout(text, entries, fromAgentMenu)?.text ?? null
}

export function takesArguments(command: Pick<SavedChatCommand, 'prompt'>): boolean {
  return command.prompt.includes(CHAT_COMMAND_ARGUMENTS)
}

// What the menu filters by: the name being typed, while the input holds nothing else.
export function commandQuery(text: string): string | null {
  const match = /^\/(\S*)$/.exec(text)
  return match ? (match[1] ?? '') : null
}

// Names that start with the query first, then names with it inside, then descriptions with it;
// each source keeps its own order.
export function matchCommands(entries: readonly CommandEntry[], query: string): CommandEntry[] {
  const needle = query.toLowerCase()
  const rank = (entry: CommandEntry) => {
    const name = entry.name.toLowerCase()
    if (name.startsWith(needle)) return 0
    if (name.includes(needle)) return 1
    return needle && entry.description.toLowerCase().includes(needle) ? 2 : -1
  }
  return entries
    .map((entry, index) => ({ entry, index, rank: rank(entry) }))
    .filter((each) => each.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((each) => each.entry)
}

// A word that would run into the text around a removed placeholder keeps its separating space;
// punctuation already separates itself.
const joinsWord = /[\p{L}\p{N}_]/u

// A prompt with what followed the command's name in place of $ARGUMENTS, or after it when it has
// none, and where each copy of those arguments starts in the result.
function expandPromptAt(prompt: string, args: string): { text: string; argCopies: number[] } {
  const typed = args.trim()
  if (prompt.includes(CHAT_COMMAND_ARGUMENTS)) {
    const parts = prompt.split(CHAT_COMMAND_ARGUMENTS)
    // With nothing typed the placeholder's own spacing goes with it where the text around it now
    // meets punctuation or another space, so `Fix $ARGUMENTS, then` reads `Fix, then`.
    const joined = typed
      ? parts.join(typed)
      : parts.map((part, index) => {
          const next = parts[index + 1]
          return next !== undefined && (next === '' || !joinsWord.test(next.at(0) ?? '')) ? part.replace(/[ \t]+$/, '') : part
        }).join('')
    const lead = joined.length - joined.trimStart().length
    const argCopies: number[] = []
    let at = 0
    for (let index = 0; index < parts.length - 1; index++) {
      at += parts[index]!.length
      if (typed) argCopies.push(at - lead)
      at += typed.length
    }
    return { text: joined.trim(), argCopies }
  }
  return { text: typed ? `${prompt}\n\n${typed}` : prompt, argCopies: typed ? [prompt.length + 2] : [] }
}

// A prompt with what followed the command's name in place of $ARGUMENTS, or after it when it has none.
export function expandPrompt(prompt: string, args: string): string {
  return expandPromptAt(prompt, args).text
}

// The user's own command a message names, with what follows it: `/name args`.
export function typedAntumiCommand(text: string, entries: readonly CommandEntry[]): { command: SavedChatCommand; args: string } | null {
  const input = commandOf(text)
  if (!input) return null
  const name = input.name.toLowerCase()
  const entry = entries.find((each) => each.source === 'antumi' && each.name.toLowerCase() === name)
  return entry?.source === 'antumi' ? { command: entry.command, args: input.args } : null
}
