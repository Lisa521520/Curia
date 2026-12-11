// Modified for Curia; see MODIFICATIONS.md.
import { t } from './i18n'

// The send-control card lists the actual available actions and their active shortcuts.
export function workingPlaceholder({ awaiting }: { awaiting: boolean }): string {
  return awaiting ? t('composerPlaceholder.answerTheRequestAboveFirst') : t('composerPlaceholder.nextMessage')
}
