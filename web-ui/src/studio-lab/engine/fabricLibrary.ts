import { DRAPE_COVERS, DRAPE_SIZE, MAP_COVERS, MAP_SIZE, MATERIALS, type FabricMap } from './fabricMaps'
import {
  context2d,
  freeCanvas,
  type CanvasFactory,
  type FabricFill,
  type FabricId,
  type LayerFill,
  type Placement,
} from './types'

/** Half, quarter and eighth size, so a fine weave does not flicker when seen from afar. */
const LEVELS = 4
/** Materials no garment uses any more are kept up to this many. */
const SPARE = 4

type Picture = { width: number; height: number; levels: HTMLCanvasElement[] }
type Entry = { picture: Picture; drape: HTMLCanvasElement | null }

const keyOf = ({ source, repeat }: FabricFill) =>
  source.kind === 'builtin' ? source.id : `${source.assetId}/${repeat}`

/** Materials ready to be painted. They are made on demand, away from the drawing thread. */
export class FabricLibrary {
  private readonly createCanvas: CanvasFactory
  private readonly make: (id: FabricId) => Promise<FabricMap>
  private readonly entries = new Map<string, Entry>()
  /** Making a pattern copies its picture, so each is made once. */
  private readonly patterns = new WeakMap<HTMLCanvasElement, CanvasPattern>()
  private readonly loading = new Map<string, Promise<boolean>>()
  /** Uploaded pictures of the open project. */
  private readonly uploads = new Map<string, CanvasImageSource & { width: number; height: number }>()

  constructor(createCanvas: CanvasFactory, make: (id: FabricId) => Promise<FabricMap>) {
    this.createCanvas = createCanvas
    this.make = make
  }

  addUpload(assetId: string, image: CanvasImageSource & { width: number; height: number }): void {
    this.uploads.set(assetId, image)
  }

  /** Whether an uploaded picture can be shown. Materials always can. */
  has({ source }: FabricFill): boolean {
    return source.kind === 'builtin' || this.uploads.has(source.assetId)
  }

  isReady(fabric: FabricFill): boolean {
    return this.entries.has(keyOf(fabric))
  }

  /** Get everything ready that these layers show. Returns whether anything was added. */
  async prepare(fills: readonly (LayerFill | null)[]): Promise<boolean> {
    const fabrics = fills.flatMap((f) => f?.fabric ?? [])
    const added = await Promise.all(fabrics.map((fabric) => this.load(fabric)))
    this.dropUnused(new Set(fabrics.map(keyOf)))
    return added.some(Boolean)
  }

  private load(fabric: FabricFill): Promise<boolean> {
    const key = keyOf(fabric)
    if (this.entries.has(key)) return Promise.resolve(false)
    let work = this.loading.get(key)
    if (!work) {
      work = this.build(fabric)
        .then((entry) => {
          if (entry) this.entries.set(key, entry)
          return entry !== null
        })
        .finally(() => this.loading.delete(key))
      this.loading.set(key, work)
    }
    return work
  }

  private async build({ source, repeat }: FabricFill): Promise<Entry | null> {
    if (source.kind === 'builtin') {
      const { map, drape } = await this.make(source.id)
      return {
        picture: this.withLevels(this.toCanvas(map, MAP_SIZE)),
        drape: this.toCanvas(drape, DRAPE_SIZE),
      }
    }
    const image = this.uploads.get(source.assetId)
    if (!image) return null
    const canvas = this.createCanvas(image.width * (repeat === 'mirror' ? 2 : 1), image.height * (repeat === 'mirror' ? 2 : 1))
    const ctx = context2d(canvas)
    ctx.drawImage(image, 0, 0)
    if (repeat === 'mirror') mirror(ctx, image)
    if (repeat === 'blend') blendEdges(ctx)
    return { picture: this.withLevels(canvas), drape: null }
  }

  private toCanvas(pixels: Uint8ClampedArray, size: number): HTMLCanvasElement {
    const canvas = this.createCanvas(size, size)
    const ctx = context2d(canvas)
    const image = ctx.createImageData(size, size)
    image.data.set(pixels)
    ctx.putImageData(image, 0, 0)
    return canvas
  }

  private withLevels(canvas: HTMLCanvasElement): Picture {
    const levels = [canvas]
    for (let i = 1; i < LEVELS; i += 1) {
      const from = levels[i - 1]!
      const half = this.createCanvas(Math.max(1, Math.round(from.width / 2)), Math.max(1, Math.round(from.height / 2)))
      const ctx = context2d(half)
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(from, 0, 0, half.width, half.height)
      levels.push(half)
    }
    return { width: canvas.width, height: canvas.height, levels }
  }

  /** Whether it can be painted right onto the page. Others have holes to cut out first. */
  isOpaque({ fabric, lining }: LayerFill): boolean {
    if (!fabric || !this.isReady(fabric) || fabric.opacity < 1) return false
    const { source, tint } = fabric
    // Holes in an upload simply stay open. Multiplying would colour the page behind them.
    return source.kind === 'builtin' ? !MATERIALS[source.id].sheer : tint === null && !lining
  }

  /**
   * `trace` outlines what to cover. `unit` is the size of a standard page pixel. Returns
   * false while the material is not ready.
   */
  paint(
    ctx: CanvasRenderingContext2D,
    fabric: FabricFill,
    at: Placement,
    unit: number,
    trace: (ctx: CanvasRenderingContext2D) => void,
  ): boolean {
    const entry = this.entries.get(keyOf(fabric))
    if (!entry) return false
    const { source, tint, opacity } = fabric
    const { picture } = entry
    // An upload covers as much as a map does, by its longer side.
    const mirrored = source.kind === 'import' && fabric.repeat === 'mirror' ? 2 : 1
    const texel = ((MAP_COVERS * mirrored) / Math.max(picture.width, picture.height)) * unit * fabric.scale
    const fill = (style: string | HTMLCanvasElement, operation: GlobalCompositeOperation, size = 1, alpha = 1) => {
      ctx.globalCompositeOperation = operation
      ctx.globalAlpha = alpha
      ctx.beginPath()
      trace(ctx)
      ctx.save()
      if (typeof style === 'string') ctx.fillStyle = style
      else {
        ctx.fillStyle = this.patternOf(ctx, style)
        ctx.imageSmoothingEnabled = true
        // The pattern follows this transform; the outline above no longer does.
        ctx.translate(at.tx + fabric.x * at.scale, at.ty + fabric.y * at.scale)
        ctx.rotate((fabric.angle * Math.PI) / 180)
        ctx.scale(size * at.scale, size * at.scale)
      }
      ctx.fill('evenodd')
      ctx.restore()
    }
    const shrunk = Math.max(0, Math.floor(-Math.log2(Math.max(1e-4, texel * at.scale)) + 0.25))
    const level = Math.min(LEVELS - 1, shrunk)
    const image = picture.levels[level]!
    const size = (texel * picture.width) / image.width
    // Whether something was painted into the holes of the picture, to be taken out again.
    let sheer = tint !== null
    if (source.kind === 'builtin') {
      const material = MATERIALS[source.id]
      sheer = material.sheer
      fill(tint ?? material.natural, 'source-over')
      fill(image, sheer ? 'hard-light' : 'source-atop', size)
      const folds = (DRAPE_COVERS / DRAPE_SIZE) * unit * fabric.scale
      fill(entry.drape!, 'source-atop', folds)
    } else {
      fill(image, 'source-over', size)
      if (tint) fill(tint, 'multiply')
    }
    if (sheer) fill(image, 'destination-in', size, opacity)
    else if (opacity < 1) fill('#000', 'destination-in', 1, opacity)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    return true
  }

  private patternOf(ctx: CanvasRenderingContext2D, picture: HTMLCanvasElement): CanvasPattern {
    let pattern = this.patterns.get(picture)
    if (!pattern) this.patterns.set(picture, (pattern = ctx.createPattern(picture, 'repeat')!))
    return pattern
  }

  private dropUnused(used: ReadonlySet<string>): void {
    const spare = [...this.entries.keys()].filter((k) => !used.has(k))
    for (const key of spare.slice(0, Math.max(0, spare.length - SPARE))) {
      freeEntry(this.entries.get(key)!)
      this.entries.delete(key)
    }
  }

  byteSize(): number {
    let bytes = 0
    for (const { width, height } of this.uploads.values()) bytes += width * height * 4
    for (const { picture, drape } of this.entries.values()) {
      for (const { width, height } of [...picture.levels, ...(drape ? [drape] : [])]) bytes += width * height * 4
    }
    return bytes
  }

  /** Uploads belong to a project and go with it. */
  forgetUploads(): void {
    for (const assetId of this.uploads.keys()) {
      for (const [key, entry] of this.entries) {
        if (!key.startsWith(assetId)) continue
        freeEntry(entry)
        this.entries.delete(key)
      }
    }
    for (const image of this.uploads.values()) if ('close' in image) image.close()
    this.uploads.clear()
  }

  dispose(): void {
    this.forgetUploads()
    for (const entry of this.entries.values()) freeEntry(entry)
    this.entries.clear()
  }
}

function freeEntry({ picture, drape }: Entry): void {
  picture.levels.forEach(freeCanvas)
  if (drape) freeCanvas(drape)
}

function mirror(ctx: CanvasRenderingContext2D, image: CanvasImageSource & { width: number; height: number }): void {
  const { width, height } = image
  for (const [sx, sy] of [[-1, 1], [1, -1], [-1, -1]] as const) {
    ctx.save()
    ctx.translate(sx < 0 ? width * 2 : 0, sy < 0 ? height * 2 : 0)
    ctx.scale(sx, sy)
    ctx.drawImage(image, 0, 0)
    ctx.restore()
  }
}

/** Share of the picture that fades into its opposite edge. */
const FADE = 0.14

/** Near each edge the picture fades into a copy moved by half, whose own edges lie elsewhere. */
function blendEdges(ctx: CanvasRenderingContext2D): void {
  const { width, height } = ctx.canvas
  const image = ctx.getImageData(0, 0, width, height)
  const source = image.data.slice()
  const weight = (at: number, size: number) => Math.min(1, Math.min(at, size - 1 - at) / (size * FADE))
  for (let y = 0; y < height; y += 1) {
    const wy = weight(y, height)
    for (let x = 0; x < width; x += 1) {
      const own = Math.min(weight(x, width), wy)
      if (own >= 1) continue
      const t = own * own * (3 - 2 * own)
      const i = (y * width + x) * 4
      const j = (((y + (height >> 1)) % height) * width + ((x + (width >> 1)) % width)) * 4
      for (let c = 0; c < 4; c += 1) image.data[i + c] = source[i + c]! * t + source[j + c]! * (1 - t)
    }
  }
  ctx.putImageData(image, 0, 0)
}

/** Whether a picture already continues past its own edges. */
export function repeatsCleanly(pixels: Uint8ClampedArray, width: number, height: number): boolean {
  const difference = (i: number, j: number) =>
    (Math.abs(pixels[i]! - pixels[j]!) + Math.abs(pixels[i + 1]! - pixels[j + 1]!) + Math.abs(pixels[i + 2]! - pixels[j + 2]!)) / 3
  let [seam, inside, count] = [0, 0, 0]
  for (let y = 0; y < height; y += 1) {
    const row = y * width * 4
    seam += difference(row, row + (width - 1) * 4)
    inside += difference(row + (width >> 1) * 4, row + ((width >> 1) - 1) * 4)
    count += 1
  }
  for (let x = 0; x < width; x += 1) {
    const last = ((height - 1) * width + x) * 4
    seam += difference(x * 4, last)
    inside += difference(((height >> 1) * width + x) * 4, (((height >> 1) - 1) * width + x) * 4)
    count += 1
  }
  return seam / count < 6 + (inside / count) * 1.6
}
