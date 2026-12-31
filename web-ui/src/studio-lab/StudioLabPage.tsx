import { useEffect, useRef, useState } from 'react'
import { InputController } from './engine/inputController'
import { StudioEngine } from './engine/studioEngine'
import { ProjectSession } from './project/session'
import { ProjectStore } from './project/store'
import { DesignTool } from './tools/designTool'
import { GarmentTool } from './tools/garmentTool'
import { loadPreferences, savePreferences } from './ui/preferences'
import styles from './ui/studio.module.css'
import { Workspace } from './ui/Workspace'

export type Studio = {
  engine: StudioEngine
  input: InputController
  garments: GarmentTool
  design: DesignTool
  /** Null when this browser refuses to store anything, for example in private mode. */
  session: ProjectSession | null
  userId: string
}

/** The gate writes the account it verified into the page; development has none. */
function readUserId(): string {
  const value = document.querySelector<HTMLMetaElement>('meta[name="studio-user"]')?.content ?? ''
  return /^[0-9a-f-]{36}$/i.test(value) ? value : 'local'
}

export function StudioLabPage() {
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [studio, setStudio] = useState<Studio | null>(null)

  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas) return
    const userId = readUserId()
    const engine = new StudioEngine(canvas)
    loadPreferences(engine, userId)
    const input = new InputController(stage, engine)
    const garments = new GarmentTool(engine)
    const design = new DesignTool(engine)
    let session: ProjectSession | null = null
    let closed = false

    const measure = () => {
      engine.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1)
      input.updateBounds()
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    const keepPreferences = () => {
      if (!engine.isTesting()) savePreferences(engine, userId)
    }
    window.addEventListener('pagehide', keepPreferences)
    document.addEventListener('visibilitychange', keepPreferences)

    void ProjectStore.open(userId)
      .then((store) => {
        if (closed) store.close()
        else session = new ProjectSession(engine, store, userId)
      })
      .catch(() => undefined)
      .then(() => {
        if (!closed) setStudio({ engine, input, garments, design, session, userId })
      })

    return () => {
      closed = true
      observer.disconnect()
      window.removeEventListener('pagehide', keepPreferences)
      document.removeEventListener('visibilitychange', keepPreferences)
      keepPreferences()
      input.dispose()
      garments.dispose()
      design.close()
      // The last save still reads from the engine.
      if (session) void session.dispose().finally(() => engine.dispose())
      else engine.dispose()
      setStudio(null)
    }
  }, [])

  return (
    <div className={styles.root} data-testid="studio-lab">
      <div ref={stageRef} className={styles.stage}>
        <canvas ref={canvasRef} className={styles.canvas} aria-label="Drawing canvas" />
      </div>
      {studio ? <Workspace {...studio} /> : null}
    </div>
  )
}
