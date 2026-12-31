import { BUILTIN_MODELS, modelHasRearAsset, type BuiltinModelDef } from '@/assets/modelLibrary'
import type { Reference } from '../engine/artworkDocument'
import type { Rect } from '../engine/types'
import type { SideId } from './format'

export const CROQUIS = BUILTIN_MODELS
/** Share of the page height the figure stands on. */
const FIGURE_HEIGHT = 0.94
export const DEFAULT_CROQUIS_OPACITY = 0.55
/** Large enough for tracing, small enough for a phone. */
const MAX_IMPORT_EDGE = 2048

type Size = { width: number; height: number }

const url = (path: string) => import.meta.env.BASE_URL.replace(/\/$/, '') + path

export const croquisCard = (model: BuiltinModelDef) => url(model.cardSrc)

/** The figure drawn for this side, or null if the pose has none. */
function croquisSource(id: string, side: SideId): string | null {
  const model = CROQUIS.find((m) => m.id === id)
  if (!model) return null
  if (side === 'front') return url(model.canvasSrc)
  return modelHasRearAsset(model.id) ? url(model.backCanvasSrc!) : null
}

export const hasBackView = (id: string) => croquisSource(id, 'back') !== null

export async function loadCroquis(
  id: string,
  side: SideId,
  page: Size,
): Promise<Pick<Reference, 'source' | 'image' | 'rect'> | null> {
  const source = croquisSource(id, side)
  if (!source) return null
  const image = new Image()
  image.src = source
  try {
    await image.decode()
  } catch {
    throw new Error('The croquis could not be loaded. Check your connection and try again.')
  }
  const height = page.height * FIGURE_HEIGHT
  const size = { width: (height * image.naturalWidth) / image.naturalHeight, height }
  const rect = centered(size, page)
  rect.x += (0.5 - figureCentre(image)) * rect.w
  return { source: { kind: 'croquis', id }, image, rect }
}

/** Some figures stand off-centre in their picture. Returns 0 to 1 across its width. */
function figureCentre(image: HTMLImageElement): number {
  const canvas = document.createElement('canvas')
  const width = (canvas.width = 150)
  const height = (canvas.height = 200)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0, width, height)
  const { data } = ctx.getImageData(0, 0, width, height)
  let left = width
  let right = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128 || data[i] > 235) continue
    const x = (i / 4) % width
    left = Math.min(left, x)
    right = Math.max(right, x)
  }
  return left > right ? 0.5 : (left + right + 1) / 2 / width
}

/** Decode a picked picture, upright and no larger than needed. */
export async function readPicture(file: Blob, longest = MAX_IMPORT_EDGE): Promise<{ image: ImageBitmap; blob: Blob }> {
  let full: ImageBitmap
  try {
    full = await createImageBitmap(file)
  } catch {
    throw new Error('This picture could not be opened. Try a JPG or PNG.')
  }
  const scale = Math.min(1, longest / Math.max(full.width, full.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(full.width * scale))
  canvas.height = Math.max(1, Math.round(full.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(full, 0, 0, canvas.width, canvas.height)
  full.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9))
  if (!blob) throw new Error('This picture is too large for this device.')
  canvas.width = 0
  canvas.height = 0
  // Read back, so it looks the same now as when the design is opened again.
  return { image: await createImageBitmap(blob), blob }
}

/** As large as fits on the page. */
export function pictureRect(image: Size, page: Size): Rect {
  const scale = Math.min(page.width / image.width, page.height / image.height)
  return centered({ width: image.width * scale, height: image.height * scale }, page)
}

function centered({ width, height }: Size, page: Size): Rect {
  return { x: (page.width - width) / 2, y: (page.height - height) / 2, w: width, h: height }
}
