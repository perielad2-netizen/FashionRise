import type { BrushDefinition } from '../engine/brushes'

/** Equal slider steps change the size by an equal share, so thin lines stay easy to set. */
export function sizeAt({ sizeRange: [min, max] }: BrushDefinition, slider: number): number {
  return Math.round(min * (max / min) ** slider)
}

/** For keys: always moves by at least one pixel, which rounding would otherwise swallow. */
export function nudgeSize(brush: BrushDefinition, size: number, by: number): number {
  const [min, max] = brush.sizeRange
  const next = sizeAt(brush, sliderAt(brush, size) + by)
  return Math.min(max, Math.max(min, next === size ? size + Math.sign(by) : next))
}

export function sliderAt({ sizeRange: [min, max] }: BrushDefinition, size: number): number {
  return Math.log(size / min) / Math.log(max / min)
}
