import { createCanvas } from '@napi-rs/canvas'
import type { ArtworkDocument, LabLayer } from './artworkDocument'
import { context2d, type CanvasFactory } from './types'

/** Real rasterizer for tests; jsdom has no canvas implementation. */
export const createTestCanvas: CanvasFactory = (width, height) => {
  const canvas = createCanvas(width, height)
  let below: HTMLCanvasElement | null = null
  return Object.assign(canvas, {
    style: {},
    before: (element: HTMLCanvasElement) => {
      below = element
    },
    below: () => below,
    remove: () => {},
  }) as unknown as HTMLCanvasElement
}

/** What the browser would show: the canvas and the one below it, moved by their CSS transforms. */
export function onScreen(canvas: HTMLCanvasElement, background: string): Uint8ClampedArray {
  const screen = createTestCanvas(canvas.width, canvas.height)
  const ctx = context2d(screen)
  ctx.fillStyle = background
  ctx.fillRect(0, 0, screen.width, screen.height)
  const below = (canvas as unknown as { below: () => HTMLCanvasElement | null }).below()
  for (const element of [below, canvas]) {
    if (!element || element.style.display === 'none') continue
    const matrix = /matrix\((.+)\)/.exec(element.style.transform)?.[1]?.split(',').map(Number)
    const [a, b, c, d, e, f] = matrix ?? [1, 0, 0, 1, 0, 0]
    ctx.setTransform(a!, b!, c!, d!, e!, f!)
    ctx.drawImage(element, 0, 0)
  }
  return pixels(screen)
}

export function pixels(canvas: HTMLCanvasElement): Uint8ClampedArray {
  return context2d(canvas).getImageData(0, 0, canvas.width, canvas.height).data
}

export function layerPixels(doc: ArtworkDocument, layer: LabLayer = doc.activeLayer): Uint8ClampedArray {
  const canvas = createTestCanvas(doc.width, doc.height)
  const ctx = context2d(canvas)
  for (const [key, tile] of layer.tiles) {
    ctx.drawImage(tile, (key % 4096) * doc.tileSize, Math.floor(key / 4096) * doc.tileSize)
  }
  return pixels(canvas)
}

export function rgbaAt(data: Uint8ClampedArray, width: number, x: number, y: number): number[] {
  const i = (y * width + x) * 4
  return [...data.slice(i, i + 4)]
}

export function largestDifference(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  if (a.length !== b.length) return 255
  let worst = 0
  for (let i = 0; i < a.length; i += 1) worst = Math.max(worst, Math.abs(a[i]! - b[i]!))
  return worst
}
