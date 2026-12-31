// Live list changes received while a list request is in flight: the request's snapshot is merged
// over them, so a stale list cannot revert a newer conversation or task.

interface ListChange<T> {
  at: number
  value: T | null
}

export class LiveListUpdates<T extends { id: string }> {
  private revision: number = 0
  private latest: Map<string, ListChange<T>> = new Map<string, ListChange<T>>()

  changed(value: T): void {
    this.revision += 1
    this.latest.set(value.id, { at: this.revision, value: value })
  }

  deleted(id: string): void {
    this.revision += 1
    this.latest.set(id, { at: this.revision, value: null })
  }

  // Read before the request; the returned merge keeps every change recorded after that point.
  snapshot(): (list: T[]) => Map<string, T> {
    const requested = this.revision
    return (list: T[]): Map<string, T> => {
      const merged = new Map<string, T>()
      for (const value of list) merged.set(value.id, value)
      this.latest.forEach((change: ListChange<T>, id: string) => {
        if (change.at <= requested) return
        if (change.value === null) merged.delete(id)
        else merged.set(id, change.value)
      })
      return merged
    }
  }
}
