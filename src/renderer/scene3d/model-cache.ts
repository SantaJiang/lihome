interface Entry<T> {
  value: T
  bytes: number
  users: number
}

/** The budget applies to idle entries. Live models may borrow their resources. */
export class ModelCache<T> {
  private entries = new Map<string, Entry<T>>()

  constructor(
    private readonly maxIdleBytes: number,
    private readonly maxIdleEntries: number,
    private readonly dispose: (value: T) => void
  ) {}

  has(key: string) { return this.entries.has(key) }

  add(key: string, value: T, bytes: number) {
    this.entries.set(key, { value, bytes, users: 0 })
  }

  acquire(key: string) {
    const entry = this.entries.get(key)
    if (!entry) return
    entry.users++
    let released = false
    return {
      value: entry.value,
      release: () => {
        if (released) return
        released = true
        if (--entry.users !== 0) return
        this.entries.delete(key)
        this.entries.set(key, entry)
      }
    }
  }

  trim() {
    const idle = [...this.entries].filter(([, entry]) => entry.users === 0)
    let bytes = idle.reduce((total, [, entry]) => total + entry.bytes, 0)
    let count = idle.length
    for (const [key, entry] of idle) {
      if (bytes <= this.maxIdleBytes && count <= this.maxIdleEntries) break
      this.entries.delete(key)
      bytes -= entry.bytes
      count--
      this.dispose(entry.value)
    }
  }
}
