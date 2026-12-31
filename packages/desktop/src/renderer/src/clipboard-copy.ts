import { showError } from './core-store'
import { t } from './i18n'

// Copies text and reports a refused copy through the app's error toast. The follow-up runs only
// after the clipboard accepted the text, so a failed copy never looks done or opens anything.
export async function copyWithFeedback(text: string, copied: () => void): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    showError(t('fileActions.copyFailedTryAgain'))
    return false
  }
  copied()
  return true
}
