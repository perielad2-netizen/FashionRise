import { BRUSHES, type BrushSettings } from '../engine/brushes'
import type { StudioEngine } from '../engine/studioEngine'
import type { BrushId } from '../engine/types'

type Preferences = {
  brush: BrushId
  color: string
  settings: Record<string, Partial<BrushSettings>>
}

const keyFor = (userId: string) => `fr.studio-lab.brushes:${userId}`

/** Restore brushes as they were left, ignoring anything out of range. */
export function loadPreferences(engine: StudioEngine, userId: string): void {
  let saved: Partial<Preferences>
  try {
    saved = JSON.parse(localStorage.getItem(keyFor(userId)) ?? '{}') as Partial<Preferences>
  } catch {
    return
  }
  for (const { id, defaults, sizeRange } of Object.values(BRUSHES)) {
    const patch: Partial<BrushSettings> = {}
    for (const name of Object.keys(defaults) as (keyof BrushSettings)[]) {
      const value = saved.settings?.[id]?.[name]
      const [min, max] = name === 'size' ? sizeRange : [0, 1]
      if (typeof value === 'number' && value >= min && value <= max) patch[name] = value
    }
    engine.setStyle({ brush: id, ...patch })
  }
  const brush = saved.brush && saved.brush in BRUSHES ? saved.brush : 'ink'
  const color = /^#[0-9a-f]{6}$/i.test(saved.color ?? '') ? saved.color! : engine.getState().color
  engine.setStyle({ brush, color })
}

export function savePreferences(engine: StudioEngine, userId: string): void {
  const { brush, color, settings } = engine.getState()
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify({ brush, color, settings } satisfies Preferences))
  } catch {
    // Brushes then start from their defaults next time.
  }
}
