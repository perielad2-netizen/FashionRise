import { context2d, freeCanvas, type CanvasFactory } from './types'

export type GrainKind = 'tooth' | 'coarse' | 'mottle'

const GRAIN_SIZE = 256
const MAX_GRAINS = 12
const STAMP_SIZE = 128
/** Dab strength is rounded to this many steps, so stamps can be reused. */
const STAMP_LEVELS = 40
/** Different noise per stamp, so rounding errors do not line up into rings. */
export const STAMP_VARIANTS = 3
const MAX_STAMPS = 160

/** Fast repeatable noise in 0–1. */
export function hash(n: number): number {
  let t = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d)
  t = Math.imul(t ^ (t >>> 12), 0x297a2d39)
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296
}

function ease(t: number): number {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

/** Tileable smooth noise with `cells` features across the texture. */
function valueNoise(cells: number, seed: number): (x: number, y: number) => number {
  const lattice = (cx: number, cy: number) =>
    hash(seed + (cx % cells) + (cy % cells) * 7919)
  return (x, y) => {
    const fx = (x / GRAIN_SIZE) * cells
    const fy = (y / GRAIN_SIZE) * cells
    const cx = Math.floor(fx)
    const cy = Math.floor(fy)
    const u = ease(fx - cx)
    const v = ease(fy - cy)
    const top = lattice(cx, cy) * (1 - u) + lattice(cx + 1, cy) * u
    const bottom = lattice(cx, cy + 1) * (1 - u) + lattice(cx + 1, cy + 1) * u
    return top * (1 - v) + bottom * v
  }
}

const GRAINS: Record<GrainKind, (() => Float32Array) & { cached?: Float32Array }> = {
  // Paper tooth: fine peaks that catch graphite, over valleys that fill slowly.
  tooth: () => grainField([[128, 0.62], [64, 0.26], [20, 0.12]], (v) => 0.07 + 1.1 * ease((v - 0.27) / 0.5), 11),
  // Softer, larger tooth for charcoal, with patches that stay light.
  coarse: () => grainField([[128, 0.56], [44, 0.32], [11, 0.12]], (v) => 0.05 + 1.05 * ease((v - 0.26) / 0.52), 23),
  // Uneven soak of marker ink; removed from the colour, so it stays subtle.
  mottle: () => grainField([[12, 0.5], [32, 0.25], [128, 0.25]], (v) => (v - 0.32) * 0.3, 37),
}

function grainField(
  octaves: [number, number][],
  shape: (value: number) => number,
  seed: number,
): Float32Array {
  const noises = octaves.map(([cells, weight], i) => ({ at: valueNoise(cells, seed + i * 101), weight }))
  const field = new Float32Array(GRAIN_SIZE * GRAIN_SIZE)
  for (let y = 0; y < GRAIN_SIZE; y += 1) {
    for (let x = 0; x < GRAIN_SIZE; x += 1) {
      const value = noises.reduce((sum, { at, weight }) => sum + at(x, y) * weight, 0)
      field[y * GRAIN_SIZE + x] = Math.min(1, Math.max(0, shape(value)))
    }
  }
  return field
}

/** The grain fields take a while to compute, so idle time prepares them. Returns whether one was missing. */
export function prepareGrain(): boolean {
  const missing = Object.values(GRAINS).find((grain) => !grain.cached)
  if (missing) missing.cached = missing()
  return missing !== undefined
}

export function parseColor(color: string): [number, number, number] {
  const value = Number.parseInt(color.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/** Coloured textures shared by every stroke. Oldest ones are dropped first. */
export class BrushTextures {
  private readonly createCanvas: CanvasFactory
  private readonly grains = new Map<string, { canvas: HTMLCanvasElement; pattern: CanvasPattern }>()
  private readonly stamps = new Map<string, HTMLCanvasElement>()

  constructor(createCanvas: CanvasFactory) {
    this.createCanvas = createCanvas
  }

  /** `level` 1 and 2 are averaged half and quarter sizes, for zoomed-out views. */
  grain(kind: GrainKind, color: string, level: number): CanvasPattern {
    const key = `${kind}${color}${level}`
    const found = this.grains.get(key)
    if (found) {
      this.grains.delete(key)
      this.grains.set(key, found)
      return found.pattern
    }
    const size = GRAIN_SIZE >> level
    const canvas = this.createCanvas(size, size)
    const ctx = context2d(canvas)
    const image = ctx.createImageData(size, size)
    const field = (GRAINS[kind].cached ??= GRAINS[kind]())
    const [r, g, b] = parseColor(color)
    const step = 1 << level
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        let sum = 0
        for (let j = 0; j < step; j += 1) {
          for (let i = 0; i < step; i += 1) sum += field[(y * step + j) * GRAIN_SIZE + x * step + i]!
        }
        const at = (y * size + x) * 4
        image.data[at] = r
        image.data[at + 1] = g
        image.data[at + 2] = b
        image.data[at + 3] = Math.round((255 * sum) / (step * step))
      }
    }
    ctx.putImageData(image, 0, 0)
    const pattern = ctx.createPattern(canvas, 'repeat')
    if (!pattern) throw new Error('Canvas patterns are unavailable')
    this.grains.set(key, { canvas, pattern })
    if (this.grains.size > MAX_GRAINS) {
      const [oldest, entry] = this.grains.entries().next().value!
      freeCanvas(entry.canvas)
      this.grains.delete(oldest)
    }
    return pattern
  }

  /**
   * A round dab with its strength baked in. Weak dabs fall between 8-bit steps,
   * so the rounding is dithered here; otherwise shading shows rings.
   */
  stamp(color: string, hardness: number, strength: number, variant: number): HTMLCanvasElement {
    // Finer steps for weak dabs, where one step is a large share of the strength.
    const level = Math.max(1, Math.round(Math.sqrt(strength) * STAMP_LEVELS))
    const edge = Math.round(hardness * 20)
    const key = `${color}${edge}/${level}/${variant}`
    const found = this.stamps.get(key)
    if (found) return found
    const canvas = this.createCanvas(STAMP_SIZE, STAMP_SIZE)
    const ctx = context2d(canvas)
    const image = ctx.createImageData(STAMP_SIZE, STAMP_SIZE)
    const [r, g, b] = parseColor(color)
    const half = STAMP_SIZE / 2
    const core = Math.min(0.97, edge / 20)
    for (let y = 0; y < STAMP_SIZE; y += 1) {
      for (let x = 0; x < STAMP_SIZE; x += 1) {
        const distance = Math.hypot(x + 0.5 - half, y + 0.5 - half) / half
        const t = Math.min(1, Math.max(0, (distance - core) / (1 - core)))
        const alpha = 255 * (level / STAMP_LEVELS) ** 2 * (1 - t * t) ** 2
        const at = (y * STAMP_SIZE + x) * 4
        image.data[at] = r
        image.data[at + 1] = g
        image.data[at + 2] = b
        image.data[at + 3] = Math.floor(alpha + hash(at + variant * 65537))
      }
    }
    ctx.putImageData(image, 0, 0)
    this.stamps.set(key, canvas)
    if (this.stamps.size > MAX_STAMPS) {
      const [oldest, entry] = this.stamps.entries().next().value!
      freeCanvas(entry)
      this.stamps.delete(oldest)
    }
    return canvas
  }

  byteSize(): number {
    let bytes = this.stamps.size * STAMP_SIZE * STAMP_SIZE * 4
    for (const { canvas } of this.grains.values()) bytes += canvas.width * canvas.height * 4
    return bytes
  }

  dispose(): void {
    for (const canvas of this.stamps.values()) freeCanvas(canvas)
    for (const { canvas } of this.grains.values()) freeCanvas(canvas)
    this.stamps.clear()
    this.grains.clear()
  }
}
