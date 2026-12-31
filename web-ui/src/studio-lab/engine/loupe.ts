import type { StudioEngine } from './studioEngine'
import type { Point } from './viewport'

const SIZE = 116

/** Screen-only overlay. Copy the small patch after the engine paints, at most once a frame. */
export class Loupe {
  private readonly lens = document.createElement('canvas')
  private frame: number | null = null
  private tip: Point = { x: 0, y: 0 }
  private readonly engine: StudioEngine

  constructor(stage: HTMLElement, engine: StudioEngine) {
    this.engine = engine
    const lens = this.lens
    lens.width = lens.height = SIZE * 2
    lens.hidden = true
    lens.setAttribute('aria-hidden', 'true')
    lens.dataset.testid = 'precision-lens'
    Object.assign(lens.style, {
      position: 'absolute', left: '0', top: '0', pointerEvents: 'none',
      width: SIZE + 'px', height: SIZE + 'px', borderRadius: '50%',
      border: '2px solid white', boxShadow: '0 2px 14px #0007',
    })
    stage.append(lens)
  }

  show(finger: Point, tip: Point, rect: DOMRect): void {
    this.tip = tip
    const x = Math.max(4, Math.min(rect.width - SIZE - 4, finger.x - SIZE / 2))
    const y = finger.y > SIZE + 80 ? finger.y - SIZE - 32 : finger.y + 36
    this.lens.style.transform = `translate(${x}px,${y}px)`
    if (this.frame === null) this.frame = requestAnimationFrame(() => {
      this.frame = null
      const ctx = this.lens.getContext('2d')
      if (!ctx) return
      this.lens.hidden = false
      this.engine.drawLoupe(ctx, this.tip)
      const c = this.lens.width / 2
      ctx.beginPath()
      for (const sign of [-1, 1]) {
        ctx.moveTo(c + sign * 6, c)
        ctx.lineTo(c + sign * 28, c)
        ctx.moveTo(c, c + sign * 6)
        ctx.lineTo(c, c + sign * 28)
      }
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 5
      ctx.stroke()
      ctx.strokeStyle = '#b81361'
      ctx.lineWidth = 2
      ctx.stroke()
    })
  }

  hide(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame)
    this.frame = null
    this.lens.hidden = true
  }

  dispose(): void {
    this.hide()
    this.lens.remove()
  }
}
