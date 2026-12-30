import { makeFabric, makeSwatch } from './fabricMaps'
import { AreaFinder, type AreaRequest, type AreaResult, type FillPicture } from './smartFill'
import type { FabricId } from './types'

export type Task =
  | { kind: 'fabric'; fabric: FabricId }
  | { kind: 'swatch'; fabric: FabricId; width: number; height: number }
  | { kind: 'picture'; picture: FillPicture | null }
  | { kind: 'area'; request: AreaRequest }

export type TaskResult<T extends Task> = T extends { kind: 'fabric' }
  ? ReturnType<typeof makeFabric>
  : T extends { kind: 'swatch' }
    ? Uint8ClampedArray
    : T extends { kind: 'area' }
      ? AreaResult
      : null

const finder = new AreaFinder()

/** Heavy work, the same in the worker and, where that cannot start, on the page. */
export function runTask(task: Task): TaskResult<Task> {
  switch (task.kind) {
    case 'fabric':
      return makeFabric(task.fabric)
    case 'swatch':
      return makeSwatch(task.fabric, task.width, task.height)
    case 'picture':
      finder.setPicture(task.picture)
      return null
    case 'area':
      return finder.find(task.request)
  }
}

export function buffersOf(result: TaskResult<Task>): ArrayBuffer[] {
  if (!result) return []
  if (result instanceof Uint8ClampedArray) return [result.buffer as ArrayBuffer]
  if ('rings' in result) return result.rings.map((r) => r.buffer as ArrayBuffer)
  return [result.map.buffer as ArrayBuffer, result.drape.buffer as ArrayBuffer]
}
