// Modified for Curia; see MODIFICATIONS.md.
export type ImageLoadResult = { url: string | null; failed: boolean }

type Entry = { url: Promise<string | null>; result: Promise<ImageLoadResult>; refs: number; used: number; failed: boolean }

// Object URLs for images, shared by everything showing the same one. Requests for an id are
// merged, and a URL is released only once nothing shows it and it has aged out, so a thumbnail
// scrolling away and back does not fetch again.
export class ImageCache {
  private readonly entries = new Map<string, Entry>()
  private clock = 0
  private retired = false

  constructor(
    private readonly load: (id: string) => Promise<string | null>,
    private readonly revoke: (url: string) => void,
    private readonly keep: number = 40
  ) {}

  acquire(id: string): { url: Promise<string | null>; result: Promise<ImageLoadResult>; release(): void } {
    let entry = this.entries.get(id)
    // A failed load is not kept: asking for it again starts over, even while
    // another viewer still holds the failure.
    if (entry?.failed) {
      this.entries.delete(id)
      entry = undefined
    }
    if (!entry) {
      const created: Entry = { url: Promise.resolve(null), result: Promise.resolve({ url: null, failed: true }), refs: 0, used: 0, failed: false }
      created.url = this.load(id)
        .catch(() => null)
        .then((url) => {
          created.failed = url === null
          // A viewer can release its reference before a failed load finishes.
          if (created.failed && created.refs === 0 && this.entries.get(id) === created) this.entries.delete(id)
          return url
        })
      created.result = created.url.then((url) => ({ url, failed: url === null }))
      this.entries.set(id, created)
      entry = created
    }
    const held = entry
    held.refs += 1
    held.used = ++this.clock
    let released = false
    return {
      url: held.url,
      result: held.result,
      release: () => {
        if (!released) {
          released = true
          held.refs -= 1
          held.used = ++this.clock
          this.trim()
        }
      }
    }
  }

  // How many URLs are held right now, for tests.
  get size(): number {
    return this.entries.size
  }

  // The backend connection changed. Idle URLs are no longer reusable; active
  // references stay valid until their viewers finish rendering and release them.
  retire(): void {
    this.retired = true
    this.trim()
  }

  private trim(): void {
    const idle = [...this.entries].filter(([, entry]) => entry.refs === 0).sort(([, a], [, b]) => a.used - b.used)
    // A failed load is not worth keeping: the next viewer should try again.
    const excess = this.retired ? idle.length : idle.length - this.keep
    idle.forEach(([id, entry], index) => {
      if (index < excess || entry.failed) {
        this.entries.delete(id)
        void entry.url.then((url) => url && this.revoke(url))
      }
    })
  }
}
