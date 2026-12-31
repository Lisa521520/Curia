import { showError } from './core-store'
import { t } from './i18n'
import { terminalReady, typeIntoTerminal } from './components/terminal-surface'

// Types into the xterm surface this window holds, once the shell's prompt is on screen. The error
// shows in the window that has the terminal, which the caller brought forward first.
export async function typeWhenReady(sessionId: string, command: string, run: boolean): Promise<void> {
  if (!(await terminalReady(sessionId)) || !typeIntoTerminal(sessionId, command, run)) {
    showError(t('codeRun.terminalIsNotReadyTryAgainShortly'))
  }
}
