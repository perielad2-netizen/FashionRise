import type { LabView } from './types'

export type Size = { width: number; height: number }

const MAX_SCALE = 8
const FIT_MARGIN = 0.94
/** Part of the screen the paper must keep covering, so it cannot be lost. */
const KEEP_VISIBLE = 0.2

export function fitScale(doc: Size, screen: Size): number {
  return FIT_MARGIN * Math.min(screen.width / doc.width, screen.height / doc.height)
}

export function fitView(doc: Size, screen: Size): LabView {
  const scale = fitScale(doc, screen)
  return {
    scale,
    tx: (screen.width - doc.width * scale) / 2,
    ty: (screen.height - doc.height * scale) / 2,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function clampView(view: LabView, doc: Size, screen: Size): LabView {
  const min = fitScale(doc, screen) * 0.5
  const scale = clamp(view.scale, min, Math.max(MAX_SCALE, min))
  const keepX = Math.min(screen.width * KEEP_VISIBLE, doc.width * scale)
  const keepY = Math.min(screen.height * KEEP_VISIBLE, doc.height * scale)
  return {
    scale,
    tx: clamp(view.tx, keepX - doc.width * scale, screen.width - keepX),
    ty: clamp(view.ty, keepY - doc.height * scale, screen.height - keepY),
  }
}

export type Point = { x: number; y: number }

/**
 * Two-finger navigation: the document point under the old midpoint lands under
 * the new one while the scale follows the finger distance.
 */
export function pinchView(
  view: LabView,
  doc: Size,
  screen: Size,
  from: [Point, Point],
  to: [Point, Point],
): LabView {
  const before = Math.hypot(from[1].x - from[0].x, from[1].y - from[0].y)
  const after = Math.hypot(to[1].x - to[0].x, to[1].y - to[0].y)
  const factor = before > 0 && after > 0 ? after / before : 1
  const fromMid = { x: (from[0].x + from[1].x) / 2, y: (from[0].y + from[1].y) / 2 }
  const toMid = { x: (to[0].x + to[1].x) / 2, y: (to[0].y + to[1].y) / 2 }
  return zoomView(view, doc, screen, factor, fromMid, toMid)
}

export function zoomView(
  view: LabView,
  doc: Size,
  screen: Size,
  factor: number,
  anchor: Point,
  target: Point = anchor,
): LabView {
  const min = fitScale(doc, screen) * 0.5
  const scale = clamp(view.scale * factor, min, Math.max(MAX_SCALE, min))
  const docX = (anchor.x - view.tx) / view.scale
  const docY = (anchor.y - view.ty) / view.scale
  return clampView(
    { scale, tx: target.x - docX * scale, ty: target.y - docY * scale },
    doc,
    screen,
  )
}
