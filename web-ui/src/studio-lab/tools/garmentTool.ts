import { MAX_LAYERS, type ArtworkDocument, type LabLayer } from '../engine/artworkDocument'
import { ringArea, ringsBounds, type Rings } from '../engine/shapes'
import type { AreaProblem, AreaSettings, AreaStep } from '../engine/smartFill'
import type { FingerTool, StudioEngine } from '../engine/studioEngine'
import {
  createId,
  type FabricFill,
  type FabricId,
  type GarmentRegion,
  type LayerFill,
} from '../engine/types'
import type { Point } from '../engine/viewport'

export type SampleSource = 'visible' | 'active'

/** A garment being found or reshaped. Nothing in the drawing changes until it is kept. */
export type GarmentDraft = {
  regionId: string
  isNew: boolean
  /** Its outline before these changes. */
  base: Rings | null
  steps: AreaStep[]
  rings: Rings
  problem: AreaProblem | null
  /** The step the problem is about. */
  failed: number | null
  /** The painted layer that gets a new colour. */
  above: LabLayer | null
  allowOpen: boolean
}

export type GarmentToolState = {
  open: boolean
  color: string
  shape: 'tap' | 'lasso'
  mode: 'add' | 'remove'
  source: SampleSource
  settings: AreaSettings
  draft: GarmentDraft | null
  selectedId: string | null
  /** The next tap starts a new garment, even on top of another one. */
  startNew: boolean
  /** A finger moves the fabric of the selected garment. */
  placing: boolean
  finding: boolean
}

export const GAP_MAX = 100
export const EDGE_MAX = 24
export const SMOOTH_MAX = 24
const DEFAULT_SETTINGS: AreaSettings = { tolerance: 0.35, gap: 24, grow: 0, smooth: 2 }
const DEFAULT_COLOR = '#7fa6cf'
/** A finger that moves further, in CSS pixels, did not tap. */
const TAP_SLOP = 12
/** Lasso points closer together than this, in CSS pixels, add nothing. */
const LASSO_STEP = 2
/** Smaller loops are slips. In CSS pixels squared. */
const LASSO_MIN_AREA = 120
/** These have a colour of their own that people expect. Others take over the garment's colour. */
const OWN_COLOR: ReadonlySet<FabricId> = new Set(['denim', 'leather'])

export const plainFill = (color: string): LayerFill => ({ color, fabric: null, lining: false })

/** Finds, shapes and colours garments. Drawing is off while it is open. */
export class GarmentTool implements FingerTool {
  private readonly engine: StudioEngine
  private readonly listeners = new Set<() => void>()
  private readonly unsubscribe: () => void
  private state: GarmentToolState = {
    ...{ open: false, color: DEFAULT_COLOR, shape: 'tap', mode: 'add', source: 'visible' },
    ...{ settings: DEFAULT_SETTINGS, draft: null, selectedId: null, startNew: false, placing: false, finding: false },
  }
  private doc: ArtworkDocument
  /** What the worker's copy of the drawing was made from. */
  private sampled: unknown[] | null = null
  private request = 0
  private working = false
  private down: Point | null = null
  private last: Point | null = null
  /** Where the fabric was before the finger moved it. */
  private grabbed: Point | null = null
  /** The step the user has just made, as long as nothing else was changed since. */
  private newest: AreaStep | null = null
  private wandered = false
  private ring: number[] = []
  /** Follows the lasso without a React update per point. */
  private onLasso: ((points: readonly number[]) => void) | null = null

  constructor(engine: StudioEngine) {
    this.engine = engine
    this.doc = engine.document
    this.unsubscribe = engine.subscribe(this.onEngineChange)
  }

  dispose(): void {
    this.unsubscribe()
    this.listeners.clear()
    if (this.engine.tool === this) this.engine.tool = null
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  followLasso(listener: (points: readonly number[]) => void): () => void {
    this.onLasso = listener
    return () => {
      this.onLasso = null
    }
  }

  readonly getState = (): GarmentToolState => this.state

  private set(patch: Partial<GarmentToolState>): void {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }

  // --- Opening, choosing and leaving -----------------------------------------

  open(): void {
    if (this.state.open) return
    this.doc = this.engine.document
    this.engine.tool = this
    this.set({ open: true, draft: null, startNew: false, placing: false })
    // The garment of the active layer is the one being worked on.
    this.select(this.doc.activeLayer.regionId)
  }

  close(): void {
    if (!this.state.open) return
    this.dropDraft()
    this.engine.tool = null
    this.engine.focusGarment(null)
    this.forgetPicture()
    this.set({ open: false, selectedId: null, startNew: false, placing: false })
  }

  /** Undo, redo, another side or another project may take away what is being worked on. */
  private readonly onEngineChange = (): void => {
    const { doc, state } = this
    if (this.engine.document !== doc) {
      this.doc = this.engine.document
      this.request += 1
      this.forgetPicture()
      if (state.open) this.set({ draft: null, selectedId: null, startNew: false, placing: false, finding: false })
      return
    }
    if (!state.open || state.draft) return
    if (state.placing && !this.selectedFill?.fabric) this.set({ placing: false })
    const region = doc.region(state.selectedId)
    if (state.selectedId && !region) this.select(null)
    else if (region) this.engine.focusGarment(region.rings, doc.fillLayer(region.id)?.id ?? null)
  }

  private forgetPicture(): void {
    this.sampled = null
    void this.engine.worker.setPicture(null)
  }

  select(id: string | null): void {
    const region = this.doc.region(id)
    this.set({ selectedId: region?.id ?? null, placing: false, startNew: false, mode: 'add' })
    this.engine.focusGarment(region?.rings ?? null, region ? (this.doc.fillLayer(region.id)?.id ?? null) : null)
  }

  /** A pocket lies on the trousers, so this must not choose the garment under the finger. */
  startAnother(): void {
    this.select(null)
    this.set({ startNew: true })
  }

  get selected(): GarmentRegion | null {
    return this.doc.region(this.state.selectedId) ?? null
  }

  get selectedFill(): LayerFill | null {
    return this.doc.fillLayer(this.state.selectedId ?? '')?.fill ?? null
  }

  setOptions(patch: Partial<Pick<GarmentToolState, 'shape' | 'mode' | 'placing'>>): void {
    this.set(patch)
  }

  // --- One finger on the page ------------------------------------------------

  start(point: Point): boolean {
    this.down = point
    this.last = point
    this.wandered = false
    this.ring = this.isLasso ? [point.x, point.y] : []
    const fabric = this.state.placing ? this.selectedFill?.fabric : null
    this.grabbed = fabric ? { x: fabric.x, y: fabric.y } : null
    return true
  }

  move(point: Point): void {
    const { last, down, grabbed } = this
    if (!last || !down) return
    if (this.distance(down, point) > TAP_SLOP) this.wandered = true
    if (this.state.placing) {
      // A second finger may still land, and then this was the start of a zoom.
      if (this.wandered && grabbed) this.setFabric({ x: grabbed.x + point.x - down.x, y: grabbed.y + point.y - down.y })
    } else if (this.isLasso) {
      if (this.distance(last, point) < LASSO_STEP) return
      this.ring.push(point.x, point.y)
      this.last = point
      this.onLasso?.(this.ring)
    }
  }

  end(): void {
    const { down, last, ring } = this
    this.release()
    if (!down || !last || this.state.placing) return
    if (ring.length > 0) {
      const scale = this.engine.cssScale
      if (ring.length < 6 || Math.abs(ringArea(Float32Array.from(ring))) * scale * scale < LASSO_MIN_AREA) {
        if (!this.wandered) this.selectAt(down)
        return
      }
      this.addStep({ mode: this.state.mode, kind: 'lasso', ring: Float32Array.from(ring) })
      return
    }
    if (!this.wandered) this.tap(down)
  }

  cancel(): void {
    if (this.grabbed && this.wandered && this.state.placing) this.setFabric(this.grabbed)
    this.release()
  }

  private release(): void {
    this.down = null
    this.last = null
    this.grabbed = null
    this.ring = []
    this.onLasso?.([])
  }

  private get isLasso(): boolean {
    return this.state.shape === 'lasso' && !this.state.placing
  }

  private distance(a: Point, b: Point): number {
    return Math.hypot(a.x - b.x, a.y - b.y) * this.engine.cssScale
  }

  private tap(point: Point): void {
    const { width, height } = this.doc
    if (point.x < 0 || point.y < 0 || point.x >= width || point.y >= height) return
    if (!this.selectAt(point)) this.addStep({ mode: this.state.mode, kind: 'tap', x: point.x, y: point.y })
  }

  /** Chooses the garment under the finger, unless a new one is being made. */
  private selectAt(point: Point): boolean {
    if (this.state.draft || this.state.startNew) return false
    const existing = this.engine.regionAt(point)
    if (existing && existing.id !== this.state.selectedId) this.select(existing.id)
    return existing !== null
  }

  // --- Shaping ---------------------------------------------------------------

  /** Change the outline of the selected garment. */
  reshape(): void {
    const { selected } = this
    if (!selected) return
    this.setDraft({
      ...{ regionId: selected.id, isNew: false, base: selected.rings, steps: [], rings: selected.rings },
      ...{ problem: null, failed: null, above: null, allowOpen: false },
    })
    // Edges were already refined when the garment was made.
    this.set({ mode: 'add', placing: false, settings: { ...this.state.settings, grow: 0, smooth: 0 } })
  }

  private addStep(step: AreaStep): void {
    let { draft } = this.state
    if (!draft) {
      // Said now and not after the work of shaping it.
      if (this.doc.layers.length >= MAX_LAYERS) return this.engine.explainLayerLimit()
      if (step.mode === 'remove') this.set({ mode: 'add' })
      draft = {
        ...{ regionId: createId('garment'), isNew: true, base: null, steps: [], rings: [] },
        ...{ problem: null, failed: null, above: null, allowOpen: false },
      }
      step = { ...step, mode: 'add' }
      this.set({ settings: { ...this.state.settings, grow: 0, smooth: DEFAULT_SETTINGS.smooth } })
    }
    // A tap that found nothing is replaced by the next one.
    const { failed } = draft
    const steps = [...draft.steps.filter((_, i) => i !== failed), step]
    this.newest = step
    this.set({ draft: { ...draft, steps, problem: null, failed: null }, startNew: false, placing: false })
    this.find()
  }

  /** Takes back the last step of a draft. False if there is none, so the drawing's own undo applies. */
  undo(): boolean {
    const { draft } = this.state
    if (!draft) return false
    if (draft.steps.length <= 1 && draft.isNew) this.discard()
    else if (draft.steps.length === 0) this.discard()
    else {
      this.set({ draft: { ...draft, steps: draft.steps.slice(0, -1), problem: null, failed: null } })
      this.newest = null
      this.find()
    }
    return true
  }

  refine(patch: Partial<AreaSettings>): void {
    this.newest = null
    this.set({ settings: { ...this.state.settings, ...patch } })
    if (this.state.draft) this.find()
  }

  setSource(source: SampleSource): void {
    this.newest = null
    this.set({ source })
    if (this.state.draft) this.find()
  }

  /** Accept an area that is open to the page. */
  fillAnyway(): void {
    const { draft } = this.state
    if (!draft) return
    this.set({ draft: { ...draft, allowOpen: true } })
    this.find()
  }

  /** Only the newest question is answered, however fast a slider moves. */
  private find(): void {
    this.request += 1
    this.set({ finding: true })
    if (!this.working) void this.work()
  }

  private async work(): Promise<void> {
    this.working = true
    let answered = 0
    try {
      while (answered !== this.request) {
        answered = this.request
        const { draft, settings } = this.state
        if (!draft) break
        const { doc } = this
        if (draft.steps.some((s) => s.kind === 'tap')) await this.sample()
        const result = await this.engine.worker.findArea({
          ...{ page: { width: doc.width, height: doc.height }, base: draft.base, steps: draft.steps },
          ...{ settings, allowOpen: draft.allowOpen },
        })
        // The draft may be gone by now, or belong to another page.
        const current = this.state.draft
        if (this.doc !== doc || current?.regionId !== draft.regionId) continue
        if (answered !== this.request && result.problem) continue
        const { problem, failed } = result
        // Only a tap that was on a line from the start is dropped, not one that a slider made fail.
        if (problem === 'line' && draft.steps[failed!] === this.newest) {
          this.engine.setNotice('Tap inside the area, not on the line.')
          const steps = draft.steps.filter((_, i) => i !== failed)
          if (steps.length === 0 && draft.isNew) {
            this.discard()
            this.set({ startNew: this.state.selectedId === null })
          } else this.setDraft({ ...current, steps, problem: null, failed: null })
          continue
        }
        const above = result.onPaint ? this.paintedLayer(draft.steps) : null
        this.setDraft({ ...current, rings: result.rings, problem, failed, above })
      }
    } catch (error) {
      this.engine.setNotice(error instanceof Error ? error.message : 'The area could not be found.')
      this.discard()
    } finally {
      this.working = false
      this.set({ finding: false })
    }
  }

  /** The layer whose paint was tapped. Its new colour goes right above it, still below other lines. */
  private paintedLayer(steps: AreaStep[]): LabLayer {
    const tap = steps.filter((s) => s.kind === 'tap').at(-1)!
    return (this.state.source === 'visible' && this.doc.paintedLayerAt(tap)) || this.doc.activeLayer
  }

  private async sample(): Promise<void> {
    const { source } = this.state
    const key = this.sampleKey(source)
    if (this.sampled && key.length === this.sampled.length && key.every((v, i) => v === this.sampled![i])) return
    this.sampled = null
    await this.engine.worker.setPicture(await this.engine.samplePicture(source))
    // The drawing cannot change while this tool has the finger, except by undo.
    if (this.sampleKey(source).every((v, i) => v === key[i])) this.sampled = key
  }

  /** Everything that decides how the drawn lines look. Colours of garments are not part of it. */
  private sampleKey(source: SampleSource): unknown[] {
    const { doc } = this
    const layers = source === 'active' ? [doc.activeLayer] : doc.layers.filter((l) => !l.fill)
    return [
      ...[doc, source],
      ...layers.flatMap((l) => [
        ...[l.id, l.items, l.items.length, l.visible, l.opacity, l.blend, l.clipped],
        doc.region(l.regionId)?.rings,
      ]),
    ]
  }

  private setDraft(draft: GarmentDraft): void {
    this.set({ draft })
    const { regionId, rings, isNew, above } = draft
    const known = this.doc.region(regionId)
    const region: GarmentRegion = known
      ? { ...known, rings }
      : { id: regionId, name: this.freeName(), rings, material: null }
    this.engine.focusGarment(rings)
    this.engine.showDraft(region, isNew ? { fill: plainFill(this.state.color), above } : null)
  }

  private freeName(): string {
    const used = this.doc.regions.map((r) => Number(/^Garment (\d+)$/.exec(r.name)?.[1] ?? 0))
    return `Garment ${Math.max(0, ...used) + 1}`
  }

  private dropDraft(): void {
    if (!this.state.draft) return
    this.request += 1
    this.engine.showDraft(null)
    this.set({ draft: null, finding: false })
  }

  discard(): void {
    this.dropDraft()
    this.select(this.state.selectedId)
  }

  /** One undo step, however many taps it took. */
  keep(): void {
    const { draft } = this.state
    if (!draft || draft.rings.length === 0 || this.state.finding) return
    if (!this.engine.editGarments((doc) => doc.keepDraft())) return this.engine.explainLayerLimit()
    this.set({ draft: null })
    this.select(draft.regionId)
  }

  // --- Colour and fabric -----------------------------------------------------

  setColor(color: string): void {
    this.set({ color })
    const { draft } = this.state
    if (draft) {
      if (draft.isNew) this.setDraft(draft)
      return
    }
    const fill = this.selectedFill ?? plainFill(color)
    const { fabric } = fill
    this.setFill({ ...fill, color, fabric: fabric && { ...fabric, tint: color } })
  }

  setFill(fill: LayerFill): void {
    const { selected } = this
    if (!selected) return
    const layer = this.doc.fillLayer(selected.id)
    if (layer) this.engine.setFill(layer.id, fill)
    else {
      // Its colour layer was deleted. The outline is still there, so it can be coloured again.
      this.engine.showDraft(selected, { fill, above: null })
      if (!this.engine.editGarments((doc) => doc.keepDraft())) {
        this.engine.showDraft(null)
        this.engine.explainLayerLimit()
      }
      this.select(selected.id)
    }
    this.set({})
  }

  /** Settings made for one fabric stay when another is chosen. */
  setMaterial(id: FabricId | null): void {
    const fill = this.selectedFill ?? plainFill(this.state.color)
    if (id === null) {
      this.set({ placing: false })
      this.setFill({ ...fill, fabric: null })
      return
    }
    const tint = OWN_COLOR.has(id) ? null : fill.color
    this.setFill({ ...fill, fabric: this.placed({ source: { kind: 'builtin', id }, repeat: 'straight', tint }) })
  }

  useUpload(fabric: FabricFill): void {
    const fill = this.selectedFill ?? plainFill(this.state.color)
    this.setFill({ ...fill, fabric: this.placed({ source: fabric.source, repeat: fabric.repeat, tint: null }) })
  }

  private placed(fabric: Pick<FabricFill, 'source' | 'repeat' | 'tint'>): FabricFill {
    const current = this.selectedFill?.fabric
    if (current) return { ...current, ...fabric }
    return { ...fabric, scale: 1, angle: 0, opacity: 1, ...this.center() }
  }

  /** Fabrics turn and grow around the middle of their garment. */
  private center(): Point {
    const { x, y, w, h } = ringsBounds(this.selected?.rings ?? []) ?? { x: 0, y: 0, w: 0, h: 0 }
    return { x: x + w / 2, y: y + h / 2 }
  }

  setFabric(patch: Partial<FabricFill>): void {
    const fill = this.selectedFill
    if (fill?.fabric) this.setFill({ ...fill, fabric: { ...fill.fabric, ...patch } })
  }

  resetFabric(): void {
    this.setFabric({ scale: 1, angle: 0, opacity: 1, ...this.center() })
  }

  // --- The garment itself ----------------------------------------------------

  update(patch: Partial<Pick<GarmentRegion, 'name' | 'material'>>): void {
    const { selected } = this
    if (selected) this.engine.editGarments((doc) => doc.updateRegion(selected.id, patch))
    this.set({})
  }

  remove(): void {
    const { selected } = this
    if (!selected) return
    this.engine.editGarments((doc) => doc.deleteRegion(selected.id))
    this.select(null)
  }

  /** Back to drawing, on a layer that only shows inside the garment. */
  paintInside(): void {
    const { selected } = this
    if (!selected) return
    if (!this.engine.editGarments((doc) => doc.paintInside(selected.id) !== null)) {
      this.engine.explainLayerLimit()
      return
    }
    const rings = selected.rings
    this.close()
    // The outline stays, so it is clear which garment the next stroke is limited to.
    this.engine.focusGarment(rings)
    if (this.engine.brush === 'eraser') this.engine.setStyle({ brush: 'pencil' })
  }
}
