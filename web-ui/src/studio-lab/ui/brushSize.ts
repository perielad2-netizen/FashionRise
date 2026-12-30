import type { BrushDefinition } from '../engine/brushes'

/** Equal slider steps change the size by an equal share, so thin lines stay easy to set. */
export function sizeAt({ sizeRange: [min, max] }: BrushDefinition, slider: number): number {
  return Math.round(min * (max / min) ** slider)
}

export function sliderAt({ sizeRange: [min, max] }: BrushDefinition, size: number): number {
  return Math.log(size / min) / Math.log(max / min)
}
