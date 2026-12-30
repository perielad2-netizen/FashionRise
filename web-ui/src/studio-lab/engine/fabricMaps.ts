import { hash, parseColor } from './brushTextures'
import type { FabricId } from './types'

/**
 * The materials, computed instead of photographed, so they are free of rights, repeat
 * without a seam and stay sharp. A map holds only light, shadow and transparency.
 */
export const MAP_SIZE = 1024
/** Pixels of a standard page that one map covers. */
export const MAP_COVERS = 512
export const DRAPE_SIZE = 256
/** Much larger than a map and not a multiple of it, so repeats do not line up. */
export const DRAPE_COVERS = 1730

/** Light from 0 to 1 with 0.5 as neutral, and coverage from 0 to 1. */
type Texel = (x: number, y: number) => readonly [light: number, cover: number]
type Drape = { kind: 'cloud' | 'folds'; amount: number }

type Material = {
  /** Colour when the user has not chosen one. */
  natural: string
  sheer: boolean
  drape: Drape
  make: () => Texel
}

const TAU = Math.PI * 2
const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v))
const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}
const wrap = (n: number, size: number) => ((n % size) + size) % size

/** Smooth noise from 0 to 1 that repeats after one map, with cells of any proportion. */
function noise(across: number, down: number, seed: number): (u: number, v: number) => number {
  const values = new Float32Array(across * down)
  for (let i = 0; i < values.length; i += 1) values[i] = hash(seed * 7919 + i)
  return (u, v) => {
    const fx = wrap(u, 1) * across
    const fy = wrap(v, 1) * down
    const x = Math.floor(fx)
    const y = Math.floor(fy)
    const a = smooth(0, 1, fx - x)
    const b = smooth(0, 1, fy - y)
    const x0 = x % across
    const x1 = (x + 1) % across
    const y0 = (y % down) * across
    const y1 = ((y + 1) % down) * across
    const top = values[y0 + x0]! * (1 - a) + values[y0 + x1]! * a
    const bottom = values[y1 + x0]! * (1 - a) + values[y1 + x1]! * a
    return top * (1 - b) + bottom * b
  }
}

/** Threads crossing over and under each other. `over` says which one is on top. */
function weave(options: {
  threads: number
  seed: number
  over: (warp: number, weft: number) => boolean
  /** How far the light varies across one thread. */
  round: number
  /** How different the threads are from one another. */
  uneven: number
  /** Thick and thin places along a thread. */
  slub: number
  warp?: number
  weft?: number
}): Texel {
  const { threads, seed, over, round, uneven, slub, warp = 0.5, weft = 0.5 } = options
  const step = MAP_SIZE / threads
  const alongWarp = noise(threads, 14, seed)
  const alongWeft = noise(14, threads, seed + 1)
  const drift = noise(9, 9, seed + 2)
  return (x, y) => {
    const u = x / MAP_SIZE
    const v = y / MAP_SIZE
    // Threads never run quite straight.
    const bend = (drift(u, v) - 0.5) * step * 0.7
    const px = wrap(x + bend, MAP_SIZE)
    const py = wrap(y + bend, MAP_SIZE)
    const i = Math.floor(px / step)
    const j = Math.floor(py / step)
    const onTop = over(i, j)
    const across = onTop ? px / step - i : py / step - j
    const along = onTop ? py / step - j : px / step - i
    const body = Math.sin(across * Math.PI) - 0.64 + (Math.sin(along * Math.PI) - 0.64) * 0.5
    const own = hash(seed * 31 + (onTop ? i : j + threads)) - 0.5
    const thick = (onTop ? alongWarp((i + 0.5) / threads, v) : alongWeft(u, (j + 0.5) / threads)) - 0.5
    return [(onTop ? warp : weft) + body * round + own * uneven + thick * slub, 1]
  }
}

const plain = (i: number, j: number) => (i + j) % 2 === 0

function cotton(): Texel {
  return weave({ threads: 160, seed: 3, over: plain, round: 0.07, uneven: 0.035, slub: 0.05 })
}

function linen(): Texel {
  return weave({ threads: 104, seed: 11, over: plain, round: 0.1, uneven: 0.09, slub: 0.17 })
}

function denim(): Texel {
  // Three over, one under: the white weft shows as the diagonal line of denim.
  const twill = weave({
    ...{ threads: 128, seed: 23, round: 0.09, uneven: 0.07, slub: 0.12 },
    over: (i, j) => (i + j) % 4 !== 0,
    warp: 0.47,
    weft: 0.67,
  })
  const wash = noise(26, 7, 29)
  const fine = noise(256, 256, 31)
  return (x, y) => {
    const [u, v] = [x / MAP_SIZE, y / MAP_SIZE]
    return [twill(x, y)[0] + (wash(u, v) - 0.5) * 0.09 + (fine(u, v) - 0.5) * 0.06, 1]
  }
}

function knit(): Texel {
  const columns = 24
  const rows = 32
  const fuzz = noise(300, 300, 41)
  const strands = noise(170, 60, 43)
  const tension = noise(columns, rows, 47)
  return (x, y) => {
    const u = x / MAP_SIZE
    const v = y / MAP_SIZE
    const column = u * columns
    // From the middle of a stitch to its edge. The two legs of a stitch form a V.
    const side = Math.abs(column - Math.floor(column) - 0.5) * 2
    const at = v * rows + side * 0.85 + (strands(u, v) - 0.5) * 0.12
    const p = at - Math.floor(at)
    // Each leg is a round strand that is thinner where it goes under its neighbours.
    const body = Math.sin(Math.PI * p) ** 0.62
    const ends = smooth(0, 0.3, side) * smooth(1.04, 0.72, side)
    const twist = Math.sin((p * 1.4 - side * 1.7) * TAU) * 0.03
    const uneven = (tension(Math.floor(column) / columns, v) - 0.5) * 0.05
    const light = 0.25 + 0.31 * body * (0.45 + 0.55 * ends) + twist * body
    return [light + uneven + (fuzz(u, v) - 0.5) * 0.09, 1]
  }
}

function silk(): Texel {
  const threads = noise(10, 512, 53)
  const slubs = noise(7, 170, 59)
  const fine = noise(512, 40, 61)
  return (x, y) => {
    const [u, v] = [x / MAP_SIZE, y / MAP_SIZE]
    const slub = smooth(0.74, 0.96, slubs(u, v)) * 0.07
    return [0.5 + (threads(u, v) - 0.5) * 0.05 + (fine(u, v) - 0.5) * 0.02 + slub, 1]
  }
}

function satin(): Texel {
  const floats = noise(420, 24, 67)
  return (x, y) => [0.52 + (floats(x / MAP_SIZE, y / MAP_SIZE) - 0.5) * 0.035, 1]
}

function velvet(): Texel {
  const pile = noise(480, 480, 71)
  const tufts = noise(170, 210, 73)
  const brushed = noise(12, 9, 79)
  return (x, y) => {
    const [u, v] = [x / MAP_SIZE, y / MAP_SIZE]
    return [0.43 + (pile(u, v) - 0.5) * 0.12 + (tufts(u, v) - 0.5) * 0.09 + (brushed(u, v) - 0.5) * 0.1, 1]
  }
}

/** Distance to the nearest of many scattered points, how much further the next is, and a value of its own. */
function cells(count: number, seed: number): (u: number, v: number) => readonly [number, number, number] {
  const points = new Float32Array(count * count * 2)
  for (let i = 0; i < points.length; i += 1) points[i] = 0.1 + 0.8 * hash(seed * 7919 + i)
  return (u, v) => {
    const fx = wrap(u, 1) * count
    const fy = wrap(v, 1) * count
    const cx = Math.floor(fx)
    const cy = Math.floor(fy)
    let first = 9
    let second = 9
    let owner = 0
    for (let y = cy - 1; y <= cy + 1; y += 1) {
      const row = (y < 0 ? y + count : y >= count ? y - count : y) * count
      for (let x = cx - 1; x <= cx + 1; x += 1) {
        const i = (row + (x < 0 ? x + count : x >= count ? x - count : x)) * 2
        const dx = x + points[i]! - fx
        const dy = y + points[i + 1]! - fy
        const d = dx * dx + dy * dy
        if (d < first) {
          second = first
          first = d
          owner = i
        } else if (d < second) second = d
      }
    }
    const near = Math.sqrt(first)
    return [near, Math.sqrt(second) - near, points[owner]!]
  }
}

function leather(): Texel {
  const grain = cells(74, 83)
  const small = cells(190, 89)
  const bend = noise(24, 24, 97)
  const patches = noise(6, 6, 101)
  const pores = noise(330, 330, 103)
  return (x, y) => {
    const u = x / MAP_SIZE
    const v = y / MAP_SIZE
    const w = (bend(u, v) - 0.5) * 0.02
    const [near, gap, own] = grain(u + w, v - w)
    const crease = 1 - smooth(0.02, 0.24, gap)
    const wrinkle = 1 - smooth(0.02, 0.3, small(u - w, v + w)[1])
    const dome = 0.075 * (1 - near) + (own - 0.5) * 0.04
    const light = 0.485 + dome - crease * 0.17 - wrinkle * 0.045
    return [light + (pores(u, v) - 0.5) * 0.04 + (patches(u, v) - 0.5) * 0.06, 1]
  }
}

function chiffon(): Texel {
  const threads = weave({ threads: 200, seed: 107, over: plain, round: 0.05, uneven: 0.05, slub: 0.05 })
  const crinkle = noise(60, 34, 109)
  return (x, y) => {
    const folds = crinkle(x / MAP_SIZE, y / MAP_SIZE) - 0.5
    const [light] = threads(x, y)
    return [light + 0.03 + folds * 0.08, 0.44 + (light - 0.5) * 0.7 + folds * 0.12]
  }
}

type Flower = { x: number; y: number; size: number; petals: number; turn: number }
type Stem = { x: number; y: number; angle: number; bend: number; length: number }

/** Flowers and leaves on a net. Everything is placed across the seam, so it repeats invisibly. */
function lace(): Texel {
  const size = MAP_SIZE
  const flowers: Flower[] = [
    { x: 250, y: 236, size: 158, petals: 6, turn: 0.2 },
    { x: 756, y: 490, size: 172, petals: 7, turn: 0.7 },
    { x: 268, y: 762, size: 142, petals: 5, turn: 1.1 },
    { x: 764, y: 962, size: 116, petals: 6, turn: 0.4 },
    { x: 604, y: 150, size: 84, petals: 5, turn: 0.1 },
    { x: 506, y: 676, size: 70, petals: 5, turn: 0.9 },
    { x: 16, y: 500, size: 80, petals: 5, turn: 0.5 },
    { x: 966, y: 208, size: 74, petals: 6, turn: 1.4 },
  ]
  const stems: Stem[] = [
    { x: 380, y: 330, angle: 0.55, bend: 0.0024, length: 270 },
    { x: 640, y: 640, angle: 2.5, bend: -0.003, length: 260 },
    { x: 330, y: 900, angle: 0.5, bend: -0.0024, length: 330 },
    { x: 890, y: 610, angle: 1.3, bend: 0.003, length: 260 },
    { x: 690, y: 330, angle: -1.9, bend: 0.004, length: 130 },
    { x: 110, y: 330, angle: 1.9, bend: 0.002, length: 330 },
    { x: 860, y: 380, angle: -0.9, bend: 0.004, length: 150 },
    { x: 150, y: 120, angle: -2.2, bend: -0.002, length: 170 },
  ]
  const cover = new Float32Array(size * size)
  const light = new Float32Array(size * size).fill(0.5)
  const put = (x: number, y: number, amount: number, tone: number) => {
    const i = wrap(y, size) * size + wrap(x, size)
    if (amount <= cover[i]!) return
    cover[i] = amount
    light[i] = tone
  }
  const paint = (cx: number, cy: number, reach: number, at: (dx: number, dy: number) => [number, number]) => {
    for (let y = Math.floor(cy - reach); y <= cy + reach; y += 1) {
      for (let x = Math.floor(cx - reach); x <= cx + reach; x += 1) {
        const [amount, tone] = at(x - cx, y - cy)
        if (amount > 0) put(x, y, amount, tone)
      }
    }
  }
  const line = (distance: number, width: number) => 1 - smooth(width - 1.2, width + 1.2, Math.abs(distance))
  const mesh = (dx: number, dy: number, step: number) => {
    const a = Math.abs(wrap(dx + dy, step) - step / 2)
    const b = Math.abs(wrap(dx - dy, step) - step / 2)
    return 1 - smooth(1.1, 3, Math.min(a, b))
  }
  for (const { x, y, size: r, petals, turn } of flowers) {
    paint(x, y, r + 8, (dx, dy) => {
      const distance = Math.hypot(dx, dy)
      const angle = Math.atan2(dy, dx) + turn
      const petal = Math.abs(Math.cos((angle * petals) / 2))
      const edge = r * (0.52 + 0.48 * petal ** 0.62)
      const inside = 1 - smooth(edge - 2, edge + 1, distance)
      if (inside <= 0) return [0, 0]
      const outline = line(distance - edge + 7, 7)
      const inner = line(distance - edge * 0.68, 2.6)
      const vein = distance > r * 0.24 ? 1 - smooth(1.6, 4, (1 - petal) * distance * 0.7) : 0
      const rib = distance > r * 0.3 && distance < edge ? 1 - smooth(1, 3, Math.abs(Math.sin((angle * petals) / 2)) * distance) : 0
      const heart = 1 - smooth(r * 0.2, r * 0.2 + 3, distance)
      const net = mesh(dx, dy, 11) * 0.62
      const solid = Math.max(outline, inner * 0.92, vein * 0.8, rib * 0.85, heart)
      const thread = Math.sin((angle * 40 + distance * 0.35)) * 0.035
      return [Math.max(solid, net, 0.2) * inside, 0.5 + 0.08 * outline + 0.05 * heart + thread]
    })
    for (let dot = 0; dot < petals; dot += 1) {
      const a = (dot / petals) * TAU - turn + TAU / petals / 2
      const [px, py] = [x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8]
      const d = r * 0.07
      paint(px, py, d + 3, (dx, dy) => [1 - smooth(d - 1.5, d + 1, Math.hypot(dx, dy)), 0.56])
    }
  }
  for (const stem of stems) {
    let { x, y, angle } = stem
    for (let along = 0; along < stem.length; along += 1) {
      x += Math.cos(angle)
      y += Math.sin(angle)
      angle += stem.bend * 2
      paint(x, y, 4, (dx, dy) => [1 - smooth(2.2, 4, Math.hypot(dx, dy)), 0.55])
      if (along % 44 !== 24) continue
      for (const side of [-1, 1]) {
        const turn = angle + side * 0.95
        const length = 21 * (1 - (along / stem.length) * 0.35)
        const [lx, ly] = [x + Math.cos(turn) * length * 1.2, y + Math.sin(turn) * length * 1.2]
        paint(lx, ly, length + 4, (dx, dy) => {
          const forward = (dx * Math.cos(turn) + dy * Math.sin(turn)) / length
          const across = (-dx * Math.sin(turn) + dy * Math.cos(turn)) / (length * 0.42)
          const shape = Math.abs(across) - (1 - forward * forward)
          const leaf = 1 - smooth(-0.1, 0.12, shape)
          return [leaf * (Math.abs(across) < 0.14 ? 0.45 : 0.94), 0.53 + across * 0.04]
        })
      }
    }
  }
  // A net of six-sided holes between them. 60 by 70 holes fit the map exactly.
  const [holesAcross, holesDown] = [60, 70]
  return (x, y) => {
    const i = wrap(Math.floor(y), size) * size + wrap(Math.floor(x), size)
    const fx = (x / size) * holesAcross
    const fy = (y / size) * holesDown
    let [near, next] = [9, 9]
    for (let row = Math.floor(fy) - 1; row <= Math.floor(fy) + 2; row += 1) {
      const shift = row & 1 ? 0.5 : 0
      const px = Math.round(fx - shift) + shift
      for (const cx of [px - 1, px, px + 1]) {
        const d = Math.hypot(cx - fx, (row - fy) * 0.866)
        if (d < near) [near, next] = [d, near]
        else if (d < next) next = d
      }
    }
    const net = (1 - smooth(0.1, 0.26, next - near)) * 0.6
    const motif = cover[i]!
    return motif > net ? [light[i]!, motif] : [0.5, net]
  }
}

export const MATERIALS: Record<FabricId, Material> = {
  cotton: { natural: '#ece6da', sheer: false, drape: { kind: 'cloud', amount: 0.05 }, make: cotton },
  linen: { natural: '#d3c3a3', sheer: false, drape: { kind: 'cloud', amount: 0.07 }, make: linen },
  denim: { natural: '#3d5b86', sheer: false, drape: { kind: 'cloud', amount: 0.13 }, make: denim },
  knit: { natural: '#d9cbb8', sheer: false, drape: { kind: 'cloud', amount: 0.05 }, make: knit },
  silk: { natural: '#d9b7a8', sheer: false, drape: { kind: 'folds', amount: 0.2 }, make: silk },
  satin: { natural: '#b9566f', sheer: false, drape: { kind: 'folds', amount: 0.32 }, make: satin },
  velvet: { natural: '#5b1f3d', sheer: false, drape: { kind: 'folds', amount: 0.15 }, make: velvet },
  leather: { natural: '#3a2a25', sheer: false, drape: { kind: 'cloud', amount: 0.09 }, make: leather },
  lace: { natural: '#f4ede2', sheer: true, drape: { kind: 'cloud', amount: 0.03 }, make: lace },
  chiffon: { natural: '#e6c3cf', sheer: true, drape: { kind: 'folds', amount: 0.14 }, make: chiffon },
}

/** Light and shadow across a whole garment, which also hides that the map repeats. */
function drape({ kind, amount }: Drape): (u: number, v: number) => number {
  const wide = noise(3, 2, 211)
  const middle = noise(5, 6, 223)
  const small = noise(13, 11, 227)
  if (kind === 'cloud') {
    return (u, v) => (wide(u, v) * 0.4 + middle(u, v) * 0.4 + small(u, v) * 0.2 - 0.5) * amount * 1.6
  }
  return (u, v) => {
    // Soft folds that lean, swell and fade. Two sets cross, so no stripe runs through.
    const first = Math.sin((u * 4 + v + (wide(u, v) - 0.5) * 2.4 + (middle(u, v) - 0.5) * 0.9) * TAU)
    const second = Math.sin((u * 7 - v * 2 + (middle(u, v) - 0.5) * 2.2) * TAU)
    const ridge = (value: number) => (value > 0 ? value ** 2.2 : -((-value) ** 1.4) * 0.75)
    return (ridge(first) * (0.35 + 0.65 * wide(v, u)) + ridge(second) * 0.35 * middle(v, u)) * amount
  }
}

/** As see-through black or white, which shades a colour like `hardLight` with a plain blend. */
function writeShade(out: Uint8ClampedArray, i: number, light: number): void {
  // A little noise keeps soft shading free of bands.
  const strength = (light - 0.5) * 510 + hash(i) - 0.5
  out.fill(strength > 0 ? 255 : 0, i * 4, i * 4 + 3)
  out[i * 4 + 3] = Math.abs(strength)
}

/** Grey leaves the colour of the garment as it is, darker shades it and lighter adds shine. */
function writeLight(out: Uint8ClampedArray, i: number, light: number, cover: number): void {
  const value = light * 255 + hash(i) - 0.5
  out[i * 4] = value
  out[i * 4 + 1] = value
  out[i * 4 + 2] = value
  out[i * 4 + 3] = cover * 255
}

/** `map` holds `writeLight` for sheer materials, whose holes it has to carry, and `writeShade` for others. */
export type FabricMap = { map: Uint8ClampedArray; drape: Uint8ClampedArray }

export function makeFabric(id: FabricId): FabricMap {
  const material = MATERIALS[id]
  const texel = material.make()
  const map = new Uint8ClampedArray(MAP_SIZE * MAP_SIZE * 4)
  for (let y = 0; y < MAP_SIZE; y += 1) {
    for (let x = 0; x < MAP_SIZE; x += 1) {
      const [light, cover] = texel(x, y)
      if (material.sheer) writeLight(map, y * MAP_SIZE + x, light, cover)
      else writeShade(map, y * MAP_SIZE + x, light)
    }
  }
  const fold = drape(material.drape)
  const folds = new Uint8ClampedArray(DRAPE_SIZE * DRAPE_SIZE * 4)
  for (let y = 0; y < DRAPE_SIZE; y += 1) {
    for (let x = 0; x < DRAPE_SIZE; x += 1) {
      writeShade(folds, y * DRAPE_SIZE + x, 0.5 + fold(x / DRAPE_SIZE, y / DRAPE_SIZE))
    }
  }
  return { map, drape: folds }
}

/** Behind see-through materials, so that their holes show. */
const CARD_COLOR = [92, 100, 132] as const

/** A small finished picture of a material for its button. */
export function makeSwatch(id: FabricId, width: number, height: number): Uint8ClampedArray {
  const material = MATERIALS[id]
  const texel = material.make()
  const fold = drape(material.drape)
  const natural = parseColor(material.natural)
  const step = id === 'lace' ? 3 : 1.6
  const out = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4
      const folds = 0.5 + fold((x / width) * 0.45 + 0.1, (y / height) * 0.3)
      let covered = 0
      const sum = [0, 0, 0]
      // Four samples per pixel keep fine weaves calm.
      for (const [i, j] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]] as const) {
        const [light, cover] = texel((x + i) * step + 60, (y + j) * step + 60)
        covered += cover / 4
        natural.forEach((c, n) => (sum[n]! += (hardLight(hardLight(c / 255, light), folds) * cover) / 4))
      }
      for (let n = 0; n < 3; n += 1) out[at + n] = sum[n]! * 255 + CARD_COLOR[n]! * (1 - covered)
      out[at + 3] = 255
    }
  }
  return out
}

const hardLight = (base: number, light: number) =>
  light < 0.5 ? 2 * base * light : 1 - 2 * (1 - base) * (1 - light)
