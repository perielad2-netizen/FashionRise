import { outline, paintRings, type Mask, type Rings } from './shapes'

/** The drawing as the fill sees it: colours without paper, croquis or other fills. */
export type FillPicture = {
  width: number
  height: number
  /** Picture pixels per page pixel. */
  scale: number
  /** RGBA, one after the other. */
  pixels: Uint8ClampedArray
}

/** Lengths are in pixels of a standard page, which is 2048 wide. */
export type AreaSettings = {
  /** 0–1. How different a colour may be and still belong to the tapped one. */
  tolerance: number
  /** Openings up to this wide are treated as closed. */
  gap: number
  /** Moves the edge outwards or inwards. */
  grow: number
  /** Rounds off the edge. */
  smooth: number
}

export type AreaStep = { mode: 'add' | 'remove' } & (
  | { kind: 'tap'; x: number; y: number }
  | { kind: 'lasso'; ring: Float32Array }
)

/** Why a tap gave no area: it runs out over the page, or a line was tapped. */
export type AreaProblem = 'open' | 'line'

export type AreaRequest = {
  page: { width: number; height: number }
  /** The area to start from. */
  base: Rings | null
  steps: AreaStep[]
  settings: AreaSettings
  /** Accept an area that runs out over the page. */
  allowOpen: boolean
}

export type AreaResult = {
  rings: Float32Array[]
  problem: AreaProblem | null
  /** The first step that gave no area. */
  failed: number | null
  /** The last tap was on paint and not on an empty space between lines. */
  onPaint: boolean
}

export const STANDARD_WIDTH = 2048
/** Enough for sharp edges, small enough to answer quickly on a phone. */
const MAX_PIXELS = 3_000_000
/** Larger than this share of the page is taken for a leak. */
const MAX_SHARE = 0.5
/** Anything thinner is a line and not an area. */
const LINE_WIDTH = 30
/** A tap this close to an empty spot means that spot. */
const TAP_REACH = 12
/** Smaller specks belong to whatever surrounds them. */
const SPECK_AREA = 60
/** Colours that differ by more than this are solid paint, which a fill does not cross. */
const SOLID = 200
/** How far a fill goes under solid paint. Hides the edge below thick outlines. */
const UNDER_PAINT = 40
/** On a painted area, lines up to twice this wide belong to it. Anything wider is outside. */
const LINE_ON_PAINT = 8
const CACHED_AREAS = 4

type Area = { labels: Uint8Array; onPaint: boolean }

const NONE = 0
const INSIDE = 1
const OUTSIDE = 2

export function fillScale(page: { width: number; height: number }): number {
  return Math.min(1, Math.sqrt(MAX_PIXELS / (page.width * page.height)))
}

/** Works out areas. Taps are remembered, so refining an edge does not search again. */
export class AreaFinder {
  private picture: FillPicture | null = null
  private readonly areas = new Map<string, Area | AreaProblem>()

  setPicture(picture: FillPicture | null): void {
    this.picture = picture
    this.areas.clear()
  }

  find({ page, base, steps, settings, allowOpen }: AreaRequest): AreaResult {
    // Without a tap the picture may still be that of another page.
    const picture = steps.some((s) => s.kind === 'tap') ? this.picture : null
    const scale = picture?.scale ?? fillScale(page)
    const width = picture?.width ?? Math.round(page.width * scale)
    const height = picture?.height ?? Math.round(page.height * scale)
    const mask: Mask = { width, height, scale, data: new Uint8Array(width * height) }
    const unit = (page.width / STANDARD_WIDTH) * scale
    if (base) paintRings(mask, base, 1)
    let problem: AreaProblem | null = null
    let failed: number | null = null
    let onPaint = false
    for (const [index, step] of steps.entries()) {
      const value = step.mode === 'add' ? 1 : 0
      if (step.kind === 'lasso') {
        paintRings(mask, [step.ring], value, true)
        continue
      }
      const x = Math.floor(step.x * scale)
      const y = Math.floor(step.y * scale)
      if (x < 0 || y < 0 || x >= width || y >= height) continue
      const area = this.area(y * width + x, settings, unit, allowOpen)
      if (typeof area === 'string') {
        if (failed === null) [problem, failed] = [area, index]
        continue
      }
      onPaint = area.onPaint
      const { labels } = area
      for (let i = 0; i < labels.length; i += 1) if (labels[i] === INSIDE) mask.data[i] = value
    }
    const rings = outline(mask, {
      grow: settings.grow * unit,
      smooth: settings.smooth * unit,
      minArea: SPECK_AREA * unit * unit,
    })
    return { rings, problem, failed, onPaint }
  }

  private area(seed: number, settings: AreaSettings, unit: number, allowOpen: boolean): Area | AreaProblem {
    if (!this.picture) throw new Error('A tap needs the drawing.')
    const key = [seed, settings.tolerance, settings.gap, allowOpen].join()
    const known = this.areas.get(key)
    if (known) return known
    const area = flood(this.picture, seed, settings, unit, allowOpen)
    if (this.areas.size >= CACHED_AREAS) this.areas.delete(this.areas.keys().next().value!)
    this.areas.set(key, area)
    return area
  }
}

/**
 * Finds the space around a pixel in three stages:
 * 1. Every pixel far enough from any line is a core. The tapped core is inside, the others
 *    are outside. An opening in a line is too narrow to contain a core, so cores on both
 *    sides of it stay apart.
 * 2. All cores grow at the same speed until they meet, which closes openings in their middle
 *    and fills the corners again.
 * 3. They go on growing under the lines, faintest pixels first, and so meet on the darkest
 *    part of each line. The edge of the fill is then hidden under the drawing.
 */
function flood(
  picture: FillPicture,
  tapped: number,
  { tolerance, gap }: AreaSettings,
  unit: number,
  allowOpen: boolean,
): Area | AreaProblem {
  const { width, height, pixels } = picture
  const limit = Math.round(tolerance * 255)
  let seed = tapped
  let strength = differences(pixels, seed)
  let grid = new Grid(strength, limit, width, height)
  if (grid.isLine(seed, LINE_WIDTH * unit)) {
    // Close to a line, or on grainy shading. The emptiest spot nearby is what was meant.
    const emptiest = emptiestNear(pixels, seed, TAP_REACH * unit, width, height)
    if (pixels[emptiest * 4 + 3]! < pixels[seed * 4 + 3]!) {
      seed = emptiest
      strength = differences(pixels, seed)
      grid = new Grid(strength, limit, width, height)
    }
    if (pixels[seed * 4 + 3]! > limit && grid.isLine(seed, LINE_WIDTH * unit)) return 'line'
  }

  const onPaint = pixels[seed * 4 + 3]! > limit
  const reach = (gap / 2) * unit
  // Before giving up, larger openings are closed too: it is hard to see where a line is open.
  const reaches = allowOpen ? [reach] : [reach, reach * 2 + 4 * unit, reach * 4 + 10 * unit]
  for (const [attempt, wanted] of reaches.entries()) {
    const start = grid.climb(seed, wanted * STEP)
    const core = Math.min(wanted * STEP, grid.free[start]! - 1)
    if (attempt > 0 && core < wanted * STEP) break
    grid.labels.fill(NONE)
    const count = grid.spread(start, core, INSIDE)
    if (!allowOpen && grid.leaks(count)) continue
    grid.labelOutside(core, SPECK_AREA * unit * unit)
    grid.growOpen()
    if (onPaint) grid.labelOtherPaint(LINE_ON_PAINT * unit * STEP)
    grid.growUnderLines(Math.ceil(UNDER_PAINT * unit))
    return { labels: grid.labels, onPaint }
  }
  return 'open'
}

function emptiestNear(pixels: Uint8ClampedArray, seed: number, reach: number, width: number, height: number): number {
  const x0 = seed % width
  const y0 = Math.floor(seed / width)
  const r = Math.ceil(reach)
  let best = seed
  let bestScore = Infinity
  for (let y = Math.max(0, y0 - r); y <= Math.min(height - 1, y0 + r); y += 1) {
    for (let x = Math.max(0, x0 - r); x <= Math.min(width - 1, x0 + r); x += 1) {
      const away = Math.hypot(x - x0, y - y0)
      if (away > r) continue
      const score = pixels[(y * width + x) * 4 + 3]! + away
      if (score < bestScore) [best, bestScore] = [y * width + x, score]
    }
  }
  return best
}

/** How much each pixel differs from the tapped one, 0–255. Transparent is a colour of its own. */
function differences(pixels: Uint8ClampedArray, seed: number): Uint8Array {
  const at = seed * 4
  const alpha = pixels[at + 3]!
  const r = pixels[at]! * alpha
  const g = pixels[at + 1]! * alpha
  const b = pixels[at + 2]! * alpha
  const out = new Uint8Array(pixels.length / 4)
  for (let i = 0, p = 0; i < out.length; i += 1, p += 4) {
    const a = pixels[p + 3]!
    if (a === 0) {
      out[i] = alpha
      continue
    }
    const color = Math.max(
      Math.abs(pixels[p]! * a - r),
      Math.abs(pixels[p + 1]! * a - g),
      Math.abs(pixels[p + 2]! * a - b),
    )
    out[i] = Math.max(Math.abs(a - alpha), color / 255)
  }
  return out
}

/** Distances are counted in thirds of a pixel: 3 sideways, 4 diagonally. */
const STEP = 3
const FAR = 60_000

class Grid {
  readonly labels: Uint8Array
  /** Distance to the nearest pixel past the tolerance. 0 is on a line. */
  readonly free: Uint16Array
  private readonly queue: Int32Array

  private readonly strength: Uint8Array
  private readonly limit: number
  private readonly width: number
  private readonly height: number

  constructor(strength: Uint8Array, limit: number, width: number, height: number) {
    this.strength = strength
    this.limit = limit
    this.width = width
    this.height = height
    this.labels = new Uint8Array(strength.length)
    this.queue = new Int32Array(strength.length)
    this.free = this.distances(false)
  }

  /** From every pixel within the tolerance to the nearest one past it, or the other way round. */
  private distances(reversed: boolean): Uint16Array {
    const { strength, limit, width, height } = this
    const out = new Uint16Array(strength.length)
    for (let y = 0, i = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1, i += 1) {
        if (strength[i]! > limit !== reversed) continue
        let d = FAR
        if (x > 0) d = Math.min(d, out[i - 1]! + 3)
        if (y > 0) {
          d = Math.min(d, out[i - width]! + 3)
          if (x > 0) d = Math.min(d, out[i - width - 1]! + 4)
          if (x + 1 < width) d = Math.min(d, out[i - width + 1]! + 4)
        }
        out[i] = d
      }
    }
    for (let y = height - 1, i = out.length - 1; y >= 0; y -= 1) {
      for (let x = width - 1; x >= 0; x -= 1, i -= 1) {
        let d = out[i]!
        if (d === 0) continue
        if (x + 1 < width) d = Math.min(d, out[i + 1]! + 3)
        if (y + 1 < height) {
          d = Math.min(d, out[i + width]! + 3)
          if (x + 1 < width) d = Math.min(d, out[i + width + 1]! + 4)
          if (x > 0) d = Math.min(d, out[i + width - 1]! + 4)
        }
        out[i] = d
      }
    }
    return out
  }

  /** From a tap near a line, walks away from it until there is room for a core. */
  climb(seed: number, enough: number): number {
    const { free, width } = this
    let at = seed
    while (free[at]! <= enough) {
      const x = at % width
      let best = at
      if (x > 0 && free[at - 1]! > free[best]!) best = at - 1
      if (x + 1 < width && free[at + 1]! > free[best]!) best = at + 1
      if (at >= width && free[at - width]! > free[best]!) best = at - width
      if (at + width < free.length && free[at + width]! > free[best]!) best = at + width
      if (best === at) break
      at = best
    }
    return at
  }

  /** Is this pixel part of something thinner than `lineWidth`? */
  isLine(i: number, lineWidth: number): boolean {
    const enough = (lineWidth / 2) * STEP
    return this.free[this.climb(i, enough)]! < enough
  }

  /** Marks everything connected to `start` that is further than `core` from a line. */
  spread(start: number, core: number, label: number): number {
    const { labels, free, queue, width } = this
    const last = labels.length - width
    let count = 1
    labels[start] = label
    queue[0] = start
    for (let head = 0; head < count; head += 1) {
      const i = queue[head]!
      const x = i % width
      for (let side = 0; side < 4; side += 1) {
        let n: number
        if (side === 0) n = x > 0 ? i - 1 : i
        else if (side === 1) n = x + 1 < width ? i + 1 : i
        else if (side === 2) n = i >= width ? i - width : i
        else n = i < last ? i + width : i
        if (labels[n] !== NONE || free[n]! <= core) continue
        labels[n] = label
        queue[count] = n
        count += 1
      }
    }
    return count
  }

  leaks(count: number): boolean {
    const { labels, width, height } = this
    if (count > labels.length * MAX_SHARE) return true
    const touches = [false, false, false, false]
    for (let x = 0; x < width; x += 1) {
      if (labels[x] === INSIDE) touches[0] = true
      if (labels[labels.length - 1 - x] === INSIDE) touches[1] = true
    }
    for (let y = 0; y < height; y += 1) {
      if (labels[y * width] === INSIDE) touches[2] = true
      if (labels[y * width + width - 1] === INSIDE) touches[3] = true
    }
    return touches.filter(Boolean).length >= 3
  }

  /** Every other core is outside, except specks between strokes of shading. */
  labelOutside(core: number, speck: number): void {
    const { labels, free, queue } = this
    const specks: number[] = []
    for (let i = 0; i < labels.length; i += 1) {
      if (labels[i] !== NONE || free[i]! <= core) continue
      const count = this.spread(i, core, OUTSIDE)
      if (count < speck) for (let n = 0; n < count; n += 1) specks.push(queue[n]!)
    }
    for (const i of specks) labels[i] = NONE
  }

  /** Wide areas of another colour, or of none, are outside. */
  labelOtherPaint(width: number): void {
    const { labels } = this
    const depth = this.distances(true)
    for (let i = 0; i < labels.length; i += 1) if (depth[i]! > width) labels[i] = OUTSIDE
  }

  /** Labelled pixels that touch one without a label. */
  private edges(): number {
    const { labels, queue, width } = this
    const last = labels.length - width
    let count = 0
    for (let i = 0; i < labels.length; i += 1) {
      if (labels[i] === NONE) continue
      const x = i % width
      const edge =
        (x > 0 && labels[i - 1] === NONE) ||
        (x + 1 < width && labels[i + 1] === NONE) ||
        (i >= width && labels[i - width] === NONE) ||
        (i < last && labels[i + width] === NONE)
      if (edge) queue[count++] = i
    }
    return count
  }

  growOpen(): void {
    const { labels, strength, limit, queue, width } = this
    const size = labels.length
    const last = size - width
    let count = this.edges()
    // The list goes round: with the starting edge it can become longer than the page.
    for (let head = 0; head < count; head += 1) {
      const i = queue[head % size]!
      const x = i % width
      for (let side = 0; side < 4; side += 1) {
        let n: number
        if (side === 0) n = x > 0 ? i - 1 : i
        else if (side === 1) n = x + 1 < width ? i + 1 : i
        else if (side === 2) n = i >= width ? i - width : i
        else n = i < last ? i + width : i
        if (labels[n] !== NONE || strength[n]! > limit) continue
        labels[n] = labels[i]!
        queue[count % size] = n
        count += 1
      }
    }
  }

  /**
   * Watershed over the strength of the lines. Pixels of equal strength are taken in rings.
   * Through solid paint it goes no further than `deepest` pixels.
   */
  growUnderLines(deepest: number): void {
    const { labels, strength, queue, width } = this
    const last = labels.length - width
    const levels: number[][] = Array.from({ length: 256 }, () => [])
    levels[0] = Array.from(queue.subarray(0, this.edges()))
    const depth = new Uint8Array(labels.length)
    for (let level = 0; level < 256; level += 1) {
      const list = levels[level]!
      for (let head = 0; head < list.length; head += 1) {
        const i = list[head]!
        const x = i % width
        for (let side = 0; side < 4; side += 1) {
          let n: number
          if (side === 0) n = x > 0 ? i - 1 : i
          else if (side === 1) n = x + 1 < width ? i + 1 : i
          else if (side === 2) n = i >= width ? i - width : i
          else n = i < last ? i + width : i
          if (labels[n] !== NONE) continue
          const s = strength[n]!
          const deep = s > SOLID ? depth[i]! + 1 : 0
          if (deep > deepest) continue
          depth[n] = deep
          labels[n] = labels[i]!
          levels[Math.max(level, s)]!.push(n)
        }
      }
      levels[level] = []
    }
    this.closeIslands()
  }

  /** What is left is solid paint. It belongs to the area only when it lies in the middle of it. */
  private closeIslands(): void {
    const { labels, queue, width } = this
    const last = labels.length - width
    const PENDING = 3
    for (let start = 0; start < labels.length; start += 1) {
      if (labels[start] !== NONE) continue
      let count = 1
      let enclosed = true
      queue[0] = start
      labels[start] = PENDING
      for (let head = 0; head < count; head += 1) {
        const i = queue[head]!
        const x = i % width
        for (let side = 0; side < 4; side += 1) {
          let n: number
          if (side === 0) n = x > 0 ? i - 1 : i
          else if (side === 1) n = x + 1 < width ? i + 1 : i
          else if (side === 2) n = i >= width ? i - width : i
          else n = i < last ? i + width : i
          if (labels[n] === OUTSIDE) enclosed = false
          if (labels[n] !== NONE) continue
          labels[n] = PENDING
          queue[count] = n
          count += 1
        }
      }
      for (let n = 0; n < count; n += 1) labels[queue[n]!] = enclosed ? INSIDE : OUTSIDE
    }
  }
}
