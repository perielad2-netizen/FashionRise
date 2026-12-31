import { boundsOfItems, type ArtworkDocument, type LabLayer } from '../engine/artworkDocument'
import { controlPoints, hitShape } from '../engine/shapeDraw'
import {
  DEFAULT_SHAPE_STYLE,
  buttonCenters,
  cloneShape,
  makeButton,
  makeButtonRow,
  makePocket,
  makeStitch,
  fitShape,
  flipShape,
  isBoxed,
  mapPoint,
  mirrorShape,
  moveShape,
  resizeBoxed,
  rotateAround,
  rotateShape,
  scaleShape,
  shapeBounds,
  shapeFromDrag,
  transformShape,
  type ButtonStyle,
  type Dash,
  type PocketStyle,
  type ShapeKind,
  type ShapeRecord,
  type ShapeStyle,
  type StitchStyle,
} from '../engine/shapeModel'
import type { FingerTool, StudioEngine } from '../engine/studioEngine'
import { insideRings } from '../engine/shapes'
import { createId, unionRect, type LayerItem, type Rect, type StrokeRecord } from '../engine/types'
import type { Point } from '../engine/viewport'

function edgeAngle(points: number[]): number {
  return Math.atan2(points[3]! - points[1]!, points[2]! - points[0]!)
}

export type DesignMode = 'off' | 'shape' | 'select'
export type SelectMode = 'tap' | 'rect' | 'lasso'
export type PlaceKind = ShapeKind | 'button' | 'buttonRow' | 'pocket' | 'stitch'

export type DesignState = {
  mode: DesignMode
  place: PlaceKind
  selectMode: SelectMode
  style: ShapeStyle
  button: ButtonStyle
  pocket: PocketStyle
  stitch: StitchStyle
  diameter: number
  count: number
  curve: number
  thread: boolean
  selected: string[]
  symmetry: 'off' | 'vertical' | 'horizontal'
  axis: number
  snap: boolean
  guides: boolean
  lockAspect: boolean
  /** Waiting for the second tap of a button row or a stitch path. */
  pending: boolean
}

const HANDLE = 22

/** Shapes, fashion details, selection and symmetry. Drawing stays off while this is on. */
export class DesignTool implements FingerTool {
  private readonly engine: StudioEngine
  private readonly listeners = new Set<() => void>()
  private state: DesignState
  private doc: ArtworkDocument
  private down: Point | null = null
  private last: Point | null = null
  private drag: 'none' | 'create' | 'move' | 'resize' | 'rotate' | 'point' | 'marquee' = 'none'
  private handle = -1
  private pointIndex = -1
  private preview: LayerItem[] | null = null
  private previewLayer: string | null = null
  private originItems: LayerItem[] | null = null
  private originTiles: Map<number, HTMLCanvasElement> | null = null
  private originBox: Rect | null = null
  private path: number[] = []
  private rowStart: Point | null = null
  private turnFrom = 0
  private turnOrigin = 0

  constructor(engine: StudioEngine) {
    this.engine = engine
    this.doc = engine.document
    const size = engine.document
    this.state = {
      mode: 'off',
      place: 'rect',
      selectMode: 'tap',
      style: { ...DEFAULT_SHAPE_STYLE, stroke: engine.getState().color },
      button: 'fourHole',
      pocket: 'patch',
      stitch: 'double',
      diameter: 24,
      count: 4,
      curve: 0,
      thread: false,
      selected: [],
      symmetry: 'off',
      axis: size.width / 2,
      snap: true,
      guides: true,
      lockAspect: false,
      pending: false,
    }
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  readonly getState = (): DesignState => this.state

  pageSize(): { width: number; height: number } {
    return { width: this.engine.document.width, height: this.engine.document.height }
  }

  selectedShape(): ShapeRecord | null {
    // Render may call this. Do not cancel a drag or notify listeners here.
    if (this.doc !== this.engine.document) this.doc = this.engine.document
    return this.selectedShapeNow()
  }

  /** Follow the page now on screen. A side switch must not edit the hidden side. */
  private useDoc(): void {
    if (this.doc === this.engine.document) return
    this.cancel()
    this.doc = this.engine.document
  }

  busy(): boolean {
    return this.originItems !== null || this.down !== null
  }

  cancelPending(): void {
    this.path = []
    this.rowStart = null
    this.set({ pending: false })
  }

  private set(patch: Partial<DesignState>): void {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
    this.paintOverlay()
  }

  open(mode: 'shape' | 'select'): void {
    this.useDoc()
    this.engine.tool = this
    this.set({ mode, pending: false })
  }

  close(): void {
    if (this.state.mode === 'off') return
    this.cancel()
    if (this.engine.tool === this) this.engine.tool = null
    this.state = { ...this.state, mode: 'off', selected: [], pending: false }
    this.paintOverlay()
    for (const listener of this.listeners) listener()
  }

  setPlace(place: PlaceKind): void {
    this.rowStart = null
    this.path = []
    this.set({ place, mode: 'shape', pending: false })
  }

  setStyle(patch: Partial<ShapeStyle>): void {
    const style = { ...this.state.style, ...patch }
    this.set({ style })
    if (this.state.selected.length > 0) this.restyle(patch)
  }

  setDetail(patch: Partial<DesignState>): void {
    this.useDoc()
    this.set(patch)
    const shape = this.selectedShapeNow()
    if (!shape?.detail) return
    const next = cloneShape(shape)
    if (patch.button && next.detail) next.detail.button = patch.button
    if (patch.pocket && next.detail?.role === 'pocket') {
      const rebuilt = makePocket(patch.pocket, next.x, next.y, next.w, next.h, { ...this.look(), fill: next.fill, stroke: next.stroke, strokeWidth: next.strokeWidth, opacity: next.opacity, dash: next.dash }, next.detail.garmentId ?? null)
      rebuilt.id = next.id
      const turned = next.points.length >= 4 ? rotateShape(rebuilt, edgeAngle(next.points) - edgeAngle(rebuilt.points)) : rebuilt
      turned.id = next.id
      this.replaceSelected(turned)
      return
    }
    if (patch.stitch && next.detail) next.detail.stitch = patch.stitch
    if (patch.diameter && next.detail) {
      next.detail.diameter = patch.diameter
      if (next.detail.role === 'button') {
        const cx = next.x + next.w / 2
        const cy = next.y + next.h / 2
        next.x = cx - patch.diameter / 2
        next.y = cy - patch.diameter / 2
        next.w = patch.diameter
        next.h = patch.diameter
      }
    }
    if (patch.count && next.detail?.role === 'buttonRow') {
      next.detail.count = patch.count
      next.detail.quantity = patch.count
    }
    if (patch.curve !== undefined && next.detail) next.detail.curve = patch.curve
    if (patch.thread !== undefined && next.detail) next.detail.thread = patch.thread
    const changed =
      patch.button !== undefined ||
      patch.pocket !== undefined ||
      patch.stitch !== undefined ||
      patch.diameter !== undefined ||
      patch.count !== undefined ||
      patch.curve !== undefined ||
      patch.thread !== undefined
    if (changed) this.replaceSelected(next)
  }

  setSymmetry(symmetry: DesignState['symmetry']): void {
    this.useDoc()
    const axis =
      symmetry === 'horizontal' ? this.doc.height / 2 : symmetry === 'vertical' ? this.doc.width / 2 : this.state.axis
    this.engine.symmetry = symmetry === 'off' ? null : { axis: symmetry, at: axis }
    this.set({ symmetry, axis })
  }

  setAxis(axis: number): void {
    if (this.state.symmetry !== 'off') this.engine.symmetry = { axis: this.state.symmetry, at: axis }
    this.set({ axis })
  }

  start(point: Point): boolean {
    if (this.state.mode === 'off') return false
    this.useDoc()
    this.down = point
    this.last = point
    if (this.state.mode === 'select') return this.startSelect(point)
    return this.startPlace(point)
  }

  move(point: Point): void {
    if (!this.down || !this.last) return
    this.last = point
    if (this.drag === 'create') this.previewCreate(point)
    else if (this.drag === 'marquee') {
      if (this.state.selectMode === 'lasso') this.path.push(point.x, point.y)
      this.paintOverlay(point)
    }
    else if (this.drag !== 'none') this.previewTransform(point)
  }

  end(): void {
    const { down, last } = this
    this.down = null
    if (!down || !last) return
    if (this.state.mode === 'select') this.finishSelect(down, last)
    else this.finishPlace(down, last)
    this.drag = 'none'
    this.preview = null
    this.originItems = null
    this.originBox = null
  }

  cancel(): void {
    this.down = null
    this.drag = 'none'
    if (this.originItems && this.originTiles && this.previewLayer) {
      this.engine.restorePreview(this.previewLayer, this.originItems, this.originTiles)
    }
    this.preview = null
    this.originItems = null
    this.originTiles = null
    this.originBox = null
    this.paintOverlay()
  }

  // --- Creating --------------------------------------------------------------

  private startPlace(point: Point): boolean {
    if (this.state.place === 'button') {
      this.drag = 'create'
      this.previewCreate(point)
      return true
    }
    if (this.state.place === 'buttonRow') {
      if (!this.rowStart) {
        this.rowStart = point
        this.set({ pending: true })
        return true
      }
      this.commitRow(this.rowStart, point)
      this.rowStart = null
      this.set({ pending: false })
      return true
    }
    if (this.state.place === 'stitch' || this.state.place === 'polygon' || this.state.place === 'path') {
      this.path.push(point.x, point.y)
      this.set({ pending: true })
      this.paintOverlay()
      return true
    }
    this.drag = 'create'
    this.previewCreate(point)
    return true
  }

  private previewCreate(point: Point): void {
    const shape = this.shapeBetween(this.down!, point)
    this.engine.showOverlay({ ...this.overlay([shape, ...this.mirrored([shape])]), box: null, handles: null, points: [] })
  }

  private finishPlace(from: Point, to: Point): void {
    if (this.state.place === 'button') {
      const shape = makeButton(
        from.x,
        from.y,
        this.state.diameter,
        this.state.button,
        this.look(),
        this.state.thread,
        this.garmentId(),
      )
      this.addShapes([shape])
      return
    }
    if (this.drag !== 'create') return
    if (Math.hypot(to.x - from.x, to.y - from.y) < 4) return
    const shape = this.shapeBetween(from, to)
    if (this.state.place === 'pocket') {
      this.addShapes([
        makePocket(this.state.pocket, shape.x, shape.y, Math.max(shape.w, 24), Math.max(shape.h, 24), this.look(), this.garmentId()),
      ])
      return
    }
    this.addShapes([shape])
  }

  /** Close a polygon, path or stitch that was tapped point by point. */
  finishPath(): void {
    if (this.state.place === 'buttonRow') return
    if (this.path.length < 4) {
      this.path = []
      this.set({ pending: false })
      return
    }
    if (this.state.place === 'stitch') {
      this.addShapes([makeStitch(this.path, this.state.stitch, this.look(), this.garmentId())])
    } else {
      const shape = shapeFromDrag(this.state.place === 'polygon' ? 'polygon' : 'path', { x: 0, y: 0 }, { x: 1, y: 1 }, this.look())
      shape.points = [...this.path]
      const box = shapeBounds(shape)
      shape.x = box.x
      shape.y = box.y
      shape.w = box.w
      shape.h = box.h
      if (this.state.place === 'polygon') shape.fill = this.state.style.fill
      this.addShapes([shape])
    }
    this.path = []
    this.set({ pending: false })
  }

  private commitRow(from: Point, to: Point): void {
    this.addShapes([
      makeButtonRow(
        from,
        to,
        this.state.count,
        this.state.diameter,
        this.state.button,
        this.look(),
        this.state.curve,
        this.state.thread,
        this.garmentId(),
      ),
    ])
  }

  private shapeBetween(from: Point, to: Point): ShapeRecord {
    const kind = this.state.place
    const shapeKind: ShapeKind =
      kind === 'pocket' || kind === 'button' || kind === 'buttonRow' || kind === 'stitch' ? 'rect' : kind
    const shape = shapeFromDrag(shapeKind, from, to, this.look())
    if (this.state.lockAspect && shape.shape !== 'line') {
      const side = Math.max(shape.w, shape.h)
      shape.w = side
      shape.h = side
    }
    return shape
  }

  private look(): ShapeStyle {
    return { ...this.state.style, stroke: this.state.style.stroke || this.engine.getState().color }
  }

  private addShapes(shapes: ShapeRecord[]): void {
    const layer = this.drawLayer()
    if (!layer) return
    const placed = shapes.map((shape) => this.withGarment(shape))
    const all = [...placed, ...this.mirrored(placed)]
    let dirty: Rect | null = null
    for (const shape of all) dirty = unionRect(dirty, shapeBounds(shape))
    if (!this.engine.replaceItems(layer.id, [...layer.items, ...all], dirty)) return
    this.set({ selected: all.map((s) => s.id), mode: 'select' })
    this.engine.tool = this
  }

  private mirrored(shapes: ShapeRecord[]): ShapeRecord[] {
    if (this.state.symmetry === 'off') return []
    return shapes.map((s) => mirrorShape(s, this.state.symmetry === 'horizontal' ? 'horizontal' : 'vertical', this.state.axis))
  }

  // --- Selection -------------------------------------------------------------

  private startSelect(point: Point): boolean {
    const box = this.selectionBox()
    const handle = box ? this.hitHandle(point) : -1
    const shape = this.selectedShapeNow()
    const points = shape && (shape.shape === 'bezier' || shape.points.length >= 4) ? controlPoints(shape) : []
    const pointIndex = points.findIndex((p) => Math.hypot(p.x - point.x, p.y - point.y) <= HANDLE / this.scale())
    if (pointIndex >= 0) {
      const spot = points[pointIndex]!
      const handleSpot = handle >= 0 ? this.handleSpots()[handle] : null
      const pointDist = Math.hypot(spot.x - point.x, spot.y - point.y)
      const handleDist = handleSpot ? Math.hypot(handleSpot.x - point.x, handleSpot.y - point.y) : Infinity
      if (pointDist + 2 < handleDist) {
        this.drag = 'point'
        this.pointIndex = pointIndex
        this.beginPreview()
        return true
      }
    }
    if (box && handle >= 0) {
      this.drag = handle === 5 ? 'rotate' : 'resize'
      this.handle = handle
      if (this.drag === 'rotate') {
        this.turnFrom = Math.atan2(point.y - (box.y + box.h / 2), point.x - (box.x + box.w / 2))
        this.turnOrigin = this.selectedShapeNow()?.rotation ?? 0
      }
      this.beginPreview()
      return true
    }
    if (this.state.selectMode !== 'tap') {
      this.drag = 'marquee'
      this.path = [point.x, point.y]
      return true
    }
    const hit = this.hit(point)
    if (!hit) {
      this.set({ selected: [] })
      return true
    }
    const selected = this.state.selected.includes(hit.id) ? this.state.selected : [hit.id]
    this.set({ selected })
    this.drag = 'move'
    this.beginPreview()
    return true
  }

  private finishSelect(from: Point, to: Point): void {
    if (this.drag === 'marquee') {
      this.selectIn(from, to)
      this.path = []
      return
    }
    if (this.drag === 'none' || !this.preview || !this.previewLayer || !this.originItems) return
    if (Math.hypot(to.x - from.x, to.y - from.y) < 1.5) {
      if (this.originItems && this.originTiles && this.previewLayer) {
        this.engine.restorePreview(this.previewLayer, this.originItems, this.originTiles)
      }
      this.preview = null
      this.originItems = null
      this.originTiles = null
      this.originBox = null
      this.paintOverlay()
      return
    }
    const layer = this.doc.layer(this.previewLayer)
    if (!layer || !this.originTiles) return
    let dirty = boundsOfItems(this.originItems)
    dirty = unionRect(dirty, boundsOfItems(this.preview))
    this.engine.commitPreview(layer.id, this.originItems, this.originTiles, dirty)
    this.originTiles = null
    this.originBox = null
  }

  private previewTransform(point: Point): void {
    if (!this.originItems || !this.down) return
    const dx = point.x - this.down.x
    const dy = point.y - this.down.y
    const ids = new Set(this.state.selected)
    this.preview = this.originItems.map((item) => this.previewItem(item, ids, dx, dy, point))
    this.previewLayer = this.layerOf(this.state.selected[0] ?? '')?.id ?? this.previewLayer
    if (this.preview && this.previewLayer && this.originItems) {
      const dirty = unionRect(boundsOfItems(this.originItems), boundsOfItems(this.preview))
      this.engine.previewItems(this.previewLayer, this.preview, dirty, this.originTiles ?? undefined)
    }
    this.paintOverlay()
  }

  private snapMove(item: LayerItem, dx: number, dy: number): LayerItem {
    let x = dx
    let y = dy
    if (this.state.snap && item.kind === 'shape') {
      const box = shapeBounds(moveShape(item, dx, dy))
      const cx = this.doc.width / 2
      const cy = this.doc.height / 2
      if (Math.abs(box.x + box.w / 2 - cx) < 8) x += cx - (box.x + box.w / 2)
      if (Math.abs(box.y + box.h / 2 - cy) < 8) y += cy - (box.y + box.h / 2)
    }
    if (item.kind === 'shape') return moveShape(item, x, y)
    if (item.kind === 'stroke') return moveStroke(item, x, y)
    return item
  }

  private dragBox(shape: ShapeRecord, point: Point): ShapeRecord {
    const box = this.originBox ?? this.selectionBox()
    if (!box || !this.down) return shape
    if (this.drag === 'rotate') {
      const cx = box.x + box.w / 2
      const cy = box.y + box.h / 2
      let delta = Math.atan2(point.y - cy, point.x - cx) - this.turnFrom
      if (this.state.snap) delta = snapAngle(this.turnOrigin + delta) - this.turnOrigin
      const alone = this.editingOne()
      if (!alone || alone.id !== shape.id || !isBoxed(shape)) return rotateAround(shape, delta, cx, cy)
      return { ...cloneShape(shape), rotation: this.turnOrigin + delta }
    }
    const alone = this.editingOne()
    if (alone?.id === shape.id && shape.detail?.role === 'buttonRow') return this.dragRow(shape, point)
    if (alone?.id === shape.id && isBoxed(shape)) {
      return resizeBoxed(shape, this.handle, point, this.state.lockAspect)
    }
    if (alone?.id === shape.id) {
      return this.resizePlain(shape, point)
    }
    const next = this.resizedBox(box, point)
    return scaleShape(shape, box, next)
  }

  private resizePlain(shape: ShapeRecord, point: Point): ShapeRecord {
    let { x, y, w, h } = { x: shape.x, y: shape.y, w: shape.w, h: shape.h }
    const right = shape.x + shape.w
    const bottom = shape.y + shape.h
    if (this.handle === 0 || this.handle === 3) {
      x = point.x
      w = right - point.x
    }
    if (this.handle === 1 || this.handle === 2) w = point.x - shape.x
    if (this.handle === 0 || this.handle === 1) {
      y = point.y
      h = bottom - point.y
    }
    if (this.handle === 2 || this.handle === 3) h = point.y - shape.y
    if (w < 0) {
      x += w
      w = -w
    }
    if (h < 0) {
      y += h
      h = -h
    }
    w = Math.max(4, w)
    h = Math.max(4, h)
    if (this.state.lockAspect || shape.shape === 'circle' || shape.shape === 'square') {
      const side = Math.max(w, h)
      w = side
      h = side
    }
    return transformShape(shape, { x, y, w, h, rotation: shape.rotation })
  }

  private resizedBox(box: Rect, point: Point): Rect {
    let { x, y, w, h } = box
    const right = box.x + box.w
    const bottom = box.y + box.h
    if (this.handle === 0 || this.handle === 3) {
      x = point.x
      w = right - point.x
    }
    if (this.handle === 1 || this.handle === 2) w = point.x - box.x
    if (this.handle === 0 || this.handle === 1) {
      y = point.y
      h = bottom - point.y
    }
    if (this.handle === 2 || this.handle === 3) h = point.y - box.y
    if (w < 0) {
      x += w
      w = -w
    }
    if (h < 0) {
      y += h
      h = -h
    }
    return { x, y, w: Math.max(4, w), h: Math.max(4, h) }
  }

  private dragPoint(shape: ShapeRecord, point: Point): ShapeRecord {
    const next = cloneShape(shape)
    const anchors = Math.ceil(next.points.length / 2)
    if (shape.shape === 'bezier') {
      const slot = this.pointIndex
      // anchors and handles alternate: anchor, in, out
      const anchor = Math.floor(slot / 3)
      const part = slot % 3
      if (part === 0) {
        const dx = point.x - next.points[anchor * 2]!
        const dy = point.y - next.points[anchor * 2 + 1]!
        next.points[anchor * 2] = point.x
        next.points[anchor * 2 + 1] = point.y
        if (next.handles.length >= anchor * 4 + 4) {
          next.handles[anchor * 4] = next.handles[anchor * 4]! + dx
          next.handles[anchor * 4 + 1] = next.handles[anchor * 4 + 1]! + dy
          next.handles[anchor * 4 + 2] = next.handles[anchor * 4 + 2]! + dx
          next.handles[anchor * 4 + 3] = next.handles[anchor * 4 + 3]! + dy
        }
      } else {
        const h = anchor * 4 + (part === 1 ? 0 : 2)
        next.handles[h] = point.x
        next.handles[h + 1] = point.y
      }
      fitShape(next)
      return next
    }
    if (this.pointIndex < anchors) {
      next.points[this.pointIndex * 2] = point.x
      next.points[this.pointIndex * 2 + 1] = point.y
    }
    fitShape(next)
    return next
  }

  private beginPreview(): void {
    const layer = this.layerOf(this.state.selected[0] ?? '')
    if (!layer) return
    this.previewLayer = layer.id
    this.originItems = layer.items
    this.originTiles = new Map(layer.tiles)
    this.originBox = this.selectionBox()
    this.preview = layer.items
  }

  private selectIn(from: Point, to: Point): void {
    const ids: string[] = []
    const rect = {
      x: Math.min(from.x, to.x),
      y: Math.min(from.y, to.y),
      w: Math.abs(to.x - from.x),
      h: Math.abs(to.y - from.y),
    }
    for (const layer of this.doc.layers) {
      if (!layer.visible || layer.locked || layer.fill) continue
      for (const item of layer.items) {
        const box =
          item.kind === 'shape' ? shapeBounds(item) : item.kind === 'stroke' ? strokeBounds(item) : item.kind === 'group' ? boundsOfItems(item.items) : null
        if (!box) continue
        if (this.state.selectMode === 'lasso') {
          if (pointInPoly(this.path, box.x + box.w / 2, box.y + box.h / 2)) ids.push(item.id)
        } else if (box.x < rect.x + rect.w && box.x + box.w > rect.x && box.y < rect.y + rect.h && box.y + box.h > rect.y) {
          ids.push(item.id)
        }
      }
    }
    this.set({ selected: ids })
  }

  private hit(point: Point): LayerItem | null {
    const slop = 10 / this.scale()
    for (let i = this.doc.layers.length - 1; i >= 0; i--) {
      const layer = this.doc.layers[i]!
      if (!layer.visible || layer.locked || layer.fill) continue
      for (let j = layer.items.length - 1; j >= 0; j--) {
        const item = layer.items[j]!
        if (this.hits(item, point, slop)) return item
      }
    }
    return null
  }

  // --- Actions ---------------------------------------------------------------

  duplicate(): void {
    this.useDoc()
    const copies: string[] = []
    for (const layer of this.doc.layers) {
      const added = layer.items.filter((item) => this.state.selected.includes(item.id)).map((item) => cloneItem(item, 16, 16))
      if (added.length === 0) continue
      let dirty = boundsOfItems(layer.items)
      dirty = unionRect(dirty, boundsOfItems(added))
      if (this.engine.replaceItems(layer.id, [...layer.items, ...added], dirty)) copies.push(...added.map((item) => item.id))
    }
    if (copies.length > 0) this.set({ selected: copies })
  }

  remove(): void {
    this.useDoc()
    let removed = false
    for (const layer of this.doc.layers) {
      if (!layer.items.some((item) => this.state.selected.includes(item.id))) continue
      const kept = layer.items.filter((item) => !this.state.selected.includes(item.id))
      if (this.engine.replaceItems(layer.id, kept, boundsOfItems(layer.items))) removed = true
    }
    if (removed) this.set({ selected: [] })
  }

  flip(axis: 'horizontal' | 'vertical'): void {
    this.editSelected((item) => (item.kind === 'shape' ? flipShape(item, axis) : item))
  }

  mirrorCopy(): void {
    this.useDoc()
    if (this.state.symmetry === 'off') return
    const made: string[] = []
    for (const layer of this.doc.layers) {
      const copies = layer.items.flatMap((item) =>
        this.state.selected.includes(item.id) && item.kind === 'shape'
          ? [mirrorShape(item, this.state.symmetry === 'horizontal' ? 'horizontal' : 'vertical', this.state.axis)]
          : [],
      )
      if (copies.length === 0) continue
      let dirty = boundsOfItems(layer.items)
      for (const shape of copies) dirty = unionRect(dirty, shapeBounds(shape))
      if (this.engine.replaceItems(layer.id, [...layer.items, ...copies], dirty)) made.push(...copies.map((c) => c.id))
    }
    if (made.length > 0) this.set({ selected: made })
  }

  group(): void {
    this.useDoc()
    if (this.state.selected.length < 2) return
    const layer = this.layerOf(this.state.selected[0] ?? '')
    if (!layer || !this.state.selected.every((id) => contains(layer.items, id))) return
    const picked = layer.items.filter((item) => this.state.selected.includes(item.id))
    const rest = layer.items.filter((item) => !this.state.selected.includes(item.id))
    const group: LayerItem = { kind: 'group', id: createId('g'), items: picked, opacity: 1, blend: 'normal', clipped: false }
    if (this.engine.replaceItems(layer.id, [...rest, group], boundsOfItems(layer.items))) this.set({ selected: [group.id] })
  }

  ungroup(): void {
    this.useDoc()
    const ids: string[] = []
    for (const layer of this.doc.layers) {
      if (!layer.items.some((item) => this.state.selected.includes(item.id) && item.kind === 'group')) continue
      const next: LayerItem[] = []
      for (const item of layer.items) {
        if (this.state.selected.includes(item.id) && item.kind === 'group') {
          next.push(...item.items)
          ids.push(...item.items.map((child) => child.id))
        } else next.push(item)
      }
      this.engine.replaceItems(layer.id, next, boundsOfItems(layer.items))
    }
    if (ids.length > 0) this.set({ selected: ids })
  }

  arrange(dir: 'front' | 'back'): void {
    this.useDoc()
    for (const layer of this.doc.layers) {
      if (!layer.items.some((item) => this.state.selected.includes(item.id))) continue
      const picked = layer.items.filter((item) => this.state.selected.includes(item.id))
      const rest = layer.items.filter((item) => !this.state.selected.includes(item.id))
      const next = dir === 'front' ? [...rest, ...picked] : [...picked, ...rest]
      this.engine.replaceItems(layer.id, next, boundsOfItems(layer.items))
    }
    this.paintOverlay()
  }

  align(edge: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'): void {
    const boxes = this.selectedShapes().map((s) => ({ s, b: shapeBounds(s) }))
    if (boxes.length < 2) return
    const left = Math.min(...boxes.map((x) => x.b.x))
    const right = Math.max(...boxes.map((x) => x.b.x + x.b.w))
    const top = Math.min(...boxes.map((x) => x.b.y))
    const bottom = Math.max(...boxes.map((x) => x.b.y + x.b.h))
    this.editSelected((item) => {
      if (item.kind !== 'shape') return item
      const b = shapeBounds(item)
      let dx = 0
      let dy = 0
      if (edge === 'left') dx = left - b.x
      if (edge === 'right') dx = right - (b.x + b.w)
      if (edge === 'center') dx = (left + right) / 2 - (b.x + b.w / 2)
      if (edge === 'top') dy = top - b.y
      if (edge === 'bottom') dy = bottom - (b.y + b.h)
      if (edge === 'middle') dy = (top + bottom) / 2 - (b.y + b.h / 2)
      return moveShape(item, dx, dy)
    })
  }

  distribute(): void {
    this.useDoc()
    const shapes = this.selectedShapes().sort((a, b) => a.x - b.x)
    if (shapes.length < 3) return
    const first = shapeBounds(shapes[0]!)
    const last = shapeBounds(shapes[shapes.length - 1]!)
    const span = last.x + last.w / 2 - (first.x + first.w / 2)
    const step = span / (shapes.length - 1)
    const moved = new Map(
      shapes.map((shape, i) => {
        const b = shapeBounds(shape)
        const target = first.x + first.w / 2 + step * i
        return [shape.id, moveShape(shape, target - (b.x + b.w / 2), 0)] as const
      }),
    )
    for (const layer of this.doc.layers) {
      if (!layer.items.some((item) => moved.has(item.id))) continue
      const next = layer.items.map((item) => moved.get(item.id) ?? item)
      this.engine.replaceItems(layer.id, next, boundsOfItems([...layer.items, ...next]))
    }
    this.paintOverlay()
  }

  nudge(dx: number, dy: number): void {
    this.editSelected((item) => (item.kind === 'shape' ? moveShape(item, dx, dy) : item.kind === 'stroke' ? moveStroke(item, dx, dy) : item))
  }

  setNumber(patch: { w?: number; h?: number; rotation?: number; strokeWidth?: number; opacity?: number }): void {
    this.editSelected((item) => {
      if (item.kind !== 'shape') return item
      const next = cloneShape(item)
      if (patch.strokeWidth !== undefined) next.strokeWidth = patch.strokeWidth
      if (patch.opacity !== undefined) next.opacity = patch.opacity
      const w = patch.w ?? next.w
      const h = this.state.lockAspect && patch.w !== undefined ? patch.w : (patch.h ?? next.h)
      if (patch.rotation !== undefined && next.points.length >= 2 && next.detail?.role !== 'button') {
        const turned = rotateShape(next, patch.rotation - next.rotation)
        if (patch.w === undefined && patch.h === undefined) return turned
        return transformShape(turned, { x: turned.x, y: turned.y, w, h, rotation: 0 })
      }
      if (patch.w !== undefined || patch.h !== undefined || patch.rotation !== undefined) {
        return transformShape(next, { x: next.x, y: next.y, w, h, rotation: patch.rotation ?? next.rotation })
      }
      return next
    })
  }

  detachButton(): void {
    this.useDoc()
    const shape = this.selectedShapeNow()
    if (!shape || shape.detail?.role !== 'buttonRow') return
    const layer = this.layerOf(shape.id)
    if (!layer) return
    const centers = buttonCenters(shape)
    const at = this.last ?? centers[centers.length - 1]
    if (!at || centers.length === 0) return
    let nearest = 0
    for (let i = 1; i < centers.length; i++) {
      const here = centers[i]!
      const best = centers[nearest]!
      if (Math.hypot(here.x - at.x, here.y - at.y) < Math.hypot(best.x - at.x, best.y - at.y)) nearest = i
    }
    const diameter = shape.detail.diameter ?? 18
    const style = shape.detail.button ?? 'round'
    const thread = shape.detail.thread === true
    const garmentId = shape.detail.garmentId ?? null
    const look = {
      ...this.look(),
      stroke: shape.stroke,
      fill: shape.fill,
      strokeWidth: shape.strokeWidth,
      opacity: shape.opacity,
      dash: shape.dash,
    }
    const detached = makeButton(centers[nearest]!.x, centers[nearest]!.y, diameter, style, look, thread, garmentId)
    const kept = centers.filter((_, i) => i !== nearest)
    const rest =
      kept.length >= 2
        ? [
            makeButtonRow(
              kept[0]!,
              kept[kept.length - 1]!,
              kept.length,
              diameter,
              style,
              look,
              shape.detail.curve ?? 0,
              thread,
              garmentId,
            ),
          ]
        : kept.map((center) => makeButton(center.x, center.y, diameter, style, look, thread, garmentId))
    const replacement = [...rest, detached]
    const items = layer.items.flatMap((item) => (item.id === shape.id ? replacement : [item]))
    if (this.engine.replaceItems(layer.id, items, boundsOfItems(items))) this.set({ selected: [detached.id] })
  }

  setStitch(patch: { stitchLength?: number; spacing?: number; stitchWidth?: number; offset?: number }): void {
    this.useDoc()
    const shape = this.selectedShapeNow()
    if (!shape?.detail || shape.detail.role !== 'stitch') return
    const next = cloneShape(shape)
    next.detail = { ...next.detail, ...patch, role: 'stitch' }
    this.replaceSelected(next)
  }

  private restyle(patch: Partial<ShapeStyle>): void {
    this.editSelected((item) => (item.kind === 'shape' ? { ...cloneShape(item), ...patch } : item))
  }

  private replaceSelected(shape: ShapeRecord): void {
    this.editSelected((item) => (item.id === shape.id ? shape : item))
  }

  private editSelected(change: (item: LayerItem) => LayerItem): void {
    this.useDoc()
    for (const layer of this.doc.layers) {
      if (!layer.items.some((item) => this.state.selected.includes(item.id) || containsSelected(item, this.state.selected))) continue
      const next = layer.items.map((item) => this.editItem(item, change))
      this.engine.replaceItems(layer.id, next, unionRect(boundsOfItems(layer.items), boundsOfItems(next)))
    }
    this.paintOverlay()
  }

  // --- Overlay ---------------------------------------------------------------

  private paintOverlay(marquee?: Point): void {
    if (this.state.mode === 'off') {
      const guide =
        this.state.guides && this.state.symmetry !== 'off'
          ? { axis: this.state.symmetry, at: this.state.axis }
          : null
      this.engine.showOverlay(guide ? { preview: [], box: null, handles: null, points: [], symmetry: guide } : null)
      return
    }
    const preview: ShapeRecord[] = []
    if (this.path.length >= 4 && this.state.pending) {
      const ghost = shapeFromDrag('path', { x: 0, y: 0 }, { x: 1, y: 1 }, this.look())
      ghost.points = [...this.path]
      preview.push(ghost)
    }
    if (this.rowStart) {
      const ghost = shapeFromDrag('line', this.rowStart, this.last ?? this.rowStart, this.look())
      preview.push(ghost)
    }
    if (marquee && this.down) preview.push(shapeFromDrag('rect', this.down, marquee, { ...this.look(), dash: 'dashed', fill: null }))
    const shapes = this.selectedShapes()
    this.engine.showOverlay(this.overlay(preview, shapes))
  }

  private overlay(preview: ShapeRecord[], selected: ShapeRecord[] = []): {
    preview: ShapeRecord[]
    box: Rect | null
    handles: { x: number; y: number }[] | null
    points: { x: number; y: number; kind: 'anchor' | 'handle' }[]
    symmetry: { axis: 'vertical' | 'horizontal'; at: number } | null
  } {
    const box = this.state.mode === 'select' ? this.selectionBox() : null
    const points = selected.length === 1 ? controlPoints(selected[0]!) : []
    return {
      preview,
      box,
      handles: box ? this.handleSpots() : null,
      points,
      symmetry: this.state.guides && this.state.symmetry !== 'off' ? { axis: this.state.symmetry, at: this.state.axis } : null,
    }
  }

  private selectionBox(): Rect | null {
    let box: Rect | null = null
    const ids = new Set(this.state.selected)
    const walk = (items: LayerItem[]) => {
      for (const item of items) {
        if (item.kind === 'group') {
          if (ids.has(item.id)) box = unionRect(box, boundsOfItems(item.items))
          else walk(item.items)
        } else if (ids.has(item.id)) {
          box = unionRect(box, item.kind === 'shape' ? shapeBounds(item) : item.kind === 'stroke' ? strokeBounds(item) : null)
        }
      }
    }
    for (const layer of this.doc.layers) {
      walk(this.preview && layer.id === this.previewLayer ? this.preview : layer.items)
    }
    return box
  }

  private selectedShapes(): ShapeRecord[] {
    const ids = new Set(this.state.selected)
    const found: ShapeRecord[] = []
    const walk = (items: LayerItem[], inside: boolean) => {
      for (const item of items) {
        if (item.kind === 'group') walk(item.items, inside || ids.has(item.id))
        else if (item.kind === 'shape' && (inside || ids.has(item.id))) found.push(item)
      }
    }
    for (const layer of this.doc.layers) {
      walk(this.preview && layer.id === this.previewLayer ? this.preview : layer.items, false)
    }
    return found
  }

  private selectedShapeNow(): ShapeRecord | null {
    const shapes = this.selectedShapes()
    return shapes.length === 1 ? shapes[0]! : null
  }

  /** The one shape the user picked, not a shape that only sits inside a group. */
  private editingOne(): ShapeRecord | null {
    const shape = this.selectedShapeNow()
    return shape && this.state.selected.length === 1 && this.state.selected[0] === shape.id ? shape : null
  }

  private previewItem(item: LayerItem, ids: Set<string>, dx: number, dy: number, point: Point): LayerItem {
    if (item.kind === 'group') {
      if (ids.has(item.id)) {
        return { ...item, items: item.items.map((child) => this.transformDeep(child, dx, dy, point)) }
      }
      return { ...item, items: item.items.map((child) => this.previewItem(child, ids, dx, dy, point)) }
    }
    if (!ids.has(item.id)) return item
    return this.transformDeep(item, dx, dy, point)
  }

  private transformDeep(item: LayerItem, dx: number, dy: number, point: Point): LayerItem {
    if (item.kind === 'group') return { ...item, items: item.items.map((child) => this.transformDeep(child, dx, dy, point)) }
    if (this.drag === 'move') return this.snapMove(item, dx, dy)
    if (item.kind === 'stroke') return this.transformStroke(item, point)
    if (this.drag === 'point') return this.dragPoint(item, point)
    return this.dragBox(item, point)
  }

  private transformStroke(stroke: StrokeRecord, point: Point): StrokeRecord {
    const box = this.originBox
    if (!box) return stroke
    if (this.drag === 'rotate') {
      const cx = box.x + box.w / 2
      const cy = box.y + box.h / 2
      let delta = Math.atan2(point.y - cy, point.x - cx) - this.turnFrom
      if (this.state.snap) delta = snapAngle(this.turnOrigin + delta) - this.turnOrigin
      const c = Math.cos(delta)
      const s = Math.sin(delta)
      const points = new Float32Array(stroke.points)
      for (let i = 0; i < points.length; i += 4) {
        const dx = points[i]! - cx
        const dy = points[i + 1]! - cy
        points[i] = cx + dx * c - dy * s
        points[i + 1] = cy + dx * s + dy * c
      }
      return { ...stroke, points }
    }
    if (this.drag !== 'resize') return stroke
    const next = this.resizedBox(box, point)
    const sx = box.w === 0 ? 1 : next.w / box.w
    const sy = box.h === 0 ? 1 : next.h / box.h
    const points = new Float32Array(stroke.points)
    for (let i = 0; i < points.length; i += 4) {
      points[i] = next.x + (points[i]! - box.x) * sx
      points[i + 1] = next.y + (points[i + 1]! - box.y) * sy
    }
    return { ...stroke, points }
  }

  private hits(item: LayerItem, point: Point, slop: number): boolean {
    if (item.kind === 'shape') return hitShape(item, point.x, point.y, slop)
    if (item.kind === 'stroke') return hitStroke(item, point.x, point.y, slop)
    return item.items.some((child) => this.hits(child, point, slop))
  }

  private moveDeep(item: LayerItem, dx: number, dy: number): LayerItem {
    if (item.kind === 'group') return { ...item, items: item.items.map((child) => this.moveDeep(child, dx, dy)) }
    return this.snapMove(item, dx, dy)
  }

  private editItem(item: LayerItem, change: (item: LayerItem) => LayerItem): LayerItem {
    if (this.state.selected.includes(item.id)) {
      if (item.kind !== 'group') return change(item)
      return { ...item, items: item.items.map((child) => this.editDeep(child, change)) }
    }
    if (item.kind === 'group') return { ...item, items: item.items.map((child) => this.editItem(child, change)) }
    return item
  }

  private editDeep(item: LayerItem, change: (item: LayerItem) => LayerItem): LayerItem {
    if (item.kind === 'group') return { ...item, items: item.items.map((child) => this.editDeep(child, change)) }
    return change(item)
  }

  private dragRow(shape: ShapeRecord, point: Point): ShapeRecord {
    const box = this.selectionBox()
    if (!box || !this.down) return shape
    let { x, y, w, h } = box
    const right = box.x + box.w
    const bottom = box.y + box.h
    if (this.handle === 0 || this.handle === 3) {
      x = point.x
      w = right - point.x
    }
    if (this.handle === 1 || this.handle === 2) w = point.x - box.x
    if (this.handle === 0 || this.handle === 1) {
      y = point.y
      h = bottom - point.y
    }
    if (this.handle === 2 || this.handle === 3) h = point.y - box.y
    if (w < 0) {
      x += w
      w = -w
    }
    if (h < 0) {
      y += h
      h = -h
    }
    w = Math.max(8, w)
    h = Math.max(8, h)
    const sx = box.w === 0 ? 1 : w / box.w
    const sy = box.h === 0 ? 1 : h / box.h
    const next = cloneShape(shape)
    next.points = []
    for (let i = 0; i < shape.points.length; i += 2) {
      next.points.push(x + (shape.points[i]! - box.x) * sx, y + (shape.points[i + 1]! - box.y) * sy)
    }
    next.x = next.points[0] ?? x
    next.y = next.points[1] ?? y
    next.w = (next.points[2] ?? x) - next.x
    next.h = (next.points[3] ?? y) - next.y
    if (next.detail) next.detail.diameter = Math.max(8, (shape.detail?.diameter ?? 18) * ((sx + sy) / 2))
    return next
  }

  private withGarment(shape: ShapeRecord): ShapeRecord {
    if (!shape.detail || shape.detail.garmentId) return shape
    const cx = shape.x + shape.w / 2
    const cy = shape.y + shape.h / 2
    for (let i = this.doc.regions.length - 1; i >= 0; i--) {
      const region = this.doc.regions[i]!
      if (insideRings(region.rings, cx, cy)) {
        const next = cloneShape(shape)
        next.detail = { ...next.detail!, garmentId: region.id }
        return next
      }
    }
    return shape
  }

  private handleSpots(): { x: number; y: number }[] {
    const box = this.originBox ?? this.selectionBox()
    if (!box) return []
    const shape = this.state.selected.length === 1 ? this.selectedShapeNow() : null
    if (shape && isBoxed(shape) && (shape.rotation !== 0 || shape.flipX || shape.flipY)) {
      const cx = shape.x + shape.w / 2
      const cy = shape.y + shape.h / 2
      return [
        mapPoint(shape, shape.x, shape.y, cx, cy),
        mapPoint(shape, shape.x + shape.w, shape.y, cx, cy),
        mapPoint(shape, shape.x + shape.w, shape.y + shape.h, cx, cy),
        mapPoint(shape, shape.x, shape.y + shape.h, cx, cy),
        mapPoint(shape, cx, shape.y, cx, cy),
        mapPoint(shape, cx, shape.y + shape.h + 18 / this.scale(), cx, cy),
      ]
    }
    return [
      { x: box.x, y: box.y },
      { x: box.x + box.w, y: box.y },
      { x: box.x + box.w, y: box.y + box.h },
      { x: box.x, y: box.y + box.h },
      { x: box.x + box.w / 2, y: box.y },
      { x: box.x + box.w / 2, y: box.y + box.h + 18 / this.scale() },
    ]
  }

  private hitHandle(point: Point): number {
    const slop = HANDLE / this.scale()
    return this.handleSpots().findIndex((spot) => Math.hypot(point.x - spot.x, point.y - spot.y) <= slop)
  }

  private layerOf(id: string): LabLayer | null {
    for (const layer of this.doc.layers) if (contains(layer.items, id)) return layer
    return null
  }

  private drawLayer(): LabLayer | null {
    const layer = this.doc.activeLayer
    if (layer.locked || !layer.visible) {
      this.engine.setNotice(layer.locked ? 'This layer is locked.' : 'This layer is hidden.')
      return null
    }
    if (layer.fill) {
      this.engine.setNotice('Draw details on a drawing layer, not on a garment colour.')
      return null
    }
    return layer
  }

  private garmentId(): string | null {
    return this.doc.activeLayer.regionId
  }

  private scale(): number {
    return Math.max(0.05, this.engine.cssScale)
  }
}

function contains(items: LayerItem[], id: string): boolean {
  return items.some((item) => item.id === id || (item.kind === 'group' && contains(item.items, id)))
}

function containsSelected(item: LayerItem, selected: string[]): boolean {
  return item.kind === 'group' && item.items.some((child) => selected.includes(child.id) || containsSelected(child, selected))
}

function cloneItem(item: LayerItem, dx: number, dy: number): LayerItem {
  if (item.kind === 'shape') return moveShape(cloneShape(item, createId('sh')), dx, dy)
  if (item.kind === 'stroke') {
    const copy = moveStroke(item, dx, dy)
    return { ...copy, id: createId('s') }
  }
  return { ...item, id: createId('g'), items: item.items.map((child) => cloneItem(child, dx, dy)) }
}

function moveStroke(stroke: StrokeRecord, dx: number, dy: number): StrokeRecord {
  const points = new Float32Array(stroke.points)
  for (let i = 0; i < points.length; i += 4) {
    points[i] = points[i]! + dx
    points[i + 1] = points[i + 1]! + dy
  }
  return { ...stroke, points }
}

function strokeBounds(stroke: StrokeRecord): Rect {
  let minX = stroke.points[0] ?? 0
  let minY = stroke.points[1] ?? 0
  let maxX = minX
  let maxY = minY
  for (let i = 0; i < stroke.points.length; i += 4) {
    minX = Math.min(minX, stroke.points[i]!)
    minY = Math.min(minY, stroke.points[i + 1]!)
    maxX = Math.max(maxX, stroke.points[i]!)
    maxY = Math.max(maxY, stroke.points[i + 1]!)
  }
  const pad = stroke.size
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 }
}

function hitStroke(stroke: StrokeRecord, x: number, y: number, slop: number): boolean {
  const reach = stroke.size / 2 + slop
  for (let i = 0; i < stroke.points.length; i += 4) {
    if (Math.hypot(stroke.points[i]! - x, stroke.points[i + 1]! - y) <= reach) return true
  }
  return false
}

function pointInPoly(points: number[], x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const yi = points[i + 1]!
    const yj = points[j + 1]!
    const xi = points[i]!
    const xj = points[j]!
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1) + xi) inside = !inside
  }
  return inside
}

function snapAngle(rotation: number): number {
  const step = Math.PI / 12
  const snapped = Math.round(rotation / step) * step
  return Math.abs(snapped - rotation) < 0.08 ? snapped : rotation
}

export type { Dash }
