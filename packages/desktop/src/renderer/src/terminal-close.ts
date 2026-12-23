import type { Terminal } from '@antumi/protocol'

/**
 * A finite command terminal that has not exited yet is still running; closing its tab ends it.
 * Plain interactive shells expose no foreground-process state, so they keep closing directly.
 */
export function confirmsBeforeClosing(terminal: Pick<Terminal, 'command' | 'exited'>): boolean {
  return Boolean(terminal.command && !terminal.exited)
}
