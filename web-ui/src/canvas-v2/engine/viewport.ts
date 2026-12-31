import type { LabView } from './types'

export type Size = { width: number; height: number }
export type Point = { x: number; y: number }

const MAX_SCALE = 8
const FIT_MARGIN = 0.94
/** Part of the screen the paper must keep covering, so it cannot be lost. */
const KEEP_VISIBLE = 0.2
const TURN = Math.PI * 2
const SNAP = (4 * Math.PI) / 180

export function rotate({ x, y }: Point, angle: number): Point {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

export function toScreen(view: LabView, point: Point): Point {
  const p = rotate(point, view.angle)
  return { x: p.x * view.scale + view.tx, y: p.y * view.scale + view.ty }
}

export function toDocument(view: LabView, point: Point): Point {
  const p = rotate({ x: point.x - view.tx, y: point.y - view.ty }, -view.angle)
  return { x: p.x / view.scale, y: p.y / view.scale }
}

export function fitScale(doc: Size, screen: Size): number {
  return FIT_MARGIN * Math.min(screen.width / doc.width, screen.height / doc.height)
}

export function fitView(doc: Size, screen: Size): LabView {
  const scale = fitScale(doc, screen)
  return {
    scale,
    angle: 0,
    tx: (screen.width - doc.width * scale) / 2,
    ty: (screen.height - doc.height * scale) / 2,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** The nearest right angle when close to one, where the page stays pixel-sharp. */
export function snapAngle(angle: number): number {
  const turned = ((angle % TURN) + TURN) % TURN
  const right = Math.round(turned / (Math.PI / 2)) * (Math.PI / 2)
  const result = Math.abs(turned - right) < SNAP ? right : turned
  return result >= TURN - 1e-9 ? 0 : result
}

export function clampView(view: LabView, doc: Size, screen: Size): LabView {
  const min = fitScale(doc, screen) * 0.5
  const scale = clamp(view.scale, min, Math.max(MAX_SCALE, min))
  const next = { ...view, scale }
  const corners = [
    { x: 0, y: 0 },
    { x: doc.width, y: 0 },
    { x: 0, y: doc.height },
    { x: doc.width, y: doc.height },
  ].map((corner) => toScreen(next, corner))
  const xs = corners.map((c) => c.x)
  const ys = corners.map((c) => c.y)
  const shift = (values: number[], length: number) => {
    const low = Math.min(...values)
    const high = Math.max(...values)
    const keep = Math.min(length * KEEP_VISIBLE, high - low)
    return clamp(0, keep - high, length - keep - low)
  }
  return { ...next, tx: next.tx + shift(xs, screen.width), ty: next.ty + shift(ys, screen.height) }
}

/** The document point under `anchor` lands under `target` after zooming and turning. */
export function zoomView(
  view: LabView,
  doc: Size,
  screen: Size,
  factor: number,
  anchor: Point,
  target: Point = anchor,
  turn = 0,
): LabView {
  const min = fitScale(doc, screen) * 0.5
  const scale = clamp(view.scale * factor, min, Math.max(MAX_SCALE, min))
  const angle = view.angle + turn
  const held = rotate(toDocument(view, anchor), angle)
  return clampView(
    { scale, angle, tx: target.x - held.x * scale, ty: target.y - held.y * scale },
    doc,
    screen,
  )
}

/** Two-finger navigation: move with the midpoint, scale with the distance, turn if allowed. */
export function pinchView(
  view: LabView,
  doc: Size,
  screen: Size,
  from: [Point, Point],
  to: [Point, Point],
  turning = false,
): LabView {
  const before = Math.hypot(from[1].x - from[0].x, from[1].y - from[0].y)
  const after = Math.hypot(to[1].x - to[0].x, to[1].y - to[0].y)
  const factor = before > 0 && after > 0 ? after / before : 1
  const fromMid = { x: (from[0].x + from[1].x) / 2, y: (from[0].y + from[1].y) / 2 }
  const toMid = { x: (to[0].x + to[1].x) / 2, y: (to[0].y + to[1].y) / 2 }
  return zoomView(view, doc, screen, factor, fromMid, toMid, turning ? twist(from, to) : 0)
}

/** Signed angle between two finger pairs, in the range -π…π. */
export function twist(from: [Point, Point], to: [Point, Point]): number {
  const a = Math.atan2(from[1].y - from[0].y, from[1].x - from[0].x)
  const b = Math.atan2(to[1].y - to[0].y, to[1].x - to[0].x)
  return Math.atan2(Math.sin(b - a), Math.cos(b - a))
}
