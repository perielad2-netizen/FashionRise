import { useEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import styles from './RateLookSheet.module.css'

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

type Props = {
  open: boolean
  currentScore?: number | null
  busy?: boolean
  onClose: () => void
  onPick: (score: number) => void
}

export function RateLookSheet({ open, currentScore, busy = false, onClose, onPick }: Props) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, open])

  if (!open) return null

  return createPortal(
    <div
      className={styles.scrim}
      role="presentation"
      data-testid="rate-look-sheet"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className={styles.handle} aria-hidden />
        <h2 id={titleId} className={styles.title}>
          Rate this look ✨
        </h2>
        <div className={styles.grid} role="group" aria-label="Score from 1 to 10">
          {SCORES.map((score) => {
            const selected = currentScore === score
            return (
              <button
                key={score}
                type="button"
                className={selected ? styles.scoreOn : styles.score}
                aria-pressed={selected}
                aria-label={`Rate ${score}`}
                disabled={busy}
                onClick={() => onPick(score)}
              >
                {score}
              </button>
            )
          })}
        </div>
      </div>
    </div>,
    document.body,
  )
}
