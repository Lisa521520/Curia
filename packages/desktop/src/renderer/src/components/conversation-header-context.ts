import { createContext } from 'react'

// A full conversation header owns its parent navigation and exceptional provider status.
// Embedded task/helper chat surfaces without that header retain their own controls.
export const ConversationHeaderContext = createContext<string | null>(null)
