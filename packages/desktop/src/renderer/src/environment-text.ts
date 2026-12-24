// Modified for Curia; see MODIFICATIONS.md.
import { getLocale, t } from './i18n'
import { AGENT_KINDS, agentDescriptor, isAgentKind, type EnvironmentCheck, type EnvironmentProblem, type EnvironmentTool } from '@antumi/protocol'
import { agentLabel } from './labels'

export function toolLabel(tool: EnvironmentTool): string {
  return isAgentKind(tool) ? agentLabel(tool) : 'Git'
}

// The platform picks the package manager.
export const GIT_INSTALL_HINT = () => window.antumi?.platform === 'darwin' ? 'xcode-select --install' : t('environmentText.installGitWithYourSystemPackageManager')

const PROSE_START = /^(?:install|download|run|configure|create|follow|open|use|your|the|to|sign|log\s*in|add|set|make|choose|pick|update|enable|turn|visit|see|read|check|start|launch|click|copy|paste|requires?|needs?|or|and|if|when|after|first|macos|windows|linux|this|these|it|you|we|please|note|once|then)\b/i

// Environment fixes mix one-line commands with sentences telling the user what to do. Commands
// stay in the code font; prose (in any language) uses the interface font so Chinese does not fall
// through to the code stack's sans-serif fallback and English instructions do not look like code.
export function isEnvironmentInstruction(text: string): boolean {
  const value = text.trim()
  if (!value) return false
  if (/[\u3400-\u9fff]/.test(value)) return true
  if (/^(?:\$|>|#)/.test(value) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(value)) return false
  return PROSE_START.test(value)
}

// Every agent Curia runs, as a sentence names them: "A、B 或 C".
export function agentNames(): string {
  const labels = AGENT_KINDS.map(agentLabel)
  return labels.length > 1 ? t('environmentText.or', { value1: labels.slice(0, -1).join('、'), value2: labels.at(-1) }) : labels.join('')
}

export function checkStatusText(check: EnvironmentCheck): string {
  if (check.status === 'missing') return t('AgentPicker.notInstalled')
  if (check.requiresStandaloneCli) return t('environmentText.standaloneCliRequired')
  const outdated = isAgentKind(check.tool) ? agentDescriptor(check.tool, getLocale()).environment.outdated : undefined
  if (check.status === 'unknown') return outdated && check.problem === 'incompatible-version' ? `${outdated.status}（${check.version ?? ''}）` : t('environmentText.foundVersionUnknown')
  return check.version ? t('environmentText.installed', { value1: check.version }) : t('InstalledAgentsSettings.installed')
}

export function signedInText(check: EnvironmentCheck): string | null {
  if (check.signedIn === null) return null
  return check.signedIn ? t('InstalledAgentsSettings.signedIn') : t('InstalledAgentsSettings.notSignedIn')
}

// One line for the sidebar: the first thing to fix.
export function problemText(problem: EnvironmentProblem): string {
  switch (problem.code) {
    case 'git-missing':
      return t('environmentText.gitNotFoundTaskWorktreesCannotBeCreated')
    case 'no-agent':
      return t('environmentText.notFound', { value1: agentNames() })
    case 'no-signed-in-agent':
      return t('environmentText.agentsAreInstalledButNoneAreSignedIn')
    case 'signed-out':
      return t('environmentText.isNotSignedIn', { value1: toolLabel(problem.tool) })
  }
}
