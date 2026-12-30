/**
 * One tab per project, so two tabs cannot overwrite each other's work. The browser frees
 * the lock when a tab closes or crashes. Without Web Locks the check is skipped.
 */
export class ProjectLock {
  private readonly prefix: string
  private held: { id: string; free: () => void } | null = null

  constructor(userId: string) {
    this.prefix = `fr.studio-lab:${userId}:`
  }

  /** A page that is just being replaced by a reload may hold on for a moment. */
  async isFree(id: string): Promise<boolean> {
    if (!navigator.locks || this.held?.id === id) return true
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const free = await navigator.locks.request(
        this.prefix + id,
        { ifAvailable: true },
        (lock) => lock !== null,
      )
      if (free) return true
      await new Promise((resolve) => setTimeout(resolve, 150))
    }
    return false
  }

  async acquire(id: string): Promise<void> {
    this.release()
    if (!navigator.locks) return
    await new Promise<void>((ready) => {
      void navigator.locks.request(this.prefix + id, { ifAvailable: true }, (lock) => {
        ready()
        if (!lock) return
        return new Promise<void>((free) => {
          this.held = { id, free }
        })
      })
    })
  }

  release(): void {
    this.held?.free()
    this.held = null
  }
}
