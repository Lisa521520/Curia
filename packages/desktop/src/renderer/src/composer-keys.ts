// A key that picks, confirms or cancels an input method's candidate belongs to the input method,
// never to the composer. Browsers disagree about when `isComposing` clears around compositionend
// and some only report the legacy 229 keyCode, so either signal marks the key as composing.
export function isComposingKey(event: { isComposing?: boolean; keyCode?: number }): boolean {
  return event.isComposing === true || event.keyCode === 229
}
