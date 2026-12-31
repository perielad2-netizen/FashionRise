import { BRUSHES, type BrushSettings } from './brushes'
import type { BrushPainter } from './brushPainter'
import { StrokeBuilder } from './strokeBuilder'
import { context2d, freeCanvas, resetContext, type BrushId, type CanvasFactory } from './types'

const SAMPLES = 60

/** Draws a sample stroke with the real brush engine, so the preview cannot lie. */
export function drawBrushPreview(
  canvas: HTMLCanvasElement,
  painter: BrushPainter,
  createCanvas: CanvasFactory,
  brush: BrushId,
  color: string,
  settings: BrushSettings,
  /** Preview pixels per document pixel. */
  scale: number,
): void {
  const { width, height } = canvas
  const { stabilization: _, ...rest } = settings
  // Big brushes are shown as large as the preview allows.
  const size = Math.min(rest.size * scale, height * 0.55)
  const style = { ...rest, brush, color, size, string: 0 }
  const builder = new StrokeBuilder(style)
  const inset = Math.min(width * 0.25, size * 0.7 + 6)
  for (let i = 0; i <= SAMPLES; i += 1) {
    const t = i / SAMPLES
    const x = inset + (width - 2 * inset) * t
    const y = height / 2 + Math.sin(t * Math.PI * 2) * Math.max(0, height * 0.42 - size / 2)
    builder.push(x, y, 0.12 + 0.76 * Math.sin(Math.PI * t) ** 1.2, 0)
  }
  builder.finish()

  const at = { scale: 1, tx: 0, ty: 0 }
  const layer = createCanvas(width, height)
  const ctx = context2d(layer)
  painter.paint(ctx, at, style, builder.marks, scale)
  painter.finish(ctx, at, style, scale, { x: 0, y: 0, w: width, h: height })
  const target = context2d(canvas)
  resetContext(target)
  target.clearRect(0, 0, width, height)
  if (brush === 'eraser') {
    target.fillStyle = color
    target.fillRect(0, 0, width, height)
  }
  target.globalAlpha = style.opacity
  target.globalCompositeOperation = BRUSHES[brush].operation === 'multiply' ? 'source-over' : BRUSHES[brush].operation
  target.drawImage(layer, 0, 0)
  resetContext(target)
  freeCanvas(layer)
}
