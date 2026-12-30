import { buffersOf, runTask, type Task } from './workerTasks'

const scope = self as unknown as {
  onmessage: (event: MessageEvent<{ id: number; task: Task }>) => void
  postMessage: (message: unknown, transfer: Transferable[]) => void
}

scope.onmessage = ({ data: { id, task } }) => {
  try {
    const result = runTask(task)
    scope.postMessage({ id, result }, buffersOf(result))
  } catch (error) {
    scope.postMessage({ id, error: error instanceof Error ? error.message : 'Unknown error' }, [])
  }
}
