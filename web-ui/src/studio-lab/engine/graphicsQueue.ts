import type { CanvasFactory } from './types'

/**
 * Canvas calls only queue work for the graphics chip. After painting many strokes at
 * once that queue can be hundreds of milliseconds long, and the next frame has to wait
 * for all of it. Reading one pixel back returns only when the queue is empty.
 */
export class GraphicsQueue {
  private readonly createCanvas: CanvasFactory
  private probe: CanvasRenderingContext2D | null = null
  private last: HTMLCanvasElement | null = null

  constructor(createCanvas: CanvasFactory) {
    this.createCanvas = createCanvas
  }

  painted(canvas: HTMLCanvasElement): void {
    this.last = canvas
  }

  /** Blocks until everything painted so far is finished. For loading and idle time only. */
  finish(): void {
    const { last } = this
    this.last = null
    if (!last || last.width === 0) return
    // Kept in main memory, so the reading never slows down a canvas that is drawn on.
    this.probe ??= this.createCanvas(1, 1).getContext('2d', { willReadFrequently: true })
    this.probe?.drawImage(last, 0, 0, 1, 1, 0, 0, 1, 1)
    this.probe?.getImageData(0, 0, 1, 1)
  }
}
