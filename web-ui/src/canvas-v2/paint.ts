import { paintFillsWithErasers } from '@/lib/exportCanvas'
import type { FillOp } from '@/lib/fills'
import { paintFillOps } from '@/lib/paintFills'
import {
  compositeLogicalLayers,
  paintLogicalArtworkLayers,
  paintProfessionalDrawStroke,
  paintEraseOnContext,
} from '@/lib/professionalBrushes'
import { PAPER_HEIGHT, PAPER_ORIGIN_X, PAPER_ORIGIN_Y, PAPER_WIDTH } from '@/lib/paperBounds'
import type { Stroke } from '@/lib/strokes'
import { BrushPainter } from './engine/brushPainter'
import { createDomCanvas, freeCanvas, resetContext } from './engine/types'
import { marksForRecord } from './engine/strokeBuilder'
import { isCanvasV2, styleOf, type CanvasStroke } from './model'

const painter = new BrushPainter(createDomCanvas)
let scratch: HTMLCanvasElement | null = null

function scratchCanvas(): HTMLCanvasElement {
  if (!scratch) scratch = createDomCanvas(PAPER_WIDTH, PAPER_HEIGHT)
  return scratch
}

function legacyOnly(strokes: CanvasStroke[]): strokes is Stroke[] {
  return strokes.every((stroke) => !isCanvasV2(stroke))
}

function garmentAlpha(fills: FillOp[]): HTMLCanvasElement | null {
  if (fills.length === 0) return null
  const canvas = createDomCanvas(PAPER_WIDTH, PAPER_HEIGHT)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.translate(-PAPER_ORIGIN_X, -PAPER_ORIGIN_Y)
  paintFillOps(ctx, fills)
  return canvas
}

/** Paint one versioned Canvas 2.0 stroke in paper space. */
export function paintV2Stroke(ctx: CanvasRenderingContext2D, stroke: CanvasStroke): void {
  if (!isCanvasV2(stroke) || stroke.tool !== 'draw') return
  const style = styleOf(stroke)
  const marks = marksForRecord({ ...style, kind: 'stroke', id: stroke.id, points: Float32Array.from(stroke.canvasV2.samples) })
  const buffer = scratchCanvas()
  const ink = buffer.getContext('2d')
  if (!ink) return
  resetContext(ink)
  ink.clearRect(0, 0, PAPER_WIDTH, PAPER_HEIGHT)
  const at = { scale: 1, tx: -PAPER_ORIGIN_X, ty: -PAPER_ORIGIN_Y }
  painter.paint(ink, at, { ...style, opacity: 1 }, marks, 1)
  painter.finish(ink, at, style, 1, { x: 0, y: 0, w: PAPER_WIDTH, h: PAPER_HEIGHT })
  ctx.save()
  resetContext(ctx)
  ctx.globalAlpha = style.opacity
  ctx.globalCompositeOperation = style.brush === 'marker' ? 'multiply' : 'source-over'
  ctx.drawImage(buffer, 0, 0)
  ctx.restore()
}

function paintFills(target: CanvasRenderingContext2D, fills: FillOp[], strokes: Stroke[]): void {
  if (fills.length === 0) return
  const fill = createDomCanvas(PAPER_WIDTH, PAPER_HEIGHT)
  const fillCtx = fill.getContext('2d')
  if (!fillCtx) return
  fillCtx.translate(-PAPER_ORIGIN_X, -PAPER_ORIGIN_Y)
  paintFillsWithErasers(fillCtx, fills, strokes)
  target.drawImage(fill, 0, 0)
  freeCanvas(fill)
}

function paintLegacyArtwork(target: CanvasRenderingContext2D, strokes: Stroke[], fills: FillOp[]): void {
  if (strokes.length === 0) return
  const layers = paintLogicalArtworkLayers(PAPER_WIDTH, PAPER_HEIGHT, strokes, {
    originX: PAPER_ORIGIN_X,
    originY: PAPER_ORIGIN_Y,
    fills,
  })
  compositeLogicalLayers(target, layers, PAPER_WIDTH, PAPER_HEIGHT)
  freeCanvas(layers.shade)
  freeCanvas(layers.ink)
  freeCanvas(layers.highlight)
}

function paintLegacyDocument(target: CanvasRenderingContext2D, strokes: Stroke[], fills: FillOp[]): void {
  resetContext(target)
  target.clearRect(0, 0, PAPER_WIDTH, PAPER_HEIGHT)
  paintFills(target, fills, strokes)
  paintLegacyArtwork(target, strokes, fills)
}

function paintMixed(target: CanvasRenderingContext2D, strokes: CanvasStroke[], fills: FillOp[]): void {
  // Strokes drawn before the first Canvas 2.0 mark keep the production layer composite.
  // Later strokes are applied in order so a new mark cannot rewrite older charcoal.
  const firstNew = strokes.findIndex((stroke) => isCanvasV2(stroke))
  const head = strokes.slice(0, firstNew < 0 ? strokes.length : firstNew)
  resetContext(target)
  target.clearRect(0, 0, PAPER_WIDTH, PAPER_HEIGHT)
  paintFills(target, fills, strokes)
  paintLegacyArtwork(target, head, fills)
  const tail = strokes.slice(head.length)
  const alpha = tail.some((stroke) => stroke.garmentMask) ? garmentAlpha(fills) : null
  target.save()
  target.translate(-PAPER_ORIGIN_X, -PAPER_ORIGIN_Y)
  for (const stroke of tail) {
    if (stroke.tool === 'erase') {
      paintEraseOnContext(target, stroke)
      continue
    }
    if (isCanvasV2(stroke)) {
      target.save()
      target.setTransform(1, 0, 0, 1, 0, 0)
      paintV2Stroke(target, stroke)
      target.restore()
      continue
    }
    paintProfessionalDrawStroke(target, stroke, {
      garmentAlpha: stroke.garmentMask ? alpha : null,
    })
  }
  target.restore()
  if (alpha) freeCanvas(alpha)
}

/** Completed artwork at paper resolution. Legacy-only documents use the production painters. */
export function paintArtwork(target: CanvasRenderingContext2D, strokes: CanvasStroke[], fills: FillOp[]): void {
  if (legacyOnly(strokes)) paintLegacyDocument(target, strokes, fills)
  else paintMixed(target, strokes, fills)
}

export function artworkCanvas(strokes: CanvasStroke[], fills: FillOp[]): HTMLCanvasElement {
  const canvas = createDomCanvas(PAPER_WIDTH, PAPER_HEIGHT)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D unavailable')
  paintArtwork(ctx, strokes, fills)
  return canvas
}

/** Add one finished stroke without repainting earlier artwork, when that stays faithful. */
export function appendStroke(
  target: CanvasRenderingContext2D,
  previous: CanvasStroke[],
  stroke: CanvasStroke,
  fills: FillOp[],
): boolean {
  if (stroke.tool === 'erase' || fills.length > 0) return false
  if (!isCanvasV2(stroke)) return false
  if (previous.some((item) => item.tool === 'erase')) return false
  paintV2Stroke(target, stroke)
  return true
}
