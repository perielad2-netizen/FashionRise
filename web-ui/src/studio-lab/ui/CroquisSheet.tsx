import { ImagePlus } from 'lucide-react'
import { useRef } from 'react'
import { CROQUIS, croquisCard } from '../project/croquis'
import type { ProjectSession, SessionState } from '../project/session'
import { RangeRow, Sheet, Switch } from './controls'
import styles from './studio.module.css'

export function CroquisSheet(props: {
  session: ProjectSession
  state: SessionState
  /** Runs work that can take a moment, with a message while it does. */
  run: (label: string, task: () => Promise<void>) => void
  onClose: () => void
}) {
  const { session, run } = props
  const { reference, project } = props.state
  const picker = useRef<HTMLInputElement>(null)
  const croquisId = reference?.source.kind === 'croquis' ? reference.source.id : null
  return (
    <Sheet title="Croquis" onClose={props.onClose}>
      {reference ? (
        <div className={styles.settings}>
          {reference.source.kind === 'import' ? <h3>{reference.source.name}</h3> : null}
          <Switch
            label="Show behind the artwork"
            on={reference.visible}
            onChange={(visible) => session.updateReference({ visible })}
          />
          <RangeRow
            label="Opacity"
            min={0.05}
            value={reference.opacity}
            onChange={(opacity) => session.updateReference({ opacity })}
          />
        </div>
      ) : null}
      <div className={styles.croquis}>
        <button type="button" aria-pressed={reference === null} onClick={() => session.clearReference()}>
          <span className={styles.blank} />
          Blank
        </button>
        <button
          type="button"
          aria-pressed={reference?.source.kind === 'import'}
          onClick={() => picker.current?.click()}
        >
          <span className={styles.import}>
            <ImagePlus />
          </span>
          Your picture
        </button>
        {CROQUIS.map((model) => (
          <button
            key={model.id}
            type="button"
            aria-pressed={croquisId === model.id}
            onClick={() => run('Loading croquis', () => session.setCroquis(model.id))}
          >
            <img src={croquisCard(model)} alt="" loading="lazy" draggable={false} />
            {model.label} {model.pose.toLowerCase()}
          </button>
        ))}
      </div>
      <p className={styles.hint}>
        The croquis is locked behind your artwork on front and back. A picture of your own is used
        on the {project?.side ?? 'front'} only and stays on this device.
      </p>
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) run('Opening picture', () => session.importReference(file, file.name))
        }}
      />
    </Sheet>
  )
}
