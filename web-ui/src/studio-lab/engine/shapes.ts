import type { Placement, Rect } from './types'

/**
 * A garment's outline: closed rings of x, y in page pixels, filled by the even-odd rule,
 * so a ring inside another one is an opening. Never changed in place.
 */
export type Rings = readonly Float32Array[]

/** One byte per pixel, 1 where the area is. `scale` is mask pixels per page pixel. */
export type Mask = { width: number; height: number; scale: number; data: Uint8Array }

export function ringsBounds(rings: Rings): Rect | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 2) {
      x0 = Math.min(x0, ring[i]!)
      x1 = Math.max(x1, ring[i]!)
      y0 = Math.min(y0, ring[i + 1]!)
      y1 = Math.max(y1, ring[i + 1]!)
    }
  }
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
}

export function ringArea(ring: ArrayLike<number>): number {
  let twice = 0
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    twice += ring[j]! * ring[i + 1]! - ring[i]! * ring[j + 1]!
  }
  return twice / 2
}

export function insideRings(rings: Rings, x: number, y: number): boolean {
  let inside = false
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const [xi, yi, xj, yj] = [ring[i]!, ring[i + 1]!, ring[j]!, ring[j + 1]!]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

/** Adds the outline to the current path. Fill it with 'evenodd'. */
export function traceRings(ctx: CanvasRenderingContext2D, rings: Rings, { scale, tx, ty }: Placement): void {
  for (const ring of rings) {
    ctx.moveTo(ring[0]! * scale + tx, ring[1]! * scale + ty)
    for (let i = 2; i < ring.length; i += 2) ctx.lineTo(ring[i]! * scale + tx, ring[i + 1]! * scale + ty)
    ctx.closePath()
  }
}

/**
 * Sets every mask pixel whose centre lies in the shape to `value`. With `whole`, a line that
 * crosses itself covers everything it goes around.
 */
export function paintRings(mask: Mask, rings: Rings, value: 0 | 1, whole = false): void {
  const { width, height, scale, data } = mask
  const crossings: { x: number; turn: number }[][] = Array.from({ length: height }, () => [])
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const x0 = ring[j]! * scale - 0.5
      const y0 = ring[j + 1]! * scale - 0.5
      const x1 = ring[i]! * scale - 0.5
      const y1 = ring[i + 1]! * scale - 0.5
      if (y0 === y1) continue
      const from = Math.max(0, Math.ceil(Math.min(y0, y1)))
      const to = Math.min(height, Math.ceil(Math.max(y0, y1)))
      const slope = (x1 - x0) / (y1 - y0)
      for (let y = from; y < to; y += 1) crossings[y]!.push({ x: x0 + (y - y0) * slope, turn: y1 > y0 ? 1 : -1 })
    }
  }
  crossings.forEach((xs, y) => {
    xs.sort((a, b) => a.x - b.x)
    let turns = 0
    for (let i = 0; i + 1 < xs.length; i += 1) {
      turns += whole ? xs[i]!.turn : 1
      if (whole ? turns === 0 : turns % 2 === 0) continue
      const from = Math.max(0, Math.ceil(xs[i]!.x))
      const to = Math.min(width, Math.ceil(xs[i + 1]!.x))
      if (to > from) data.fill(value, y * width + from, y * width + to)
    }
  })
}

type Box = { x0: number; y0: number; x1: number; y1: number }

function boxOf({ width, height, data }: Mask): Box | null {
  const box = { x0: width, y0: height, x1: -1, y1: -1 }
  for (let y = 0; y < height; y += 1) {
    const first = data.indexOf(1, y * width)
    if (first < 0) break
    const row = Math.floor(first / width)
    // Skips the empty rows in one step.
    if (row > y) {
      y = row - 1
      continue
    }
    const last = data.lastIndexOf(1, (y + 1) * width - 1)
    box.x0 = Math.min(box.x0, first - y * width)
    box.x1 = Math.max(box.x1, last - y * width)
    box.y0 = Math.min(box.y0, y)
    box.y1 = y
  }
  return box.y1 < 0 ? null : box
}

/** Squared distance of every pixel to the nearest one where `from` is `value`. */
function squaredDistance(from: Uint8Array, value: number, width: number, height: number): Float32Array {
  const FAR = 1e9
  const field = new Float32Array(from.length)
  for (let i = 0; i < from.length; i += 1) field[i] = from[i] === value ? 0 : FAR
  const n = Math.max(width, height)
  const line = new Float32Array(n)
  const roots = new Int32Array(n)
  const limits = new Float32Array(n + 1)
  // Lower envelope of parabolas, first along columns, then along rows.
  const pass = (start: number, step: number, count: number) => {
    let k = 0
    roots[0] = 0
    limits[0] = -FAR
    limits[1] = FAR
    for (let q = 0; q < count; q += 1) line[q] = field[start + q * step]!
    for (let q = 1; q < count; q += 1) {
      let s: number
      do {
        const r = roots[k]!
        s = (line[q]! + q * q - (line[r]! + r * r)) / (2 * q - 2 * r)
      } while (s <= limits[k]! && (k -= 1) >= 0)
      k += 1
      roots[k] = q
      limits[k] = s
      limits[k + 1] = FAR
    }
    k = 0
    for (let q = 0; q < count; q += 1) {
      while (limits[k + 1]! < q) k += 1
      const r = roots[k]!
      field[start + q * step] = (q - r) ** 2 + line[r]!
    }
  }
  for (let x = 0; x < width; x += 1) pass(x, width, height)
  for (let y = 0; y < height; y += 1) pass(y * width, 1, width)
  return field
}

function blurOnce(field: Float32Array, width: number, height: number, radius: number): Float32Array {
  const across = (source: Float32Array, w: number, h: number) => {
    const out = new Float32Array(source.length)
    const span = 2 * radius + 1
    for (let y = 0; y < h; y += 1) {
      let sum = 0
      for (let x = -radius; x < w; x += 1) {
        if (x + radius < w) sum += source[y * w + x + radius]!
        if (x - radius - 1 >= 0) sum -= source[y * w + x - radius - 1]!
        // Turned over on the way out, so the second call works on columns.
        if (x >= 0) out[x * h + y] = sum / span
      }
    }
    return out
  }
  return across(across(field, width, height), height, width)
}

const EDGE = 0.5
/** How far a simplified outline may lie from the traced one, in mask pixels. */
const SIMPLIFY = 0.3

/**
 * The outline of a mask as smooth rings in page pixels. `grow` moves the edge outwards or
 * inwards by that many mask pixels, and `smooth` rounds it off over that many.
 */
export function outline(mask: Mask, options: { grow?: number; smooth?: number; minArea?: number } = {}): Float32Array[] {
  const { grow = 0, smooth = 0, minArea = 4 } = options
  const box = boxOf(mask)
  if (!box) return []
  const radius = Math.max(1, Math.round(smooth))
  const margin = Math.ceil(Math.max(0, grow)) + radius * 3 + 2
  const width = box.x1 - box.x0 + 1 + margin * 2
  const height = box.y1 - box.y0 + 1 + margin * 2
  const left = box.x0 - margin
  const top = box.y0 - margin
  let cut = new Uint8Array(width * height)
  const pageEdge = (at: number, size: number) => Math.min(size - 1, Math.max(0, at))
  for (let y = 0; y < height; y += 1) {
    const from = pageEdge(top + y, mask.height) * mask.width
    for (let x = 0; x < width; x += 1) {
      // Repeats the outermost pixels, so an area at the edge of the page reaches past it.
      cut[y * width + x] = mask.data[from + pageEdge(left + x, mask.width)]!
    }
  }
  if (grow !== 0) {
    const distance = squaredDistance(cut, grow > 0 ? 1 : 0, width, height)
    const limit = grow * grow
    cut = cut.map((_, i) => (grow > 0 ? Number(distance[i]! <= limit) : Number(distance[i]! > limit)))
  }
  let field = Float32Array.from(cut)
  for (let i = 0; i < (smooth > 0 ? 3 : 1); i += 1) field = blurOnce(field, width, height, radius) as Float32Array<ArrayBuffer>
  // An empty frame closes every ring.
  for (let x = 0; x < width; x += 1) field[x] = field[(height - 1) * width + x] = 0
  for (let y = 0; y < height; y += 1) field[y * width] = field[y * width + width - 1] = 0

  const pageWidth = mask.width / mask.scale
  const pageHeight = mask.height / mask.scale
  const rings: Float32Array[] = []
  for (const ring of traceField(field, width, height)) {
    if (Math.abs(ringArea(ring)) < minArea) continue
    const simple = simplify(ring, SIMPLIFY)
    if (simple.length < 6) continue
    const page = new Float32Array(simple.length)
    for (let i = 0; i < simple.length; i += 2) {
      page[i] = Math.min(pageWidth + 1, Math.max(-1, (simple[i]! + left + 0.5) / mask.scale))
      page[i + 1] = Math.min(pageHeight + 1, Math.max(-1, (simple[i + 1]! + top + 0.5) / mask.scale))
    }
    if (Math.abs(ringArea(page)) > 0) rings.push(page)
  }
  return rings
}

/** Closed lines along the 0.5 level, by marching squares. */
function traceField(field: Float32Array, width: number, height: number): number[][] {
  // Each crossed cell edge leads to the next one. Even numbers are edges to the right of a
  // pixel, odd ones are edges below it.
  const next = new Map<number, number>()
  for (let y = 0; y + 1 < height; y += 1) {
    for (let x = 0; x + 1 < width; x += 1) {
      const i = y * width + x
      const a = field[i]! >= EDGE
      const b = field[i + 1]! >= EDGE
      const c = field[i + width + 1]! >= EDGE
      const d = field[i + width]! >= EDGE
      if (a === b && b === c && c === d) continue
      const north = 2 * i
      const east = 2 * (i + 1) + 1
      const south = 2 * (i + width)
      const west = 2 * i + 1
      // The area stays on the right of the direction of travel.
      if (a && !d) next.set(west, a && !b ? north : b && !c ? east : south)
      if (b && !a) next.set(north, b && !c ? east : c && !d ? south : west)
      if (c && !b) next.set(east, c && !d ? south : d && !a ? west : north)
      if (d && !c) next.set(south, d && !a ? west : a && !b ? north : east)
    }
  }
  const at = (edge: number): [number, number] => {
    const i = edge >> 1
    const x = i % width
    const y = Math.floor(i / width)
    const from = field[i]!
    const to = field[edge & 1 ? i + width : i + 1]!
    const t = (EDGE - from) / (to - from)
    return edge & 1 ? [x, y + t] : [x + t, y]
  }
  const rings: number[][] = []
  while (next.size > 0) {
    const start = next.keys().next().value!
    const ring: number[] = []
    let edge: number | undefined = start
    while (edge !== undefined && next.has(edge)) {
      ring.push(...at(edge))
      const following: number = next.get(edge)!
      next.delete(edge)
      edge = following
    }
    if (ring.length >= 6) rings.push(ring)
  }
  return rings
}

/** Drops points that lie within `tolerance` of the line between their neighbours (Douglas-Peucker). */
export function simplify(ring: number[], tolerance: number): number[] {
  const count = ring.length / 2
  if (count < 4) return ring
  const keep = new Uint8Array(count)
  let far = 0
  let distance = -1
  for (let i = 1; i < count; i += 1) {
    const d = (ring[i * 2]! - ring[0]!) ** 2 + (ring[i * 2 + 1]! - ring[1]!) ** 2
    if (d > distance) [far, distance] = [i, d]
  }
  keep[0] = keep[far] = 1
  const open: [number, number][] = [[0, far], [far, count]]
  const limit = tolerance * tolerance
  for (let span = open.pop(); span; span = open.pop()) {
    const [from, to] = span
    const ax = ring[from * 2]!
    const ay = ring[from * 2 + 1]!
    const bx = ring[(to % count) * 2]! - ax
    const by = ring[(to % count) * 2 + 1]! - ay
    const length = bx * bx + by * by || 1
    let worst = limit
    let split = -1
    for (let i = from + 1; i < to; i += 1) {
      const px = ring[i * 2]! - ax
      const py = ring[i * 2 + 1]! - ay
      const t = Math.min(1, Math.max(0, (px * bx + py * by) / length))
      const d = (px - bx * t) ** 2 + (py - by * t) ** 2
      if (d > worst) [split, worst] = [i, d]
    }
    if (split < 0) continue
    keep[split] = 1
    open.push([from, split], [split, to])
  }
  return ring.filter((_, i) => keep[i >> 1] === 1)
}
