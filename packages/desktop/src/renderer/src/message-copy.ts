import type { ChatItem } from '@antumi/protocol'
import { withoutQuoteMarkers } from './chat-quotes'
import { saidText } from './chat-state'

export function copyTextForItem(item: ChatItem): string {
  switch (item.kind) {
    // The same words the bubble and per-message copy show: handoff and branch/delegation notes
    // are Curia's own wrapping, not the user's message.
    case 'user': return withoutQuoteMarkers(saidText(item.text))
    case 'assistant': case 'reasoning': case 'notice': return item.text
    case 'tool': return [item.title, item.input, item.output, ...item.diffs.map((diff) => `${diff.path}\n${diff.patch}`)].filter(Boolean).join('\n\n')
    case 'todos': return item.todos.map((todo) => `[${todo.status === 'completed' ? 'x' : ' '}] ${todo.content}`).join('\n')
    case 'approval': return [item.title, item.detail].filter(Boolean).join('\n\n')
    case 'question': return item.questions.map((question) => [question.question, ...question.options.map((option) => option.label)].join('\n')).join('\n\n')
    case 'usageLimit': return item.message ?? item.error ?? ''
    case 'turn': return item.error ?? item.state
    case 'state': return item.activity ?? ''
  }
}
