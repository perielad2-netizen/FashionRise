import { Copy, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { Size } from '../engine/viewport'
import type { ProjectSession, SessionState } from '../project/session'
import type { ProjectSummary } from '../project/store'
import { IconButton } from './controls'
import styles from './studio.module.css'

const PAGE_SIZES: { name: string; size: Size }[] = [
  { name: 'Standard', size: { width: 2048, height: 2732 } },
  { name: 'Large', size: { width: 3072, height: 4096 } },
  { name: 'Print', size: { width: 4096, height: 5461 } },
]

export function ProjectsScreen(props: {
  session: ProjectSession
  state: SessionState
  run: (label: string, task: () => Promise<void>) => void
  onOpened: (isNew: boolean) => void
  onClose: () => void
}) {
  const { session, state, run } = props
  const [choosing, setChoosing] = useState(false)
  const current = state.project?.id
  return (
    <section className={styles.projects} role="dialog" aria-label="Designs">
      <header>
        <h2>Designs</h2>
        <button type="button" className={styles.primary} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
          <Plus /> New design
        </button>
        {current ? (
          <IconButton label="Close" onClick={props.onClose}>
            <X />
          </IconButton>
        ) : null}
      </header>
      {choosing ? (
        <div className={styles.sizes} role="group" aria-label="Page size">
          {PAGE_SIZES.map(({ name, size }) => (
            <button
              key={name}
              type="button"
              onClick={() =>
                run('Creating design', async () => {
                  await session.create(size)
                  props.onOpened(true)
                })
              }
            >
              <strong>{name}</strong>
              <small>
                {size.width} × {size.height}
              </small>
            </button>
          ))}
        </div>
      ) : null}
      <ul>
        {state.projects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            open={project.id === current}
            onOpen={() =>
              project.id === current
                ? props.onClose()
                : run('Opening design', async () => {
                    await session.open(project.id)
                    props.onOpened(false)
                  })
            }
            onRename={(name) => run('Renaming', () => session.rename(project.id, name))}
            onDuplicate={() => run('Duplicating', () => session.duplicate(project.id))}
            onRemove={() => run('Deleting', () => session.remove(project.id))}
          />
        ))}
      </ul>
      <p className={styles.hint}>
        Designs are saved in this browser on this device only. Clearing browser data deletes them, so
        export the ones you want to keep.
      </p>
    </section>
  )
}

function ProjectCard(props: {
  project: ProjectSummary
  open: boolean
  onOpen: () => void
  onRename: (name: string) => void
  onDuplicate: () => void
  onRemove: () => void
}) {
  const { project } = props
  const [mode, setMode] = useState<'view' | 'rename' | 'remove'>('view')
  const rename = (name: string) => {
    setMode('view')
    if (name.trim() && name.trim() !== project.name) props.onRename(name)
  }
  return (
    <li data-active={props.open}>
      <button type="button" className={styles.projectOpen} onClick={props.onOpen} aria-label={`Open ${project.name}`}>
        {project.preview ? <img src={project.preview} alt="" draggable={false} /> : <span />}
      </button>
      {mode === 'rename' ? (
        <input
          className={styles.rename}
          aria-label="Design name"
          defaultValue={project.name}
          maxLength={80}
          autoFocus
          onFocus={(e) => e.target.select()}
          onBlur={(e) => rename(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && rename(e.currentTarget.value)}
        />
      ) : (
        <div className={styles.projectName}>
          <strong>{project.name}</strong>
          <small>{props.open ? 'Open now' : when(project.updatedAt)}</small>
        </div>
      )}
      {mode === 'remove' ? (
        <div className={styles.confirm}>
          <button type="button" onClick={() => setMode('view')}>
            Keep
          </button>
          <button type="button" className={styles.danger} onClick={props.onRemove}>
            Delete
          </button>
        </div>
      ) : (
        <div className={styles.actions}>
          <IconButton label={`Rename ${project.name}`} onClick={() => setMode('rename')}>
            <Pencil />
          </IconButton>
          <IconButton label={`Duplicate ${project.name}`} onClick={props.onDuplicate}>
            <Copy />
          </IconButton>
          <IconButton label={`Delete ${project.name}`} onClick={() => setMode('remove')}>
            <Trash2 />
          </IconButton>
        </div>
      )}
    </li>
  )
}

function when(time: number): string {
  return new Date(time).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}
