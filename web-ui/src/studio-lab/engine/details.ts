import type { Marks } from './strokeRaster'

// Radius, spacing and line weights are relative to the brush diameter, in page space.
export const DETAILS = {
  rings: ['Small circles', 24, 1.55],
  running: ['Single stitch', 30, 0.88],
  twin: ['Double stitch', 32, 0.82],
  zigzag: ['Zigzag', 30, 1],
  dots: ['Dotted seam', 9, 1.95],
  lace: ['Flower lace', 56, 1.04],
  crystal: ['Rhinestones', 36, 1.22],
  pearl: ['Pearls', 34, 1.14],
  thread: ['Embroidery', 36, 0.27],
} as const

export type Detail = keyof typeof DETAILS
export const isDetail = (name: string): name is Detail => Object.hasOwn(DETAILS, name)

/** A stitch spans consecutive evenly spaced marks. The provisional tail may start
 * in a separate buffer, so use the last settled mark there, too. */
export function paintDetails(
  ctx: CanvasRenderingContext2D, kind: Detail, color: string, marks: Marks,
  count: number, indexAt: (n: number) => number, previous?: Marks,
): void {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = color
  ctx.fillStyle = color
  for (let n = 0; n < count; n++) {
    const i = indexAt(n) * 4
    const x = marks[i], y = marks[i + 1], r = marks[i + 2]
    const before = i ? marks : previous
    const j = (i || before?.length || 0) - 4
    const dx = before && j >= 0 ? x - before[j] : 0
    const dy = before && j >= 0 ? y - before[j + 1] : 0
    const d = Math.hypot(dx, dy) / r
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(r, r)
    ctx.beginPath()
    if (kind === 'rings') {
      // Outer diameter follows the size slider. Leave the middle transparent.
      ctx.lineWidth = 0.24
      ctx.arc(0, 0, 0.88, 0, Math.PI * 2)
      ctx.stroke()
    } else if (kind === 'dots' || kind === 'pearl') {
      ctx.arc(0, 0, 1, 0, Math.PI * 2)
      ctx.fill()
      if (kind === 'pearl') {
        const shine = ctx.createRadialGradient(-0.36, -0.4, 0.04, -0.2, -0.22, 1.25)
        shine.addColorStop(0, '#ffffff')
        shine.addColorStop(0.24, '#ffffff99')
        shine.addColorStop(0.6, '#ffffff15')
        shine.addColorStop(0.84, '#00000055')
        shine.addColorStop(1, '#ffffff77')
        ctx.fillStyle = shine
        ctx.fill()
      }
    } else if (kind === 'crystal') {
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4
        ctx.lineTo(Math.cos(a), Math.sin(a))
      }
      ctx.closePath()
      ctx.fill()
      ctx.lineWidth = 0.08
      ctx.stroke()
      for (let k = 0; k < 8; k++) {
        ctx.rotate(Math.PI / 4)
        ctx.beginPath()
        ctx.moveTo(1, 0)
        ctx.lineTo(0.71, 0.71)
        ctx.lineTo(0.2, 0.45)
        ctx.lineTo(0.48, 0.14)
        ctx.closePath()
        ctx.fillStyle = ['#ffffffdc','#00000040','#ffffff70','#ffffff20'][k % 4]
        ctx.fill()
      }
    } else if (kind === 'lace') {
      ctx.lineWidth = 0.11
      ctx.arc(0, 0, 0.18, 0, Math.PI * 2)
      for (let k = 0; k < 6; k++) {
        ctx.moveTo(0.18, 0)
        ctx.bezierCurveTo(1.19, -0.63, 1.19, 0.63, 0.18, 0)
        ctx.rotate(Math.PI / 3)
      }
      ctx.stroke()
    } else if (d > 0) {
      ctx.rotate(Math.atan2(dy, dx))
      ctx.lineWidth = 0.29
      if (kind === 'zigzag') {
        ctx.moveTo(-d, 0)
        ctx.lineTo(-0.75 * d, -0.78)
        ctx.lineTo(-0.25 * d, 0.78)
        ctx.lineTo(0, 0)
      } else if (kind === 'thread') {
        ctx.moveTo(-d, -0.68)
        ctx.lineTo(0, 0.68)
      } else {
        for (const y of kind === 'twin' ? [-0.48, 0.48] : [0]) {
          ctx.moveTo(-d * 0.87, y)
          ctx.lineTo(-d * 0.23, y)
        }
      }
      ctx.stroke()
    } else {
      ctx.arc(0, 0, 0.12, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
  ctx.restore()
}
