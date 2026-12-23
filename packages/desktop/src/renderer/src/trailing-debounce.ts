/** Run only the last scheduled call once the caller stops scheduling for `delay` ms. */
export interface TrailingDebounce<A extends unknown[]> {
  schedule(...args: A): void
  cancel(): void
}

export function trailingDebounce<A extends unknown[]>(delay: number, run: (...args: A) => void): TrailingDebounce<A> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const cancel = () => {
    if (timer !== undefined) { clearTimeout(timer); timer = undefined }
  }
  return {
    schedule(...args: A) {
      cancel()
      timer = setTimeout(() => { timer = undefined; run(...args) }, delay)
    },
    cancel
  }
}
