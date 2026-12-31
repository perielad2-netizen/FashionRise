import { canvasToPngBlob } from '@/lib/exportCanvas'
import { canvasSrcForModel, type ModelChoice } from '@/assets/modelLibrary'
import { DESIGN_HEIGHT, DESIGN_WIDTH } from '@/lib/strokes'
import { PAPER_HEIGHT, PAPER_ORIGIN_X, PAPER_ORIGIN_Y, PAPER_WIDTH } from '@/lib/paperBounds'
import { artworkCanvas } from './paint'
import type { CanvasSide } from './model'

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The croquis could not be loaded'))
    image.src = src
  })
}

export async function exportCanvasPng(options: {
  side: CanvasSide
  model: string
  activeSide: 'front' | 'back'
  background: string | null
  croquis: boolean
}): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = PAPER_WIDTH
  canvas.height = PAPER_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D unavailable')
  if (options.background) {
    ctx.fillStyle = options.background
    ctx.fillRect(0, 0, PAPER_WIDTH, PAPER_HEIGHT)
  }
  if (options.croquis) {
    const src = canvasSrcForModel(options.model as ModelChoice, options.activeSide)
    if (src) {
      const image = await loadImage(src)
      const scale = Math.min(DESIGN_WIDTH / image.width, DESIGN_HEIGHT / image.height)
      const w = image.width * scale
      const h = image.height * scale
      ctx.drawImage(image, -PAPER_ORIGIN_X + (DESIGN_WIDTH - w) / 2, -PAPER_ORIGIN_Y + (DESIGN_HEIGHT - h) / 2, w, h)
    }
  }
  const art = artworkCanvas(options.side.strokes, options.side.fills)
  ctx.drawImage(art, 0, 0)
  art.width = 0
  art.height = 0
  return canvasToPngBlob(canvas)
}
