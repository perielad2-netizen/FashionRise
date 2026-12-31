import {
  NewerCanvasError,
  readDocument,
  type CanvasDocument,
} from './model'

const dbName = (userId: string) => `fashionrise-canvas-v2:${userId}`

function openDb(userId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName(userId), 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('designs')) db.createObjectStore('designs')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Canvas storage is unavailable'))
  })
}

export { readDocument }

export async function loadDocument(userId: string): Promise<CanvasDocument | null> {
  const db = await openDb(userId)
  const raw = await new Promise<unknown>((resolve, reject) => {
    const request = db.transaction('designs').objectStore('designs').get('current')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  db.close()
  if (raw == null) return null
  try {
    return readDocument(raw)
  } catch (error) {
    await keepDamaged(userId, raw)
    throw error
  }
}

export async function saveDocument(userId: string, doc: CanvasDocument): Promise<void> {
  const db = await openDb(userId)
  const existing = await new Promise<unknown>((resolve, reject) => {
    const request = db.transaction('designs').objectStore('designs').get('current')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  if (existing && typeof existing === 'object') {
    const version = (existing as { version?: unknown; format?: unknown }).version
    const format = (existing as { format?: unknown }).format
    if (format === 'fashionrise-canvas-v2' && typeof version === 'number' && version > doc.version) {
      db.close()
      throw new NewerCanvasError('This design was saved by a newer Canvas 2.0. The original was left untouched.')
    }
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('designs', 'readwrite')
    tx.objectStore('designs').put(doc, 'current')
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

/** Keep a damaged payload under its own key. The current design is not replaced. */
export async function keepDamaged(userId: string, raw: unknown): Promise<void> {
  const db = await openDb(userId)
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('designs', 'readwrite')
    tx.objectStore('designs').put(raw, `damaged-${Date.now()}`)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}
