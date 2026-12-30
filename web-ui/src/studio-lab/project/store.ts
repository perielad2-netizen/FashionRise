import type { ProjectManifest, SavedStroke } from './format'

export type ProjectSummary = {
  id: string
  name: string
  updatedAt: number
  /** Small picture as a data URL. */
  preview: string | null
  /** The damaged project this one was rescued from. */
  recoveredFrom?: string
}

export type Asset = { id: string; blob: Blob }

export type ProjectSave = {
  manifest: ProjectManifest
  preview: string | null
  newStrokes: SavedStroke[]
  removedStrokes: string[]
  newAssets: Asset[]
  removedAssets: string[]
  /** The manifest as last opened without problems, to fall back on. */
  backup: ProjectManifest | null
}

export type StoredProject = {
  manifest: unknown
  backup: unknown
  strokes: Map<string, SavedStroke>
  assets: Map<string, Blob>
}

const SCHEMA_VERSION = 1
/** Kept among the assets, because a store of its own would need a new schema version. */
const BACKUP = '~backup'

const request = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })

const finished = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new Error('Saving was interrupted.'))
  })

/** Everything of one project, by the first part of its key. */
const allOf = (projectId: string) => IDBKeyRange.bound([projectId], [projectId, []])

/**
 * Projects in this browser, in a database of their own per account. Every save is one
 * transaction, so a crash leaves either the previous version or the new one.
 */
export class ProjectStore {
  private readonly userId: string
  private db: IDBDatabase

  private constructor(userId: string, db: IDBDatabase) {
    this.userId = userId
    this.db = db
  }

  static async open(userId: string): Promise<ProjectStore> {
    return new ProjectStore(userId, await ProjectStore.connect(userId))
  }

  private static async connect(userId: string): Promise<IDBDatabase> {
    const opening = indexedDB.open(`fashionrise-studio-lab:${userId}`, SCHEMA_VERSION)
    opening.onupgradeneeded = () => {
      const db = opening.result
      db.createObjectStore('projects', { keyPath: 'id' })
      db.createObjectStore('summaries', { keyPath: 'id' })
      db.createObjectStore('strokes')
      db.createObjectStore('assets')
    }
    const db = await request(opening)
    // Let a newer version of the page upgrade the database.
    db.onversionchange = () => db.close()
    return db
  }

  /** Browsers sometimes drop the connection, for example after a long time in the background. */
  private async begin(stores: string | string[], mode: IDBTransactionMode = 'readonly'): Promise<IDBTransaction> {
    try {
      return this.db.transaction(stores, mode)
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'InvalidStateError') throw error
      this.db = await ProjectStore.connect(this.userId)
      return this.db.transaction(stores, mode)
    }
  }

  close(): void {
    this.db.close()
  }

  async list(): Promise<ProjectSummary[]> {
    const tx = await this.begin('summaries')
    const all: ProjectSummary[] = await request(tx.objectStore('summaries').getAll())
    return all.sort((a, b) => b.updatedAt - a.updatedAt)
  }

  async load(id: string): Promise<StoredProject | null> {
    const tx = await this.begin(['projects', 'strokes', 'assets'])
    const [manifest, strokes, assetKeys, blobs] = await Promise.all([
      request<unknown>(tx.objectStore('projects').get(id)),
      request<SavedStroke[]>(tx.objectStore('strokes').getAll(allOf(id))),
      request(tx.objectStore('assets').getAllKeys(allOf(id))),
      request<unknown[]>(tx.objectStore('assets').getAll(allOf(id))),
    ])
    if (manifest === undefined) return null
    return {
      manifest,
      strokes: new Map(strokes.map((s) => [s.id, s])),
      ...splitAssets(blobs.map((blob, i) => [(assetKeys[i] as [string, string])[1], blob])),
    }
  }

  async save(save: ProjectSave): Promise<void> {
    const { manifest, preview } = save
    const { id, name, updatedAt, recoveredFrom } = manifest
    const tx = await this.begin(['projects', 'summaries', 'strokes', 'assets'], 'readwrite')
    const done = finished(tx)
    try {
      const strokes = tx.objectStore('strokes')
      for (const stroke of save.newStrokes) strokes.put(stroke, [id, stroke.id])
      for (const strokeId of save.removedStrokes) strokes.delete([id, strokeId])
      const assets = tx.objectStore('assets')
      for (const asset of save.newAssets) assets.put(asset.blob, [id, asset.id])
      for (const assetId of save.removedAssets) assets.delete([id, assetId])
      if (save.backup) assets.put(save.backup, [id, BACKUP])
      tx.objectStore('projects').put(manifest)
      tx.objectStore('summaries').put({
        ...{ id, name, updatedAt, preview },
        ...(recoveredFrom && { recoveredFrom }),
      } satisfies ProjectSummary)
      // Without this a closing page can end before the browser commits by itself.
      tx.commit()
    } catch (error) {
      tx.abort()
      await done.catch(() => undefined)
      throw error
    }
    await done
  }

  async rename(id: string, name: string): Promise<void> {
    const tx = await this.begin(['projects', 'summaries'], 'readwrite')
    const done = finished(tx)
    for (const store of ['projects', 'summaries']) {
      const existing = tx.objectStore(store).get(id)
      existing.onsuccess = () => {
        if (existing.result) tx.objectStore(store).put({ ...existing.result, name })
      }
    }
    await done
  }

  /** Copies the stored records as they are, including parts this version does not know. */
  async duplicate(id: string, copy: { id: string; name: string; now: number }): Promise<void> {
    const tx = await this.begin(['projects', 'summaries', 'strokes', 'assets'], 'readwrite')
    const done = finished(tx)
    const header = { id: copy.id, name: copy.name, updatedAt: copy.now }
    const project = tx.objectStore('projects').get(id)
    project.onsuccess = () => {
      if (project.result) {
        const { recoveredFrom: _, ...rest } = project.result as ProjectManifest
        tx.objectStore('projects').put({ ...rest, ...header, createdAt: copy.now })
      }
    }
    const summary = tx.objectStore('summaries').get(id)
    summary.onsuccess = () => {
      if (!summary.result) return
      const { recoveredFrom: _, ...rest } = summary.result as ProjectSummary
      tx.objectStore('summaries').put({ ...rest, ...header })
    }
    for (const store of ['strokes', 'assets']) {
      const cursor = tx.objectStore(store).openCursor(allOf(id))
      cursor.onsuccess = () => {
        const at = cursor.result
        if (!at) return
        tx.objectStore(store).put(at.value, [copy.id, (at.key as [string, string])[1]])
        at.continue()
      }
    }
    await done
  }

  async remove(id: string): Promise<void> {
    const tx = await this.begin(['projects', 'summaries', 'strokes', 'assets'], 'readwrite')
    const done = finished(tx)
    tx.objectStore('projects').delete(id)
    tx.objectStore('summaries').delete(id)
    tx.objectStore('strokes').delete(allOf(id))
    tx.objectStore('assets').delete(allOf(id))
    await done
  }
}

function splitAssets(entries: [string, unknown][]): Pick<StoredProject, 'assets' | 'backup'> {
  const all = new Map(entries)
  const backup = all.get(BACKUP) ?? null
  all.delete(BACKUP)
  return { backup, assets: all as Map<string, Blob> }
}
