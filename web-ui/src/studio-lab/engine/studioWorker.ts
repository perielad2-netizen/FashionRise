import type { FabricMap } from './fabricMaps'
import type { AreaRequest, AreaResult, FillPicture } from './smartFill'
import type { FabricId } from './types'
import { runTask, type Task, type TaskResult } from './workerTasks'

type Pending = { task: Task; resolve: (result: never) => void; reject: (error: Error) => void }

/** Runs heavy work away from drawing. Where workers are not available it runs on the page. */
export class StudioWorker {
  private worker: Worker | null | undefined
  private nextId = 0
  private disposed = false
  private readonly pending = new Map<number, Pending>()
  /** Kept only for the page's own thread, should the worker fail later. */
  private picture: FillPicture | null = null
  private lastSwatch: Promise<unknown> = Promise.resolve()

  private start(): Worker | null {
    if (this.worker !== undefined) return this.worker
    try {
      const worker = new Worker(new URL('./background.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<{ id: number; result?: never; error?: string }>) => {
        const job = this.pending.get(data.id)
        this.pending.delete(data.id)
        if (data.error) job?.reject(new Error(data.error))
        else job?.resolve(data.result as never)
      }
      worker.onerror = (event) => {
        event.preventDefault()
        this.fallBack()
      }
      this.worker = worker
    } catch {
      this.worker = null
    }
    return this.worker
  }

  /** The worker could not start or broke down, so everything asked of it is done here. */
  private fallBack(): void {
    this.worker?.terminate()
    this.worker = null
    const jobs = [...this.pending.values()]
    this.pending.clear()
    if (this.picture) runTask({ kind: 'picture', picture: this.picture })
    for (const job of jobs) this.runHere(job)
  }

  private runHere({ task, resolve, reject }: Pending): void {
    setTimeout(() => {
      try {
        resolve(runTask(task) as never)
      } catch (error) {
        reject(error as Error)
      }
    }, 0)
  }

  private run<T extends Task>(task: T): Promise<TaskResult<T>> {
    if (this.disposed) return Promise.reject(new Error('The studio was closed.'))
    const worker = this.start()
    return new Promise((resolve, reject) => {
      const job = { task, resolve, reject }
      if (!worker) return this.runHere(job)
      this.nextId += 1
      this.pending.set(this.nextId, job)
      worker.postMessage({ id: this.nextId, task })
    })
  }

  readonly makeFabric = (fabric: FabricId): Promise<FabricMap> => this.run({ kind: 'fabric', fabric })

  /** One after the other, so that a fabric chosen meanwhile waits for one of them at most. */
  makeSwatch(fabric: FabricId, width: number, height: number): Promise<Uint8ClampedArray> {
    const swatch = this.lastSwatch.then(() => this.run({ kind: 'swatch', fabric, width, height }))
    this.lastSwatch = swatch.catch(() => undefined)
    return swatch
  }

  /** The drawing that taps are answered from. Null frees it. */
  async setPicture(picture: FillPicture | null): Promise<void> {
    if (!picture && !this.picture) return
    this.picture = picture
    await this.run({ kind: 'picture', picture })
  }

  findArea(request: AreaRequest): Promise<AreaResult> {
    return this.run({ kind: 'area', request })
  }

  /** The drawing is held here and in the worker. */
  byteSize(): number {
    return (this.picture?.pixels.length ?? 0) * 2
  }

  /** Nothing may wait for an answer that will not come. */
  dispose(): void {
    this.disposed = true
    this.worker?.terminate()
    this.worker = null
    this.picture = null
    const jobs = [...this.pending.values()]
    this.pending.clear()
    for (const job of jobs) job.reject(new Error('The studio was closed.'))
  }
}
