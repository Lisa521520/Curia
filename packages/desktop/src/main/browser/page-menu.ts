// Modified for Curia; see MODIFICATIONS.md.
import type { MenuItemConstructorOptions } from 'electron'
import type { UiLocale } from '@antumi/protocol'

// What a page's right-click menu needs to know about the click and the page.
export type PageMenuInput = {
  linkURL: string
  selectionText: string
  isEditable: boolean
  editFlags: { canCut: boolean; canCopy: boolean; canPaste: boolean; canSelectAll: boolean }
  canGoBack: boolean
  canGoForward: boolean
}

export type PageMenuActions = {
  openLink(): void
  copyLink(): void
  cut(): void
  copy(): void
  paste(): void
  selectAll(): void
  back(): void
  forward(): void
  reload(): void
  print(): void
  devtools(): void
}

// The page's own right-click menu, as a browser has one: a link can open in a new tab or have its
// address copied; fields get cut/copy/paste/select all; text selected on the page can be copied;
// then going back, forward, reloading, printing and the developer tools.
export function pageMenuTemplate(input: PageMenuInput, actions: PageMenuActions, locale: UiLocale): MenuItemConstructorOptions[] {
  const text = (en: string, zh: string): string => locale === 'en' ? en : zh
  const items: MenuItemConstructorOptions[] = []
  const link = /^https?:\/\//i.test(input.linkURL) ? input.linkURL : ''
  if (link) {
    items.push(
      { label: text('Open link in new tab', '在新标签页中打开链接'), click: actions.openLink },
      { label: text('Copy link address', '复制链接地址'), click: actions.copyLink },
      { type: 'separator' }
    )
  }
  if (input.isEditable) {
    items.push(
      { label: text('Cut', '剪切'), enabled: input.editFlags.canCut, click: actions.cut },
      { label: text('Copy', '复制'), enabled: input.editFlags.canCopy, click: actions.copy },
      { label: text('Paste', '粘贴'), enabled: input.editFlags.canPaste, click: actions.paste },
      { label: text('Select all', '全选'), enabled: input.editFlags.canSelectAll, click: actions.selectAll },
      { type: 'separator' }
    )
  } else if (input.selectionText.trim() !== '') {
    items.push(
      { label: text('Copy', '复制'), enabled: input.editFlags.canCopy, click: actions.copy },
      { type: 'separator' }
    )
  }
  items.push(
    { label: text('Back', '后退'), enabled: input.canGoBack, click: actions.back },
    { label: text('Forward', '前进'), enabled: input.canGoForward, click: actions.forward },
    { label: text('Reload', '重新加载'), click: actions.reload },
    { type: 'separator' },
    { label: text('Print…', '打印…'), click: actions.print },
    { type: 'separator' },
    { label: text('Developer tools', '开发者工具'), click: actions.devtools }
  )
  return items
}
