const RETRY_MS = 150

/**
 * One tab per project, so two tabs cannot overwrite each other's work. The browser frees
 * the lock when a tab closes or crashes. Without Web Locks the check is skipped.
 */
export class ProjectLock {
  private readonly prefix: string

  constructor(userId: string) {
    this.prefix = `fr.studio-lab:${userId}:`
  }

  /** Returns the function that gives the project free, or null if another tab has it. */
  async take(id: string): Promise<(() => void) | null> {
    if (!navigator.locks) return () => undefined
    // A page that is just being replaced by a reload may hold on for a moment.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const free = await this.tryOnce(id)
      if (free) return free
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
    }
    return null
  }

  async isFree(id: string): Promise<boolean> {
    const free = await this.take(id)
    free?.()
    return free !== null
  }

  private tryOnce(id: string): Promise<(() => void) | null> {
    return new Promise((resolve) => {
      void navigator.locks.request(this.prefix + id, { ifAvailable: true }, (lock) => {
        if (!lock) return resolve(null)
        return new Promise<void>((free) => resolve(free))
      })
    })
  }
}
