import type { ArtworkDocument } from './artworkDocument'
import { defaultStyle } from './brushes'
import { recordActivity } from './interruptions'
import type { BrushId, StrokeRecord } from './types'
import type { Size } from './viewport'

const COLORS = ['#1a1a1f', '#d63384', '#be185d', '#1f4e79', '#7a5c3e', '#2f6f4f', '#c9a27e']

/** Small seeded generator so every run and device draws the same artwork. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A wandering curve that stays on the paper: x, y, pressure, tilt, … */
export function wanderingPath(
  random: () => number,
  doc: Size,
  samples: number,
  step: number,
): number[] {
  let x = doc.width * (0.1 + 0.8 * random())
  let y = doc.height * (0.1 + 0.8 * random())
  let heading = random() * Math.PI * 2
  let turn = 0
  const points: number[] = []
  for (let i = 0; i < samples; i += 1) {
    points.push(x, y, 0.25 + 0.6 * Math.sin((Math.PI * i) / Math.max(1, samples - 1)), 0)
    turn = turn * 0.9 + (random() - 0.5) * 0.12
    heading += turn
    const nx = x + Math.cos(heading) * step
    const ny = y + Math.sin(heading) * step
    if (nx < 0 || ny < 0 || nx > doc.width || ny > doc.height) heading += Math.PI * 0.6
    else {
      x = nx
      y = ny
    }
  }
  return points
}

export function createStressStrokes(
  count: number,
  doc: Size,
  seed = 7,
  brush: BrushId = 'ink',
): StrokeRecord[] {
  const random = seededRandom(seed)
  const unit = doc.width / 2048
  return Array.from({ length: count }, (_, i) => ({
    ...defaultStyle(random() < 0.08 ? 'eraser' : brush, '#000000'),
    kind: 'stroke' as const,
    id: `stress-${seed}-${i}`,
    color: COLORS[Math.floor(random() * COLORS.length)]!,
    size: (3 + random() * random() * 40) * unit,
    opacity: random() < 0.3 ? 0.35 : 1,
    points: Float32Array.from(
      wanderingPath(random, doc, 30 + Math.floor(random() * 90), 9 * unit),
    ),
  }))
}

const BATCH = 40

/**
 * Load artwork in batches so the page stays responsive on slow devices. Disposes
 * the document if it does not fit in memory, since the caller never gets to use it.
 */
export async function fillWithStress(
  doc: ArtworkDocument,
  strokes: number,
  layers: number,
): Promise<void> {
  const startedAt = performance.now()
  const records = createStressStrokes(strokes, doc)
  while (doc.layers.length < layers) doc.loadLayer(`Layer ${doc.layers.length + 1}`)
  try {
    for (let i = 0; i < records.length; i += BATCH) {
      const layer = doc.layers[Math.floor((i / records.length) * layers)]!
      doc.loadStrokes(layer, records.slice(i, i + BATCH))
      doc.finishGraphics()
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    if (strokes > 0) recordActivity('opening artwork', startedAt)
  } catch (error) {
    doc.dispose()
    throw error
  }
}
