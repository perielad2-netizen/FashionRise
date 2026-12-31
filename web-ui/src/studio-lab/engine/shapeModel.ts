import { createId, type Rect } from './types'

export const SHAPE_KINDS = [
  'line',
  'circle',
  'ellipse',
  'rect',
  'roundRect',
  'square',
  'triangle',
  'polygon',
  'bezier',
  'path',
] as const
export type ShapeKind = (typeof SHAPE_KINDS)[number]

export const BUTTON_STYLES = ['round', 'twoHole', 'fourHole', 'snap'] as const
export type ButtonStyle = (typeof BUTTON_STYLES)[number]

export const POCKET_STYLES = ['patch', 'rounded', 'pointed', 'flap', 'welt', 'jeans'] as const
export type PocketStyle = (typeof POCKET_STYLES)[number]

export const STITCH_STYLES = ['single', 'double', 'dashed', 'zigzag', 'decorative'] as const
export type StitchStyle = (typeof STITCH_STYLES)[number]

export type Dash = 'solid' | 'dashed' | 'dotted'

/**
 * Optional facts a later tech pack can read. Canvas pixels are never treated as
 * a physical measurement; `quantity` is a count, not a size.
 */
export type DetailMeta = {
  role: 'button' | 'buttonRow' | 'pocket' | 'stitch' | 'decoration'
  button?: ButtonStyle
  pocket?: PocketStyle
  stitch?: StitchStyle
  garmentId?: string | null
  material?: string | null
  colorRef?: string | null
  construction?: string | null
  quantity?: number | null
  /** Button row only. The row stays one editable object until a button is detached. */
  count?: number
  curve?: number
  diameter?: number
  thread?: boolean
  stitchLength?: number
  spacing?: number
  stitchWidth?: number
  offset?: number
}

/** Editable vector. The page is rebuilt from this; tiles are only a cache. */
export type ShapeRecord = {
  kind: 'shape'
  id: string
  shape: ShapeKind
  x: number
  y: number
  w: number
  h: number
  /** Radians, around the centre. */
  rotation: number
  flipX: boolean
  flipY: boolean
  /** #rrggbb */
  stroke: string
  /** #rrggbb, or null for no fill. */
  fill: string | null
  strokeWidth: number
  opacity: number
  dash: Dash
  cornerRadius: number
  /** Page points for polygon, bezier, path and stitch, as x,y pairs. */
  points: number[]
  /** Bezier handles, two points per anchor: in-x, in-y, out-x, out-y. */
  handles: number[]
  detail: DetailMeta | null
}

export type ShapeStyle = Pick<
  ShapeRecord,
  'stroke' | 'fill' | 'strokeWidth' | 'opacity' | 'dash' | 'cornerRadius'
>

export const DEFAULT_SHAPE_STYLE: ShapeStyle = {
  stroke: '#1a1a1f',
  fill: null,
  strokeWidth: 2.5,
  opacity: 1,
  dash: 'solid',
  cornerRadius: 12,
}

export function blankShape(shape: ShapeKind, style: ShapeStyle = DEFAULT_SHAPE_STYLE): ShapeRecord {
  return {
    kind: 'shape',
    id: createId('sh'),
    shape,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    rotation: 0,
    flipX: false,
    flipY: false,
    ...style,
    points: [],
    handles: [],
    detail: null,
  }
}

/** A drag makes the shape. Square and circle keep equal sides without a key. */
export function shapeFromDrag(
  shape: ShapeKind,
  from: { x: number; y: number },
  to: { x: number; y: number },
  style: ShapeStyle,
): ShapeRecord {
  const record = blankShape(shape, style)
  if (shape === 'line') {
    record.x = from.x
    record.y = from.y
    record.w = to.x - from.x
    record.h = to.y - from.y
    return record
  }
  let w = to.x - from.x
  let h = to.y - from.y
  if (shape === 'circle' || shape === 'square') {
    const side = Math.max(Math.abs(w), Math.abs(h), 1)
    w = Math.sign(w || 1) * side
    h = Math.sign(h || 1) * side
  }
  record.x = w < 0 ? from.x + w : from.x
  record.y = h < 0 ? from.y + h : from.y
  record.w = Math.abs(w)
  record.h = Math.abs(h)
  if (shape === 'triangle' || shape === 'polygon') record.points = polygonPoints(record, shape === 'triangle' ? 3 : 5)
  if (shape === 'bezier') {
    record.points = [from.x, from.y, to.x, to.y]
    record.handles = defaultHandles(record.points)
  }
  if (shape === 'path') record.points = [from.x, from.y, to.x, to.y]
  return record
}

export function polygonPoints(shape: Pick<ShapeRecord, 'x' | 'y' | 'w' | 'h'>, sides: number): number[] {
  const cx = shape.x + shape.w / 2
  const cy = shape.y + shape.h / 2
  const rx = Math.max(shape.w / 2, 1)
  const ry = Math.max(shape.h / 2, 1)
  const points: number[] = []
  for (let i = 0; i < sides; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / sides
    points.push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry)
  }
  return points
}

function defaultHandles(points: number[]): number[] {
  const handles: number[] = []
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i]!
    const y = points[i + 1]!
    handles.push(x, y, x, y)
  }
  if (points.length >= 4) {
    const dx = (points[2]! - points[0]!) / 3
    const dy = (points[3]! - points[1]!) / 3
    handles[2] = points[0]! + dx
    handles[3] = points[1]! + dy
    handles[4] = points[2]! - dx
    handles[5] = points[3]! - dy
  }
  return handles
}

export function shapeBounds(shape: ShapeRecord): Rect {
  const pad = shape.strokeWidth / 2 + (shape.detail?.role === 'stitch' ? (shape.detail.stitchWidth ?? 2) : 0) + 1
  if (shape.detail?.role === 'buttonRow') {
    const centers = buttonCenters(shape)
    const reach = (shape.detail.diameter ?? 18) / 2 + pad
    let minX = centers[0]?.x ?? shape.x
    let minY = centers[0]?.y ?? shape.y
    let maxX = minX
    let maxY = minY
    for (const center of centers) {
      minX = Math.min(minX, center.x)
      minY = Math.min(minY, center.y)
      maxX = Math.max(maxX, center.x)
      maxY = Math.max(maxY, center.y)
    }
    return { x: minX - reach, y: minY - reach, w: maxX - minX + reach * 2, h: maxY - minY + reach * 2 }
  }
  if (shape.shape === 'line') {
    const cx = shape.x + shape.w / 2
    const cy = shape.y + shape.h / 2
    const a = mapPoint(shape, shape.x, shape.y, cx, cy)
    const b = mapPoint(shape, shape.x + shape.w, shape.y + shape.h, cx, cy)
    const x = Math.min(a.x, b.x)
    const y = Math.min(a.y, b.y)
    return { x: x - pad, y: y - pad, w: Math.abs(b.x - a.x) + pad * 2, h: Math.abs(b.y - a.y) + pad * 2 }
  }
  if (shape.shape === 'bezier' && shape.points.length >= 2) {
    // The curve stays inside the anchors and their handles.
    const xs = [...shape.points.filter((_, i) => i % 2 === 0), ...shape.handles.filter((_, i) => i % 2 === 0)]
    const ys = [...shape.points.filter((_, i) => i % 2 === 1), ...shape.handles.filter((_, i) => i % 2 === 1)]
    const minX = Math.min(...xs)
    const minY = Math.min(...ys)
    const maxX = Math.max(...xs)
    const maxY = Math.max(...ys)
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 }
  }
  if (shape.points.length >= 2 && shape.rotation === 0 && !shape.flipX && !shape.flipY) {
    let minX = shape.points[0]!
    let minY = shape.points[1]!
    let maxX = minX
    let maxY = minY
    for (let i = 2; i < shape.points.length; i += 2) {
      minX = Math.min(minX, shape.points[i]!)
      minY = Math.min(minY, shape.points[i + 1]!)
      maxX = Math.max(maxX, shape.points[i]!)
      maxY = Math.max(maxY, shape.points[i + 1]!)
    }
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 }
  }
  const box = rotatedBox(shape)
  return { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 }
}

function rotatedBox(shape: ShapeRecord): Rect {
  const cx = shape.x + shape.w / 2
  const cy = shape.y + shape.h / 2
  const corners = [
    [shape.x, shape.y],
    [shape.x + shape.w, shape.y],
    [shape.x + shape.w, shape.y + shape.h],
    [shape.x, shape.y + shape.h],
  ]
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of corners) {
    const p = mapPoint(shape, x!, y!, cx, cy)
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

export function mapPoint(
  shape: Pick<ShapeRecord, 'rotation' | 'flipX' | 'flipY'>,
  x: number,
  y: number,
  cx: number,
  cy: number,
): { x: number; y: number } {
  let dx = x - cx
  let dy = y - cy
  if (shape.flipX) dx = -dx
  if (shape.flipY) dy = -dy
  const c = Math.cos(shape.rotation)
  const s = Math.sin(shape.rotation)
  return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c }
}

export function unmapPoint(
  shape: Pick<ShapeRecord, 'rotation' | 'flipX' | 'flipY'>,
  x: number,
  y: number,
  cx: number,
  cy: number,
): { x: number; y: number } {
  const dx = x - cx
  const dy = y - cy
  const c = Math.cos(-shape.rotation)
  const s = Math.sin(-shape.rotation)
  let lx = dx * c - dy * s
  let ly = dx * s + dy * c
  if (shape.flipX) lx = -lx
  if (shape.flipY) ly = -ly
  return { x: cx + lx, y: cy + ly }
}

export function cloneShape(shape: ShapeRecord, id = shape.id): ShapeRecord {
  return {
    ...shape,
    id,
    points: [...shape.points],
    handles: [...shape.handles],
    detail: shape.detail ? { ...shape.detail } : null,
  }
}

/** Move, scale and rotate a shape. Points move with the box. */
export function transformShape(
  shape: ShapeRecord,
  next: { x: number; y: number; w: number; h: number; rotation: number },
): ShapeRecord {
  const copy = cloneShape(shape)
  const sx = shape.w === 0 ? 1 : next.w / shape.w
  const sy = shape.h === 0 ? 1 : next.h / shape.h
  const map = (x: number, y: number) => ({
    x: next.x + (x - shape.x) * (shape.shape === 'line' ? 1 : sx),
    y: next.y + (y - shape.y) * (shape.shape === 'line' ? 1 : sy),
  })
  if (shape.shape === 'line') {
    copy.x = next.x
    copy.y = next.y
    copy.w = next.w
    copy.h = next.h
    if (shape.points.length >= 4) {
      copy.points = []
      for (let i = 0; i < shape.points.length; i += 2) {
        const tx = shape.w === 0 ? 0 : (shape.points[i]! - shape.x) / shape.w
        const ty = shape.h === 0 ? 0 : (shape.points[i + 1]! - shape.y) / shape.h
        copy.points.push(next.x + tx * next.w, next.y + ty * next.h)
      }
    }
  } else {
    copy.x = next.x
    copy.y = next.y
    copy.w = next.w
    copy.h = next.h
    copy.points = []
    for (let i = 0; i < shape.points.length; i += 2) {
      const p = map(shape.points[i]!, shape.points[i + 1]!)
      copy.points.push(p.x, p.y)
    }
    copy.handles = []
    for (let i = 0; i < shape.handles.length; i += 2) {
      const p = map(shape.handles[i]!, shape.handles[i + 1]!)
      copy.handles.push(p.x, p.y)
    }
  }
  copy.rotation = next.rotation
  return copy
}

export function isBoxed(shape: ShapeRecord): boolean {
  return shape.points.length < 2 || shape.detail?.role === 'button'
}

/** Resize a box from one handle. A turned box keeps the opposite corner in place. */
export function resizeBoxed(
  shape: ShapeRecord,
  handle: number,
  point: { x: number; y: number },
  lockAspect: boolean,
): ShapeRecord {
  const cx = shape.x + shape.w / 2
  const cy = shape.y + shape.h / 2
  const local = unmapPoint(shape, point.x, point.y, cx, cy)
  let { x, y, w, h } = shape
  const right = shape.x + shape.w
  const bottom = shape.y + shape.h
  if (handle === 0 || handle === 3) {
    x = local.x
    w = right - local.x
  }
  if (handle === 1 || handle === 2) w = local.x - shape.x
  if (handle === 0 || handle === 1) {
    y = local.y
    h = bottom - local.y
  }
  if (handle === 2 || handle === 3) h = local.y - shape.y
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
  if (lockAspect || shape.shape === 'circle' || shape.shape === 'square') {
    const side = Math.max(w, h)
    w = side
    h = side
  }
  const next = transformShape(shape, { x, y, w, h, rotation: shape.rotation })
  const world = mapPoint(shape, x + w / 2, y + h / 2, cx, cy)
  next.x = world.x - w / 2
  next.y = world.y - h / 2
  return next
}

/** Turn a shape around a point that may sit outside the shape. */
export function rotateAround(shape: ShapeRecord, delta: number, cx: number, cy: number): ShapeRecord {
  if (isBoxed(shape)) {
    const copy = cloneShape(shape)
    const sx = shape.x + shape.w / 2
    const sy = shape.y + shape.h / 2
    const c = Math.cos(delta)
    const s = Math.sin(delta)
    const dx = sx - cx
    const dy = sy - cy
    copy.x = cx + dx * c - dy * s - shape.w / 2
    copy.y = cy + dx * s + dy * c - shape.h / 2
    copy.rotation += delta
    return copy
  }
  const copy = cloneShape(shape)
  const c = Math.cos(delta)
  const s = Math.sin(delta)
  const turn = (x: number, y: number) => ({
    x: cx + (x - cx) * c - (y - cy) * s,
    y: cy + (x - cx) * s + (y - cy) * c,
  })
  copy.points = mapPairs(copy.points, turn)
  copy.handles = mapPairs(copy.handles, turn)
  fitShape(copy)
  copy.rotation = 0
  return copy
}

/** Scale a shape from one box into another. */
export function scaleShape(shape: ShapeRecord, from: Rect, to: Rect): ShapeRecord {
  const sx = from.w === 0 ? 1 : to.w / from.w
  const sy = from.h === 0 ? 1 : to.h / from.h
  if (isBoxed(shape) && (shape.rotation !== 0 || shape.flipX || shape.flipY)) {
    // Stretch the turned box in page space, so a sideways rectangle grows sideways.
    const cx = shape.x + shape.w / 2
    const cy = shape.y + shape.h / 2
    const corners = [
      [shape.x, shape.y],
      [shape.x + shape.w, shape.y],
      [shape.x + shape.w, shape.y + shape.h],
      [shape.x, shape.y + shape.h],
    ].map(([x, y]) => {
      const p = mapPoint(shape, x!, y!, cx, cy)
      return { x: to.x + (p.x - from.x) * sx, y: to.y + (p.y - from.y) * sy }
    })
    const w = Math.max(4, Math.hypot(corners[1]!.x - corners[0]!.x, corners[1]!.y - corners[0]!.y))
    const h = Math.max(4, Math.hypot(corners[3]!.x - corners[0]!.x, corners[3]!.y - corners[0]!.y))
    const rotation = Math.atan2(corners[1]!.y - corners[0]!.y, corners[1]!.x - corners[0]!.x)
    const nx = (corners[0]!.x + corners[2]!.x) / 2
    const ny = (corners[0]!.y + corners[2]!.y) / 2
    const next = transformShape(shape, { x: nx - w / 2, y: ny - h / 2, w, h, rotation })
    next.flipX = false
    next.flipY = false
    return next
  }
  const cx = shape.x + shape.w / 2
  const cy = shape.y + shape.h / 2
  const nx = to.x + (cx - from.x) * sx
  const ny = to.y + (cy - from.y) * sy
  const w = Math.max(4, shape.w * sx)
  const h = Math.max(4, shape.h * sy)
  return transformShape(shape, { x: nx - w / 2, y: ny - h / 2, w, h, rotation: shape.rotation })
}

export function fitShape(shape: ShapeRecord): void {
  fitPoints(shape)
  for (let i = 0; i < shape.handles.length; i += 2) {
    const x = shape.handles[i]!
    const y = shape.handles[i + 1]!
    const right = Math.max(shape.x + shape.w, x)
    const bottom = Math.max(shape.y + shape.h, y)
    shape.x = Math.min(shape.x, x)
    shape.y = Math.min(shape.y, y)
    shape.w = Math.max(1, right - shape.x)
    shape.h = Math.max(1, bottom - shape.y)
  }
}

export function moveShape(shape: ShapeRecord, dx: number, dy: number): ShapeRecord {
  const copy = cloneShape(shape)
  copy.x += dx
  copy.y += dy
  copy.points = shape.points.map((n, i) => n + (i % 2 === 0 ? dx : dy))
  copy.handles = shape.handles.map((n, i) => n + (i % 2 === 0 ? dx : dy))
  return copy
}

function boxed(shape: ShapeRecord): boolean {
  return isBoxed(shape)
}

function fitPoints(shape: ShapeRecord): void {
  if (shape.points.length < 2) return
  let minX = shape.points[0]!
  let minY = shape.points[1]!
  let maxX = minX
  let maxY = minY
  for (let i = 2; i < shape.points.length; i += 2) {
    minX = Math.min(minX, shape.points[i]!)
    minY = Math.min(minY, shape.points[i + 1]!)
    maxX = Math.max(maxX, shape.points[i]!)
    maxY = Math.max(maxY, shape.points[i + 1]!)
  }
  shape.x = minX
  shape.y = minY
  shape.w = Math.max(1, maxX - minX)
  shape.h = Math.max(1, maxY - minY)
}

function mapPairs(values: number[], map: (x: number, y: number) => { x: number; y: number }): number[] {
  const next: number[] = []
  for (let i = 0; i < values.length; i += 2) {
    const point = map(values[i]!, values[i + 1]!)
    next.push(point.x, point.y)
  }
  return next
}

/** Turn a shape. Boxes keep a rotation. Pockets, stitches and rows turn their points. */
export function rotateShape(shape: ShapeRecord, delta: number): ShapeRecord {
  const copy = cloneShape(shape)
  if (boxed(copy)) {
    copy.rotation += delta
    return copy
  }
  const cx = copy.x + copy.w / 2
  const cy = copy.y + copy.h / 2
  const c = Math.cos(delta)
  const s = Math.sin(delta)
  const turn = (x: number, y: number) => ({
    x: cx + (x - cx) * c - (y - cy) * s,
    y: cy + (x - cx) * s + (y - cy) * c,
  })
  copy.points = mapPairs(copy.points, turn)
  copy.handles = mapPairs(copy.handles, turn)
  if (copy.shape === 'line' && copy.points.length >= 4) {
    copy.x = copy.points[0]!
    copy.y = copy.points[1]!
    copy.w = copy.points[2]! - copy.points[0]!
    copy.h = copy.points[3]! - copy.points[1]!
  } else fitPoints(copy)
  copy.rotation = 0
  return copy
}

/** Mirror a shape across its own centre. */
export function flipShape(shape: ShapeRecord, axis: 'horizontal' | 'vertical'): ShapeRecord {
  const copy = cloneShape(shape)
  if (boxed(copy)) {
    if (axis === 'horizontal') copy.flipX = !copy.flipX
    else copy.flipY = !copy.flipY
    return copy
  }
  const cx = copy.x + copy.w / 2
  const cy = copy.y + copy.h / 2
  const flip = (x: number, y: number) =>
    axis === 'horizontal' ? { x: cx * 2 - x, y } : { x, y: cy * 2 - y }
  copy.points = mapPairs(copy.points, flip)
  copy.handles = mapPairs(copy.handles, flip)
  if (copy.shape === 'line' && copy.points.length >= 4) {
    copy.x = copy.points[0]!
    copy.y = copy.points[1]!
    copy.w = copy.points[2]! - copy.points[0]!
    copy.h = copy.points[3]! - copy.points[1]!
  } else fitPoints(copy)
  return copy
}

export function mirrorShape(shape: ShapeRecord, axis: 'vertical' | 'horizontal', at: number): ShapeRecord {
  const copy = cloneShape(shape, createId('sh'))
  const flip = (x: number, y: number) =>
    axis === 'vertical' ? { x: at * 2 - x, y } : { x, y: at * 2 - y }
  if (shape.shape === 'line') {
    const a = flip(shape.x, shape.y)
    const b = flip(shape.x + shape.w, shape.y + shape.h)
    copy.x = a.x
    copy.y = a.y
    copy.w = b.x - a.x
    copy.h = b.y - a.y
  } else {
    const a = flip(shape.x, shape.y)
    const b = flip(shape.x + shape.w, shape.y + shape.h)
    copy.x = Math.min(a.x, b.x)
    copy.y = Math.min(a.y, b.y)
    copy.w = Math.abs(b.x - a.x)
    copy.h = Math.abs(b.y - a.y)
  }
  copy.points = []
  for (let i = 0; i < shape.points.length; i += 2) {
    const p = flip(shape.points[i]!, shape.points[i + 1]!)
    copy.points.push(p.x, p.y)
  }
  copy.handles = []
  for (let i = 0; i < shape.handles.length; i += 2) {
    const p = flip(shape.handles[i]!, shape.handles[i + 1]!)
    copy.handles.push(p.x, p.y)
  }
  copy.rotation = -shape.rotation
  if (axis === 'vertical') copy.flipX = !shape.flipX
  else copy.flipY = !shape.flipY
  return copy
}

export function pocketOutline(style: PocketStyle, x: number, y: number, w: number, h: number): number[] {
  const r = Math.min(w, h) * 0.18
  switch (style) {
    case 'patch':
      return [x, y, x + w, y, x + w, y + h, x, y + h]
    case 'rounded':
      return roundedRectPoints(x, y, w, h, r)
    case 'pointed':
      return [x, y, x + w, y, x + w, y + h * 0.62, x + w / 2, y + h, x, y + h * 0.62]
    case 'flap':
      return [x, y + h * 0.28, x + w, y + h * 0.28, x + w, y + h, x, y + h]
    case 'welt':
      return [x, y, x + w, y, x + w, y + h * 0.22, x, y + h * 0.22]
    case 'jeans':
      return [x, y + h * 0.18, x + w * 0.12, y, x + w, y, x + w, y + h, x, y + h]
  }
}

function roundedRectPoints(x: number, y: number, w: number, h: number, r: number): number[] {
  const rr = Math.min(r, w / 2, h / 2)
  const pts: number[] = []
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let i = 0; i <= 4; i++) {
      const a = a0 + ((a1 - a0) * i) / 4
      pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
    }
  }
  arc(x + w - rr, y + rr, -Math.PI / 2, 0)
  arc(x + w - rr, y + h - rr, 0, Math.PI / 2)
  arc(x + rr, y + h - rr, Math.PI / 2, Math.PI)
  arc(x + rr, y + rr, Math.PI, Math.PI * 1.5)
  return pts
}

export function buttonCenters(shape: ShapeRecord): { x: number; y: number }[] {
  const count = Math.max(1, Math.round(shape.detail?.count ?? 1))
  const curve = shape.detail?.curve ?? 0
  const x1 = shape.points[0] ?? shape.x
  const y1 = shape.points[1] ?? shape.y
  const x2 = shape.points[2] ?? shape.x + shape.w
  const y2 = shape.points[3] ?? shape.y + shape.h
  const mx = (x1 + x2) / 2
  const my = (y1 + y2) / 2
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy) || 1
  const cx = mx + (-dy / len) * curve
  const cy = my + (dx / len) * curve
  const centers: { x: number; y: number }[] = []
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1)
    const u = 1 - t
    centers.push({
      x: u * u * x1 + 2 * u * t * cx + t * t * x2,
      y: u * u * y1 + 2 * u * t * cy + t * t * y2,
    })
  }
  return centers
}

export function makeButton(
  x: number,
  y: number,
  diameter: number,
  style: ButtonStyle,
  look: ShapeStyle,
  thread: boolean,
  garmentId: string | null,
): ShapeRecord {
  const shape = blankShape('circle', look)
  shape.x = x - diameter / 2
  shape.y = y - diameter / 2
  shape.w = diameter
  shape.h = diameter
  shape.fill = look.fill ?? '#f4f1ea'
  shape.detail = {
    role: 'button',
    button: style,
    thread,
    garmentId,
    quantity: 1,
    diameter,
  }
  return shape
}

export function makePocket(
  style: PocketStyle,
  x: number,
  y: number,
  w: number,
  h: number,
  look: ShapeStyle,
  garmentId: string | null,
): ShapeRecord {
  const shape = blankShape('path', look)
  shape.x = x
  shape.y = y
  shape.w = w
  shape.h = h
  shape.points = pocketOutline(style, x, y, w, h)
  shape.fill = look.fill
  shape.detail = { role: 'pocket', pocket: style, garmentId, quantity: 1, construction: style }
  return shape
}

export function makeStitch(
  points: number[],
  style: StitchStyle,
  look: ShapeStyle,
  garmentId: string | null,
): ShapeRecord {
  const shape = blankShape('path', look)
  shape.points = [...points]
  shape.fill = null
  let minX = points[0] ?? 0
  let minY = points[1] ?? 0
  let maxX = minX
  let maxY = minY
  for (let i = 2; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]!)
    minY = Math.min(minY, points[i + 1]!)
    maxX = Math.max(maxX, points[i]!)
    maxY = Math.max(maxY, points[i + 1]!)
  }
  shape.x = minX
  shape.y = minY
  shape.w = Math.max(1, maxX - minX)
  shape.h = Math.max(1, maxY - minY)
  shape.detail = {
    role: 'stitch',
    stitch: style,
    garmentId,
    stitchLength: 7,
    spacing: 5,
    stitchWidth: style === 'double' ? 3 : 1.4,
    offset: 0,
    quantity: 1,
  }
  return shape
}

export function makeButtonRow(
  from: { x: number; y: number },
  to: { x: number; y: number },
  count: number,
  diameter: number,
  style: ButtonStyle,
  look: ShapeStyle,
  curve: number,
  thread: boolean,
  garmentId: string | null,
): ShapeRecord {
  const shape = blankShape('line', look)
  shape.x = from.x
  shape.y = from.y
  shape.w = to.x - from.x
  shape.h = to.y - from.y
  shape.points = [from.x, from.y, to.x, to.y]
  shape.fill = look.fill ?? '#f4f1ea'
  shape.detail = {
    role: 'buttonRow',
    button: style,
    count,
    curve,
    diameter,
    thread,
    garmentId,
    quantity: count,
  }
  return shape
}

export function readShape(raw: unknown): ShapeRecord | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  if (item.type !== 'shape' && item.kind !== 'shape') return null
  if (typeof item.id !== 'string' || !SHAPE_KINDS.includes(item.shape as ShapeKind)) return null
  const nums = ['x', 'y', 'w', 'h', 'rotation', 'strokeWidth', 'opacity', 'cornerRadius'] as const
  if (!nums.every((k) => typeof item[k] === 'number' && Number.isFinite(item[k]))) return null
  if (typeof item.stroke !== 'string' || !/^#[0-9a-f]{6}$/i.test(item.stroke)) return null
  if (item.fill !== null && (typeof item.fill !== 'string' || !/^#[0-9a-f]{6}$/i.test(item.fill))) return null
  if (item.dash !== 'solid' && item.dash !== 'dashed' && item.dash !== 'dotted') return null
  const points = Array.isArray(item.points) ? item.points : []
  const handles = Array.isArray(item.handles) ? item.handles : []
  if (points.length % 2 !== 0 || handles.length % 2 !== 0) return null
  if (!points.every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  if (!handles.every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  if ((item.opacity as number) < 0 || (item.opacity as number) > 1) return null
  return {
    kind: 'shape',
    id: item.id,
    shape: item.shape as ShapeKind,
    x: item.x as number,
    y: item.y as number,
    w: item.w as number,
    h: item.h as number,
    rotation: item.rotation as number,
    flipX: item.flipX === true,
    flipY: item.flipY === true,
    stroke: item.stroke,
    fill: item.fill as string | null,
    strokeWidth: item.strokeWidth as number,
    opacity: item.opacity as number,
    dash: item.dash,
    cornerRadius: item.cornerRadius as number,
    points: points as number[],
    handles: handles as number[],
    detail: readDetail(item.detail),
  }
}

function readDetail(raw: unknown): DetailMeta | null {
  if (!raw || typeof raw !== 'object') return null
  const d = raw as DetailMeta
  if (d.role !== 'button' && d.role !== 'buttonRow' && d.role !== 'pocket' && d.role !== 'stitch' && d.role !== 'decoration') {
    return null
  }
  return { ...d }
}

export function saveShape(shape: ShapeRecord): Record<string, unknown> {
  const { kind: _kind, ...rest } = shape
  return { type: 'shape', ...rest }
}
