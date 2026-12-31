import type { ArtworkDocument, Reference } from '../engine/artworkDocument'
import type { StudioEngine } from '../engine/studioEngine'
import { recordActivity } from '../engine/interruptions'
import type { FabricFill, StrokeRecord } from '../engine/types'
import type { Size } from '../engine/viewport'
import {
  DEFAULT_CROQUIS_OPACITY,
  hasBackView,
  loadCroquis,
  pictureRect,
  readPicture,
} from './croquis'
import {
  assetsOf,
  FORMAT,
  FormatError,
  loadSide,
  NewerFormatError,
  readManifest,
  saveSide,
  saveStroke,
  SIDES,
  strokeIdsOf,
  strokesIn,
  versionFor,
  type ProjectManifest,
  type SavedReference,
  type SideId,
} from './format'
import { ProjectLock } from './projectLock'
import type { ProjectStore, ProjectSummary, StoredProject } from './store'

const SAVE_AFTER_MS = 1200
/** Work without a pause is saved between two strokes after this long. */
const SAVE_AT_LATEST_MS = 5000
/** While the user is drawing, look again after this. */
const RETRY_WHILE_BUSY_MS = 400
const PREVIEW_EVERY_MS = 20_000
const PREVIEW_SIZE = 360
/** Longest side of an uploaded fabric. */
const FABRIC_EDGE = 1024
/** An unseen side larger than this is kept as vectors only. */
const KEEP_HIDDEN_SIDE_BYTES = 48 * 1024 * 1024

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'failed'

export type SessionState = {
  project: { id: string; name: string; side: SideId } | null
  save: SaveStatus
  /** Why the last save failed. */
  problem: string | null
  reference: Omit<Reference, 'image'> | null
  projects: ProjectSummary[]
}

type Project = {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  size: Size
  side: SideId
  docs: Record<SideId, ArtworkDocument>
  /** The manifest as last read or written, with any sections this version does not know. */
  stored: Partial<ProjectManifest>
  savedStrokes: Set<string>
  /** Imported pictures by id, and which of them are already stored. */
  assets: Map<string, Blob>
  savedAssets: Set<string>
  /** The manifest as opened. The first save keeps it as a backup, with all it needs. */
  backup: ProjectManifest | null
  backupSaved?: boolean
  /** Sum of both sides' revisions, and of changes outside the documents. */
  savedRevision: number
  ownRevision: number
  preview: { picture: string | null; stale: boolean; at: number }
  /** References whose picture could not be loaded now; they are saved unchanged. */
  unloaded: Partial<Record<SideId, SavedReference>>
  /** Lets other tabs open the project. */
  unlock: () => void
}

const ELSEWHERE = 'This design is open in another tab. Close it there first.'

type OpenedProject = Omit<Project, 'unlock'> & { missing: number }

type StartResult = 'new' | 'open' | 'recovered' | 'list'

/** What survives a crash, in localStorage. */
type Marker = {
  last: string | null
  /** The page was in front when this was written, so it did not close normally. */
  open: boolean
  /** Set while a project loads. If it is still set at the next start, loading it failed. */
  loading: string | null
}

/**
 * Keeps one project open in the engine and saved in the browser. It only ever looks at
 * its own two documents, so test pages shown by the device test are never saved.
 */
export class ProjectSession {
  private readonly engine: StudioEngine
  private readonly store: ProjectStore
  private readonly userId: string
  private readonly lock: ProjectLock
  private readonly listeners = new Set<() => void>()
  private readonly abort = new AbortController()
  private readonly stopWatching: () => void
  private project: Project | null = null
  private state: SessionState = { project: null, save: 'saved', problem: null, reference: null, projects: [] }
  private saveTimer: ReturnType<typeof setTimeout> | null = null
  private unsavedSince: number | null = null
  /** Storage work runs one at a time, in order. */
  private queue: Promise<unknown> = Promise.resolve()
  private marker: Marker
  private started: Promise<StartResult> | null = null

  constructor(engine: StudioEngine, store: ProjectStore, userId: string) {
    this.engine = engine
    this.store = store
    this.userId = userId
    this.lock = new ProjectLock(userId)
    this.marker = this.readMarker()
    this.stopWatching = engine.subscribe(this.onEngineChange)
    const { signal } = this.abort
    document.addEventListener('visibilitychange', this.onVisibility, { signal })
    window.addEventListener('pagehide', this.onVisibility, { signal })
    window.addEventListener('pageshow', this.onVisibility, { signal })
  }

  // --- React bridge ----------------------------------------------------------

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  readonly getState = (): SessionState => this.state

  private publish(patch: Partial<SessionState>): void {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }

  private publishProject(): void {
    const { project } = this
    const reference = project?.docs[project.side].reference
    this.publish({
      project: project && { id: project.id, name: project.name, side: project.side },
      reference: reference
        ? {
            source: reference.source,
            rect: reference.rect,
            opacity: reference.opacity,
            visible: reference.visible,
          }
        : null,
    })
  }

  // --- Starting and recovery -------------------------------------------------

  /**
   * Reopen what the user was working on. Returns 'list' when they should choose
   * themselves, for example because the last project never finished loading.
   */
  start(): Promise<StartResult> {
    return (this.started ??= this.begin())
  }

  private async begin(): Promise<StartResult> {
    // Ask the browser not to clear drawings when it runs low on space.
    void navigator.storage?.persist?.()
    await this.refreshList()
    const { last, open: crashed, loading } = this.marker
    this.writeMarker({ open: document.visibilityState === 'visible', loading: null })
    const { projects } = this.state
    if (projects.length === 0) {
      await this.create()
      return 'new'
    }
    const target = projects.find((p) => p.id === last)
    if (loading) {
      this.engine.setNotice('The last project did not finish opening. Choose a project to continue.')
      return 'list'
    }
    if (!target) return 'list'
    try {
      await this.open(target.id)
    } catch (error) {
      this.engine.setNotice(messageOf(error))
      return 'list'
    }
    return crashed ? 'recovered' : 'open'
  }

  private get markerKey(): string {
    return `fr.studio-lab:${this.userId}`
  }

  private readMarker(): Marker {
    const empty = { last: null, open: false, loading: null }
    try {
      return { ...empty, ...(JSON.parse(localStorage.getItem(this.markerKey) ?? '{}') as Partial<Marker>) }
    } catch {
      return empty
    }
  }

  private writeMarker(patch: Partial<Marker>): void {
    this.marker = { ...this.marker, ...patch }
    try {
      localStorage.setItem(this.markerKey, JSON.stringify(this.marker))
    } catch {
      // Only the shortcut to the last project is lost.
    }
  }

  private readonly onVisibility = (event: Event): void => {
    const visible = event.type !== 'pagehide' && document.visibilityState === 'visible'
    this.writeMarker({ open: visible })
    if (visible) return
    // The page may be closed without another chance to save, so the drawing goes first.
    void this.saveNow(true)
  }

  // --- Projects --------------------------------------------------------------

  async refreshList(): Promise<void> {
    this.publish({ projects: await this.store.list() })
  }

  async create(size: Size = this.engine.getState().documentSize, croquis: string | null = null): Promise<void> {
    await this.leave()
    const now = Date.now()
    const id = crypto.randomUUID()
    const unlock = await this.lock.take(id)
    const project: Project = {
      id,
      name: this.freeName('Untitled design'),
      createdAt: now,
      updatedAt: now,
      size,
      side: 'front',
      docs: { front: this.engine.createDocument(size), back: this.engine.createDocument(size) },
      stored: {},
      savedStrokes: new Set(),
      assets: new Map(),
      savedAssets: new Set(),
      backup: null,
      savedRevision: -1,
      ownRevision: 0,
      preview: { picture: null, stale: true, at: 0 },
      unloaded: {},
      unlock: unlock ?? (() => undefined),
    }
    this.show(project)
    if (croquis) await this.setCroquis(croquis)
    await this.saveNow(true)
    await this.refreshList()
  }

  async open(id: string): Promise<void> {
    if (this.project?.id === id) return
    // Taken before the current project is put away, so a refusal changes nothing.
    const unlock = await this.lock.take(id)
    if (!unlock) throw new Error(ELSEWHERE)
    this.engine.setNotice(null)
    this.writeMarker({ loading: id })
    let project: Project
    let rescued: ProjectSummary | undefined
    try {
      const stored = await this.queued(() => this.store.load(id))
      if (!stored) throw new Error('This project no longer exists.')
      const { missing, ...content } = await this.readBest(id, stored)
      project = { ...content, unlock }
      const isDamaged = missing > 0 || content.stored !== stored.manifest
      if (isDamaged) {
        rescued = this.state.projects.find((p) => p.recoveredFrom === id)
        if (rescued) for (const side of SIDES) project.docs[side].dispose()
        else project = await this.rescue(project, missing)
      }
      if (!rescued) try {
        await this.leave()
        await project.docs[project.side].restorePixels()
      } catch (error) {
        for (const side of SIDES) project.docs[side].dispose()
        project.unlock()
        throw error
      }
    } catch (error) {
      unlock()
      throw error
    } finally {
      this.writeMarker({ loading: null })
    }
    if (rescued) {
      unlock()
      await this.open(rescued.id)
      this.engine.setNotice('That design is damaged, so its recovered copy was opened instead.')
      return
    }
    this.show(project)
    if (project.id !== id) await this.saveNow(true)
    await this.refreshList()
  }

  /**
   * A damaged project is never written to again. What can be read continues as a new
   * project, so nothing that might still be saved from the original is lost.
   */
  private async rescue(project: Project, missing: number): Promise<Project> {
    const id = crypto.randomUUID()
    const unlock = await this.lock.take(id)
    project.unlock()
    this.engine.setNotice(
      (missing > 0
        ? `${missing} ${missing === 1 ? 'stroke' : 'strokes'} could not be read.`
        : 'The latest version could not be read, so an earlier one was opened.') +
        ' This is a recovered copy. The original was left as it is.',
    )
    return {
      ...project,
      id,
      name: this.freeName(`${project.name} (recovered)`),
      stored: { ...project.stored, recoveredFrom: project.id },
      savedStrokes: new Set(),
      savedAssets: new Set(),
      backup: null,
      savedRevision: -1,
      preview: { picture: null, stale: true, at: 0 },
      unlock: unlock ?? (() => undefined),
    }
  }

  /** The project as saved, or its backup if the description itself cannot be read. */
  private async readBest(id: string, stored: StoredProject): Promise<OpenedProject> {
    try {
      return await this.read(stored, stored.manifest)
    } catch (error) {
      if (!(error instanceof FormatError) || error instanceof NewerFormatError || !stored.backup) throw error
      try {
        const backup = readManifest(stored.backup)
        // It may have been renamed since.
        const name = this.state.projects.find((p) => p.id === id)?.name ?? backup.name
        return await this.read(stored, { ...backup, id, name })
      } catch {
        throw error
      }
    }
  }

  private async read({ strokes, assets }: StoredProject, raw: unknown): Promise<OpenedProject> {
    const manifest = readManifest(raw)
    const size = { width: manifest.canvas.width, height: manifest.canvas.height }
    const docs = {} as Record<SideId, ArtworkDocument>
    const unloaded: Project['unloaded'] = {}
    let missing = 0
    for (const side of SIDES) {
      const saved = manifest.sides[side]
      const doc = this.engine.createDocument(size)
      const loaded = loadSide(saved, strokes)
      missing += loaded.missing
      doc.loadLayers(loaded.layers, saved.activeLayerId, saved.regions)
      docs[side] = doc
      if (saved.reference) {
        try {
          doc.reference = await this.readReference(saved.reference, side, size, assets)
        } catch {
          unloaded[side] = saved.reference
          this.engine.setNotice('The reference picture could not be loaded.')
        }
      }
    }
    const { id, name, createdAt, updatedAt, activeSide } = manifest
    return {
      ...{ id, name, createdAt, updatedAt, size, docs, side: activeSide, stored: manifest },
      missing,
      // Including those only the previous backup needed, so the next save clears them away.
      savedStrokes: new Set(strokes.keys()),
      assets: new Map(assets),
      savedAssets: new Set(assets.keys()),
      backup: manifest,
      savedRevision: docs.front.revision + docs.back.revision,
      ownRevision: 0,
      preview: {
        picture: this.state.projects.find((p) => p.id === id)?.preview ?? null,
        stale: false,
        at: 0,
      },
      unloaded,
    }
  }

  private async readReference(
    saved: SavedReference,
    side: SideId,
    page: Size,
    assets: ReadonlyMap<string, Blob>,
  ): Promise<Reference | null> {
    const { source, rect, opacity, visible } = saved
    if (source.kind === 'croquis') {
      const figure = await loadCroquis(source.id, side, page)
      return figure && { ...figure, rect, opacity, visible }
    }
    const blob = assets.get(source.assetId)
    if (!blob) throw new Error('missing picture')
    return { source, image: await createImageBitmap(blob), rect, opacity, visible }
  }

  private show(project: Project): void {
    const shown = this.engine.openDocument(project.docs[project.side])
    if (!this.project) shown.dispose()
    this.project = project
    void this.loadFabrics(project)
    this.engine.fit()
    this.writeMarker({ last: project.id })
    this.publish({ save: 'saved', problem: null })
    this.publishProject()
  }

  /** Uploaded fabrics show as a plain colour until their picture is there. */
  private async loadFabrics(project: Project): Promise<void> {
    const wanted = new Set(
      SIDES.flatMap((s) => project.docs[s].layers).flatMap(({ fill }) =>
        fill?.fabric?.source.kind === 'import' ? [fill.fabric.source.assetId] : [],
      ),
    )
    let lost = false
    for (const id of wanted) {
      const image = await createImageBitmap(project.assets.get(id) ?? new Blob()).catch(() => null)
      if (this.project !== project) return image?.close()
      if (image) this.engine.fabrics.addUpload(id, image)
      else lost = true
    }
    if (wanted.size > 0) this.engine.repaintSoon()
    if (lost) this.engine.setNotice('An uploaded fabric could not be loaded, so its garment shows a plain color.')
  }

  /** Keeps an uploaded fabric with the project and gets it ready to use. */
  async importFabric(file: Blob, name: string): Promise<FabricFill | null> {
    const { project } = this
    if (!project) return null
    const { image, blob } = await readPicture(file, FABRIC_EDGE)
    if (this.project !== project) return null
    const assetId = crypto.randomUUID()
    project.assets.set(assetId, blob)
    const repeat = this.engine.addFabric(assetId, image)
    return {
      ...{ source: { kind: 'import', assetId, name }, tint: null, repeat },
      ...{ scale: 1, angle: 0, x: 0, y: 0, opacity: 1 },
    }
  }

  /** Save and put away the open project. The engine gets a blank page meanwhile. */
  private async leave(): Promise<void> {
    if (!this.project) return
    await this.saveNow(true)
    const { project } = this
    if (this.revision(project) !== project.savedRevision) {
      throw new Error('The open design could not be saved, so it stays open.')
    }
    this.putAway(project)
  }

  private putAway(project: Project): void {
    this.cancelSave()
    this.project = null
    this.engine.openDocument(this.engine.createDocument(project.size))
    this.engine.fabrics.forgetUploads()
    for (const side of SIDES) project.docs[side].dispose()
    project.unlock()
    this.publishProject()
  }

  async rename(id: string, name: string): Promise<void> {
    const trimmed = name.trim().slice(0, 80)
    if (!trimmed) return
    if (this.project?.id === id) {
      this.project.name = trimmed
      this.project.ownRevision += 1
      this.publishProject()
      await this.saveNow()
    } else {
      if (!(await this.lock.isFree(id))) throw new Error(ELSEWHERE)
      await this.queued(() => this.store.rename(id, trimmed))
    }
    await this.refreshList()
  }

  async duplicate(id: string): Promise<void> {
    if (this.project?.id === id) await this.saveNow(true)
    const source = this.state.projects.find((p) => p.id === id)
    const name = this.freeName(`${source?.name ?? 'Design'} copy`)
    await this.queued(() => this.store.duplicate(id, { id: crypto.randomUUID(), name, now: Date.now() }))
    await this.refreshList()
  }

  /**
   * Deletes for good. Deleting the open project opens the next one, or a new one. If
   * that fails no project is open, and the user has to choose.
   */
  async remove(id: string): Promise<void> {
    const open = this.project?.id === id ? this.project : null
    if (!open && !(await this.lock.isFree(id))) throw new Error(ELSEWHERE)
    await this.queued(async () => {
      await this.store.remove(id)
      if (open) this.putAway(open)
    })
    await this.refreshList()
    if (this.project) return
    const next = this.state.projects[0]
    if (next) await this.open(next.id)
    else await this.create()
  }

  private freeName(base: string): string {
    const taken = new Set(this.state.projects.map((p) => p.name))
    let name = base
    for (let n = 2; taken.has(name); n += 1) name = `${base} ${n}`
    return name
  }

  // --- Front, back and reference ---------------------------------------------

  async switchSide(side: SideId): Promise<void> {
    const { project } = this
    if (!project || project.side === side) return
    const next = project.docs[side]
    await next.restorePixels()
    if (this.project !== project) return
    const previous = this.engine.openDocument(next)
    project.side = side
    project.ownRevision += 1
    if (previous.layerByteSize() > KEEP_HIDDEN_SIDE_BYTES) previous.dropPixels()
    else previous.dropHistoryPixels()
    this.publishProject()
    this.planSave()
  }

  /** Put a figure behind both sides. A picture the user imported stays where it is. */
  async setCroquis(id: string): Promise<void> {
    const { project } = this
    if (!project) return
    const current = project.docs[project.side].reference
    const look = current
      ? { opacity: current.opacity, visible: true }
      : { opacity: DEFAULT_CROQUIS_OPACITY, visible: true }
    const figures = await Promise.all(SIDES.map((side) => loadCroquis(id, side, project.size)))
    if (this.project !== project) return
    SIDES.forEach((side, i) => {
      const doc = project.docs[side]
      const kind = (doc.reference ?? project.unloaded[side])?.source.kind
      if (side !== project.side && kind === 'import') return
      delete project.unloaded[side]
      const figure = figures[i]
      doc.setReference(figure ? { ...figure, ...look } : null)
    })
    if (!hasBackView(id)) this.engine.setNotice('This pose has no back view, so the back stays blank.')
    this.referenceChanged()
  }

  async importReference(file: Blob, name: string): Promise<void> {
    const { project } = this
    if (!project) return
    const { image, blob } = await readPicture(file)
    if (this.project !== project) return
    const assetId = crypto.randomUUID()
    project.assets.set(assetId, blob)
    delete project.unloaded[project.side]
    project.docs[project.side].setReference({
      source: { kind: 'import', assetId, name },
      image,
      rect: pictureRect(image, project.size),
      opacity: DEFAULT_CROQUIS_OPACITY,
      visible: true,
    })
    this.referenceChanged()
  }

  /** A blank page: no figure on either side, and no picture on this one. */
  clearReference(): void {
    const { project } = this
    if (!project) return
    for (const side of SIDES) {
      const doc = project.docs[side]
      const kind = (doc.reference ?? project.unloaded[side])?.source.kind
      if (side !== project.side && kind === 'import') continue
      delete project.unloaded[side]
      doc.setReference(null)
    }
    this.referenceChanged()
  }

  /** The figure looks the same on both sides; an imported picture belongs to one. */
  updateReference(patch: Partial<Pick<Reference, 'opacity' | 'visible'>>): void {
    const { project } = this
    const current = project?.docs[project.side].reference
    if (!project || !current) return
    for (const side of SIDES) {
      const doc = project.docs[side]
      const { reference } = doc
      if (!reference) continue
      if (side !== project.side && reference.source.kind !== current.source.kind) continue
      if (side !== project.side && current.source.kind === 'import') continue
      doc.setReference({ ...reference, ...patch })
    }
    this.referenceChanged()
  }

  private referenceChanged(): void {
    this.engine.refresh()
    this.publishProject()
  }

  // --- Saving ----------------------------------------------------------------

  private revision(project: Project): number {
    return project.docs.front.revision + project.docs.back.revision + project.ownRevision
  }

  private readonly onEngineChange = (): void => {
    if (this.project && this.revision(this.project) !== this.project.savedRevision) this.planSave()
  }

  private planSave(retry = false): void {
    this.cancelSave()
    this.unsavedSince ??= performance.now()
    const latest = this.unsavedSince + SAVE_AT_LATEST_MS - performance.now()
    const delay = retry ? RETRY_WHILE_BUSY_MS : Math.max(0, Math.min(SAVE_AFTER_MS, latest))
    if (this.state.save === 'saved') this.publish({ save: 'unsaved' })
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      if (this.engine.isBusy) this.planSave(true)
      else void this.saveNow().catch(() => undefined)
    }, delay)
  }

  private cancelSave(): void {
    if (this.saveTimer !== null) clearTimeout(this.saveTimer)
    this.saveTimer = null
  }

  private queued<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work, work)
    this.queue = result.catch(() => undefined)
    return result
  }

  /** Save now if anything changed. Never throws; the result is in `save` and `problem`. */
  saveNow(freshPreview = false): Promise<void> {
    this.cancelSave()
    return this.queued(() => this.write(freshPreview))
  }

  private async write(freshPreview: boolean): Promise<void> {
    const { project } = this
    if (!project) return
    const changed = this.revision(project) !== project.savedRevision
    const now = Date.now()
    const { preview } = project
    const wanted = freshPreview ? changed || preview.stale : changed && now - preview.at > PREVIEW_EVERY_MS
    if (changed && !(await this.storeProject(project, now, null))) return
    const canDraw =
      !this.engine.isDisposed &&
      !this.engine.isBusy &&
      this.engine.document === project.docs[project.side] &&
      (project.side === 'front' || preview.picture === null)
    // It takes a moment and may wait for a fabric, so the drawing itself is already safe.
    const picture = wanted && canDraw ? await this.drawPreview() : null
    // A stroke started meanwhile comes first. The picture stays marked as old and is made again.
    if (picture && !this.engine.isBusy && !(await this.storeProject(project, now, picture))) return
    this.settle(project, 'saved')
  }

  /** One transaction with everything that changed. False if it failed. */
  private async storeProject(project: Project, now: number, picture: string | null): Promise<boolean> {
    this.publish({ save: 'saving' })
    const revision = this.revision(project)
    const startedAt = performance.now()
    const { preview } = project
    const { id, name, createdAt, size, side, docs } = project
    if (revision !== project.savedRevision) project.updatedAt = now
    const sides = {
      front: saveSide(docs.front, project.stored.sides?.front),
      back: saveSide(docs.back, project.stored.sides?.back),
    }
    const manifest: ProjectManifest = {
      ...project.stored,
      ...{ format: FORMAT, version: versionFor(sides), id, name, createdAt, updatedAt: project.updatedAt },
      canvas: { ...project.stored.canvas, ...size },
      activeSide: side,
      sides,
    }
    for (const s of SIDES) manifest.sides[s].reference ??= project.unloaded[s] ?? null
    const strokes = new Map(SIDES.flatMap((s) => [...strokesOf(docs[s])]).map((s) => [s.id, s]))
    const kept = [manifest, ...(project.backup ? [project.backup] : [])].flatMap((m) => SIDES.map((s) => m.sides[s]))
    const strokeIds = new Set(kept.flatMap(strokeIdsOf))
    const assetIds = new Set(kept.flatMap(assetsOf))
    try {
      const saving = this.store.save({
        manifest,
        preview: picture ?? preview.picture,
        newStrokes: [...strokes.values()].filter((s) => !project.savedStrokes.has(s.id)).map(saveStroke),
        removedStrokes: [...project.savedStrokes].filter((s) => !strokeIds.has(s)),
        newAssets: [...assetIds]
          .filter((a) => !project.savedAssets.has(a) && project.assets.has(a))
          .map((a) => ({ id: a, blob: project.assets.get(a)! })),
        removedAssets: [...project.savedAssets].filter((a) => !assetIds.has(a)),
        backup: project.backupSaved ? null : project.backup,
      })
      recordActivity('saving', startedAt)
      await saving
      project.preview = picture ? { picture, stale: false, at: now } : { ...preview, stale: true }
    } catch (error) {
      const full = error instanceof DOMException && error.name === 'QuotaExceededError'
      const problem = full
        ? 'This device has no space left for the drawing.'
        : `The drawing could not be saved. ${messageOf(error)}`
      this.settle(project, 'failed', problem)
      return false
    }
    project.stored = manifest
    project.backupSaved = true
    project.savedStrokes = new Set([...project.savedStrokes, ...strokes.keys()].filter((s) => strokeIds.has(s)))
    project.savedAssets = assetIds
    project.savedRevision = revision
    return true
  }

  private settle(project: Project, save: SaveStatus, problem: string | null = null): void {
    if (this.project !== project) return
    if (save === 'saved') {
      this.unsavedSince = null
      if (this.revision(project) !== project.savedRevision) this.planSave()
    }
    this.publish({ save: save === 'saved' && this.saveTimer !== null ? 'unsaved' : save, problem })
  }

  /** Null when there is no memory for it, which must not stop the drawing from being saved. */
  private async drawPreview(): Promise<string | null> {
    try {
      await this.engine.fabricsReady()
      const canvas = this.engine.drawPreview(PREVIEW_SIZE)
      // Encoding in the background, because `toDataURL` would hold up the next stroke.
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8))
      canvas.width = 0
      canvas.height = 0
      return blob && (await dataUrl(blob))
    } catch {
      return null
    }
  }

  async dispose(): Promise<void> {
    this.stopWatching()
    this.abort.abort()
    this.listeners.clear()
    this.writeMarker({ open: false })
    const { project } = this
    await this.saveNow()
    this.project = null
    project?.unlock()
    if (project) for (const side of SIDES) if (side !== project.side) project.docs[side].dispose()
    this.store.close()
  }
}

function* strokesOf(doc: ArtworkDocument): Generator<StrokeRecord> {
  for (const layer of doc.layers) yield* strokesIn(layer.items)
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.'
}
