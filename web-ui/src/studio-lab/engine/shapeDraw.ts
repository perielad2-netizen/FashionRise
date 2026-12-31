import {
  buttonCenters,
  mapPoint,
  shapeBounds,
  unmapPoint,
  type ShapeRecord,
  type StitchStyle,
} from './shapeModel'
import { intersectRect, type Rect } from './types'

export function drawShape(ctx: CanvasRenderingContext2D, shape: ShapeRecord): void {
  if (shape.opacity <= 0) return
  ctx.save()
  ctx.globalAlpha *= shape.opacity
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = shape.stroke
  ctx.fillStyle = shape.fill ?? 'transparent'
  ctx.lineWidth = Math.max(0.4, shape.strokeWidth)
  setDash(ctx, shape)
  const cx = shape.x + shape.w / 2
  const cy = shape.y + shape.h / 2
  const boxed = shape.points.length < 2 || shape.detail?.role === 'button'
  if (boxed && (shape.rotation !== 0 || shape.flipX || shape.flipY)) {
    ctx.translate(cx, cy)
    ctx.rotate(shape.rotation)
    ctx.scale(shape.flipX ? -1 : 1, shape.flipY ? -1 : 1)
    ctx.translate(-cx, -cy)
  }
  if (shape.detail?.role === 'button') drawButton(ctx, shape, cx, cy, Math.max(shape.w, shape.h) / 2)
  else if (shape.detail?.role === 'buttonRow') drawButtonRow(ctx, shape)
  else if (shape.detail?.role === 'stitch') drawStitch(ctx, shape)
  else drawGeometry(ctx, shape)
  ctx.restore()
}

function setDash(ctx: CanvasRenderingContext2D, shape: ShapeRecord): void {
  const w = Math.max(1, shape.strokeWidth)
  if (shape.dash === 'dashed') ctx.setLineDash([w * 3.2, w * 2.2])
  else if (shape.dash === 'dotted') ctx.setLineDash([w * 0.2, w * 2.1])
  else ctx.setLineDash([])
}

/** Direction from the pocket body out through its opening, and the body height. */
function pocketOut(shape: ShapeRecord): { x: number; y: number; height: number } {
  const p = shape.points
  const topX = (p[0]! + p[2]!) / 2
  const topY = (p[1]! + p[3]!) / 2
  const botX = (p[4]! + p[6]!) / 2
  const botY = (p[5]! + p[7]!) / 2
  const height = Math.hypot(topX - botX, topY - botY) || 1
  return { x: (topX - botX) / height, y: (topY - botY) / height, height }
}

function flapPoints(shape: ShapeRecord): number[] {
  const p = shape.points
  const out = pocketOut(shape)
  const rise = out.height * (0.28 / 0.72)
  const dx = p[2]! - p[0]!
  const dy = p[3]! - p[1]!
  return [
    p[0]!,
    p[1]!,
    p[0]! + dx * 0.08 + out.x * rise,
    p[1]! + dy * 0.08 + out.y * rise,
    p[2]! - dx * 0.08 + out.x * rise,
    p[3]! - dy * 0.08 + out.y * rise,
    p[2]!,
    p[3]!,
  ]
}

function weltPoints(shape: ShapeRecord): number[] {
  const p = shape.points
  const out = pocketOut(shape)
  const dx = p[2]! - p[0]!
  const dy = p[3]! - p[1]!
  const drop = out.height * (0.08 / 0.22)
  return [
    p[0]! + dx * 0.08 - out.x * drop,
    p[1]! + dy * 0.08 - out.y * drop,
    p[2]! - dx * 0.08 - out.x * drop,
    p[3]! - dy * 0.08 - out.y * drop,
  ]
}

function drawGeometry(ctx: CanvasRenderingContext2D, shape: ShapeRecord): void {
  ctx.beginPath()
  trace(ctx, shape)
  if (shape.fill && shape.shape !== 'line') ctx.fill()
  if (shape.strokeWidth > 0) ctx.stroke()
  if (shape.detail?.role === 'pocket' && shape.detail.pocket === 'flap' && shape.points.length >= 4) {
    const flap = flapPoints(shape)
    ctx.beginPath()
    ctx.moveTo(flap[0]!, flap[1]!)
    ctx.lineTo(flap[2]!, flap[3]!)
    ctx.lineTo(flap[4]!, flap[5]!)
    ctx.lineTo(flap[6]!, flap[7]!)
    ctx.stroke()
  }
  if (shape.detail?.role === 'pocket' && shape.detail.pocket === 'welt' && shape.points.length >= 4) {
    const welt = weltPoints(shape)
    ctx.beginPath()
    ctx.moveTo(welt[0]!, welt[1]!)
    ctx.lineTo(welt[2]!, welt[3]!)
    ctx.stroke()
  }
}

function trace(ctx: CanvasRenderingContext2D, shape: ShapeRecord): void {
  const { x, y, w, h } = shape
  switch (shape.shape) {
    case 'line':
      ctx.moveTo(shape.x, shape.y)
      ctx.lineTo(shape.x + shape.w, shape.y + shape.h)
      return
    case 'circle':
    case 'ellipse': {
      const rx = Math.max(Math.abs(w) / 2, 0.5)
      const ry = shape.shape === 'circle' ? rx : Math.max(Math.abs(h) / 2, 0.5)
      ctx.ellipse(x + w / 2, y + h / 2, rx, ry, 0, 0, Math.PI * 2)
      return
    }
    case 'rect':
    case 'square':
      ctx.rect(x, y, w, h)
      return
    case 'roundRect': {
      const r = Math.min(Math.max(0, shape.cornerRadius), Math.abs(w) / 2, Math.abs(h) / 2)
      ctx.moveTo(x + r, y)
      ctx.arcTo(x + w, y, x + w, y + h, r)
      ctx.arcTo(x + w, y + h, x, y + h, r)
      ctx.arcTo(x, y + h, x, y, r)
      ctx.arcTo(x, y, x + w, y, r)
      ctx.closePath()
      return
    }
    case 'triangle':
    case 'polygon':
    case 'path':
      tracePoints(ctx, shape.points, shape.shape !== 'path' || shape.detail?.role === 'pocket')
      return
    case 'bezier':
      traceBezier(ctx, shape)
      return
  }
}

function tracePoints(ctx: CanvasRenderingContext2D, points: number[], close: boolean): void {
  if (points.length < 4) return
  ctx.moveTo(points[0]!, points[1]!)
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!)
  if (close) ctx.closePath()
}

function traceBezier(ctx: CanvasRenderingContext2D, shape: ShapeRecord): void {
  const { points, handles } = shape
  if (points.length < 4) return
  ctx.moveTo(points[0]!, points[1]!)
  for (let i = 2; i < points.length; i += 2) {
    const prev = i - 2
    const c1x = handles[prev + 2] ?? points[prev]!
    const c1y = handles[prev + 3] ?? points[prev + 1]!
    // Each anchor stores in then out. The end of the segment uses the next anchor's in handle.
    const c2x = handles[i + 2] ?? points[i]!
    const c2y = handles[i + 3] ?? points[i + 1]!
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, points[i]!, points[i + 1]!)
  }
}

function drawButton(
  ctx: CanvasRenderingContext2D,
  shape: ShapeRecord,
  cx: number,
  cy: number,
  radius: number,
): void {
  const r = Math.max(2, radius)
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  if (shape.fill) ctx.fill()
  ctx.stroke()
  const style = shape.detail?.button ?? 'round'
  const hole = Math.max(1.1, r * 0.16)
  const spots =
    style === 'twoHole'
      ? [
          [0, -r * 0.28],
          [0, r * 0.28],
        ]
      : style === 'fourHole'
        ? [
            [-r * 0.26, -r * 0.26],
            [r * 0.26, -r * 0.26],
            [-r * 0.26, r * 0.26],
            [r * 0.26, r * 0.26],
          ]
        : style === 'snap'
          ? [[0, 0]]
          : []
  ctx.fillStyle = shape.stroke
  for (const [dx, dy] of spots) {
    ctx.beginPath()
    ctx.arc(cx + dx!, cy + dy!, style === 'snap' ? hole * 1.6 : hole, 0, Math.PI * 2)
    ctx.fill()
  }
  if (style === 'snap') {
    ctx.beginPath()
    ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2)
    ctx.stroke()
  }
  if (shape.detail?.thread && style !== 'round' && style !== 'snap') {
    ctx.beginPath()
    ctx.moveTo(cx - hole, cy - r * 0.28)
    ctx.lineTo(cx + hole, cy + r * 0.28)
    ctx.moveTo(cx + hole, cy - r * 0.28)
    ctx.lineTo(cx - hole, cy + r * 0.28)
    ctx.stroke()
  }
}

function drawButtonRow(ctx: CanvasRenderingContext2D, shape: ShapeRecord): void {
  const d = shape.detail?.diameter ?? 18
  for (const c of buttonCenters(shape)) {
    drawButton(ctx, { ...shape, detail: { ...shape.detail!, role: 'button' } }, c.x, c.y, d / 2)
  }
}

function drawStitch(ctx: CanvasRenderingContext2D, shape: ShapeRecord): void {
  const style = shape.detail?.stitch ?? 'single'
  const length = Math.max(2, shape.detail?.stitchLength ?? 7)
  const gap = Math.max(1.5, shape.detail?.spacing ?? 5)
  const width = Math.max(0.6, shape.detail?.stitchWidth ?? shape.strokeWidth)
  const offset = shape.detail?.offset ?? 0
  const path = offsetPath(shape.points, offset)
  ctx.lineWidth = width
  ctx.setLineDash([])
  if (style === 'zigzag') {
    strokeZigzag(ctx, path, length, width * 2.2)
    return
  }
  if (style === 'decorative') {
    strokeDashes(ctx, path, length, gap)
    strokeDashes(ctx, offsetPath(shape.points, offset + width * 2.4), length * 0.45, gap * 1.4)
    return
  }
  if (style === 'double') {
    strokeDashes(ctx, offsetPath(shape.points, offset - width), length, gap)
    strokeDashes(ctx, offsetPath(shape.points, offset + width), length, gap)
    return
  }
  if (style === 'dashed') ctx.setLineDash([length, gap])
  else ctx.setLineDash([length, gap * 0.55])
  ctx.beginPath()
  tracePoints(ctx, path, false)
  ctx.stroke()
}

function strokeDashes(ctx: CanvasRenderingContext2D, points: number[], length: number, gap: number): void {
  ctx.setLineDash([length, gap])
  ctx.beginPath()
  tracePoints(ctx, points, false)
  ctx.stroke()
  ctx.setLineDash([])
}

function strokeZigzag(ctx: CanvasRenderingContext2D, points: number[], step: number, amp: number): void {
  const samples = samplePath(points, Math.max(2, step / 2))
  if (samples.length < 2) return
  ctx.beginPath()
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i]!
    const n = samples[Math.min(samples.length - 1, i + 1)]!
    const dx = n.x - p.x
    const dy = n.y - p.y
    const len = Math.hypot(dx, dy) || 1
    const side = i % 2 === 0 ? 1 : -1
    const x = p.x + (-dy / len) * amp * side
    const y = p.y + (dx / len) * amp * side
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}

function samplePath(points: number[], step: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (let i = 2; i < points.length; i += 2) {
    const x0 = points[i - 2]!
    const y0 = points[i - 1]!
    const x1 = points[i]!
    const y1 = points[i + 1]!
    const len = Math.hypot(x1 - x0, y1 - y0)
    const n = Math.max(1, Math.ceil(len / step))
    for (let s = 0; s < n; s++) {
      const t = s / n
      out.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t })
    }
  }
  if (points.length >= 2) out.push({ x: points[points.length - 2]!, y: points[points.length - 1]! })
  return out
}

function offsetPath(points: number[], offset: number): number[] {
  if (offset === 0 || points.length < 4) return points
  const out: number[] = []
  for (let i = 0; i < points.length; i += 2) {
    const prev = Math.max(0, i - 2)
    const next = Math.min(points.length - 2, i + 2)
    const dx = points[next]! - points[prev]!
    const dy = points[next + 1]! - points[prev + 1]!
    const len = Math.hypot(dx, dy) || 1
    out.push(points[i]! + (-dy / len) * offset, points[i + 1]! + (dx / len) * offset)
  }
  return out
}

export function hitShape(shape: ShapeRecord, x: number, y: number, slop: number): boolean {
  const bounds = shapeBounds(shape)
  if (x < bounds.x - slop || y < bounds.y - slop || x > bounds.x + bounds.w + slop || y > bounds.y + bounds.h + slop) {
    return false
  }
  if (shape.detail?.role === 'buttonRow') {
    const r = (shape.detail.diameter ?? 18) / 2 + slop
    return buttonCenters(shape).some((c) => Math.hypot(c.x - x, c.y - y) <= r)
  }
  const cx = shape.x + shape.w / 2
  const cy = shape.y + shape.h / 2
  const local = shape.points.length < 2 ? unmapPoint(shape, x, y, cx, cy) : { x, y }
  if (shape.shape === 'line') {
    return distToSegment(local.x, local.y, shape.x, shape.y, shape.x + shape.w, shape.y + shape.h) <= shape.strokeWidth / 2 + slop
  }
  const closed = shape.shape !== 'path' && shape.shape !== 'bezier'
  if ((shape.fill || closed || shape.detail?.role === 'pocket') && pointInShape(shape, local.x, local.y)) return true
  return nearOutline(shape, local.x, local.y, slop + shape.strokeWidth / 2)
}

function pointInShape(shape: ShapeRecord, x: number, y: number): boolean {
  if (shape.shape === 'circle' || shape.shape === 'ellipse') {
    const rx = Math.max(shape.w / 2, 0.5)
    const ry = shape.shape === 'circle' ? rx : Math.max(shape.h / 2, 0.5)
    const dx = (x - (shape.x + shape.w / 2)) / rx
    const dy = (y - (shape.y + shape.h / 2)) / ry
    return dx * dx + dy * dy <= 1
  }
  if (shape.points.length >= 6) return pointInPoly(shape.points, x, y)
  return x >= shape.x && y >= shape.y && x <= shape.x + shape.w && y <= shape.y + shape.h
}

function nearOutline(shape: ShapeRecord, x: number, y: number, slop: number): boolean {
  if (shape.shape === 'bezier' && shape.points.length >= 4) return nearBezier(shape, x, y, slop)
  if (shape.points.length >= 4) {
    for (let i = 2; i < shape.points.length; i += 2) {
      if (distToSegment(x, y, shape.points[i - 2]!, shape.points[i - 1]!, shape.points[i]!, shape.points[i + 1]!) <= slop) {
        return true
      }
    }
    return false
  }
  if (shape.shape === 'circle' || shape.shape === 'ellipse') {
    const rx = Math.max(shape.w / 2, 0.5)
    const ry = shape.shape === 'circle' ? rx : Math.max(shape.h / 2, 0.5)
    const dx = (x - (shape.x + shape.w / 2)) / rx
    const dy = (y - (shape.y + shape.h / 2)) / ry
    const d = Math.abs(Math.hypot(dx, dy) - 1) * Math.min(rx, ry)
    return d <= slop
  }
  const inside =
    x >= shape.x - slop && y >= shape.y - slop && x <= shape.x + shape.w + slop && y <= shape.y + shape.h + slop
  const deep = x >= shape.x + slop && y >= shape.y + slop && x <= shape.x + shape.w - slop && y <= shape.y + shape.h - slop
  return inside && !deep
}

function pointInPoly(points: number[], x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const xi = points[i]!
    const yi = points[i + 1]!
    const xj = points[j]!
    const yj = points[j + 1]!
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1) + xi) inside = !inside
  }
  return inside
}

function nearBezier(shape: ShapeRecord, x: number, y: number, slop: number): boolean {
  const { points, handles } = shape
  for (let i = 2; i < points.length; i += 2) {
    const prev = i - 2
    const x0 = points[prev]!
    const y0 = points[prev + 1]!
    const x1 = handles[prev + 2] ?? x0
    const y1 = handles[prev + 3] ?? y0
    const x2 = handles[i + 2] ?? points[i]!
    const y2 = handles[i + 3] ?? points[i + 1]!
    const x3 = points[i]!
    const y3 = points[i + 1]!
    let lastX = x0
    let lastY = y0
    for (let step = 1; step <= 16; step += 1) {
      const t = step / 16
      const u = 1 - t
      const px = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3
      const py = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3
      if (distToSegment(x, y, lastX, lastY, px, py) <= slop) return true
      lastX = px
      lastY = py
    }
  }
  return false
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = dx * dx + dy * dy
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

export function shapeTouches(shape: ShapeRecord, area: Rect): boolean {
  return intersectRect(shapeBounds(shape), area) !== null
}

export function controlPoints(shape: ShapeRecord): { x: number; y: number; kind: 'anchor' | 'handle' }[] {
  const points: { x: number; y: number; kind: 'anchor' | 'handle' }[] = []
  if (shape.shape === 'bezier') {
    for (let i = 0; i < shape.points.length; i += 2) {
      points.push({ x: shape.points[i]!, y: shape.points[i + 1]!, kind: 'anchor' })
      const base = (i / 2) * 4
      if (shape.handles.length >= base + 4) {
        points.push({ x: shape.handles[base]!, y: shape.handles[base + 1]!, kind: 'handle' })
        points.push({ x: shape.handles[base + 2]!, y: shape.handles[base + 3]!, kind: 'handle' })
      }
    }
    return points
  }
  if (shape.points.length >= 4 && shape.detail?.role !== 'buttonRow') {
    for (let i = 0; i < shape.points.length; i += 2) points.push({ x: shape.points[i]!, y: shape.points[i + 1]!, kind: 'anchor' })
    return points
  }
  if (shape.shape === 'line') {
    points.push({ x: shape.x, y: shape.y, kind: 'anchor' }, { x: shape.x + shape.w, y: shape.y + shape.h, kind: 'anchor' })
    return points
  }
  const cx = shape.x + shape.w / 2
  const cy = shape.y + shape.h / 2
  for (const [x, y] of [
    [shape.x, shape.y],
    [shape.x + shape.w, shape.y],
    [shape.x + shape.w, shape.y + shape.h],
    [shape.x, shape.y + shape.h],
  ]) {
    const p = mapPoint(shape, x!, y!, cx, cy)
    points.push({ ...p, kind: 'anchor' })
  }
  return points
}

export type { StitchStyle }
