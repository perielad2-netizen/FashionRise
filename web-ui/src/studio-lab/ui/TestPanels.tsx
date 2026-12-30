import { useEffect, useRef, useState } from 'react'
import type { PerfSnapshot } from '../engine/perfMonitor'
import type { StudioEngine } from '../engine/studioEngine'
import styles from './studio.module.css'

export function PerfPanel({ engine }: { engine: StudioEngine }) {
  const [perf, setPerf] = useState<PerfSnapshot>(() => engine.perf.snapshot())
  useEffect(() => {
    const timer = window.setInterval(() => setPerf(engine.perf.snapshot()), 500)
    return () => window.clearInterval(timer)
  }, [engine])
  const memory = engine.memoryBytes()
  const mb = (bytes: number) => Math.round(bytes / 1024 / 1024)
  return (
    <dl className={styles.perf} data-testid="studio-lab-perf">
      <dt>Frame rate</dt>
      <dd>{perf.fps.toFixed(0)} fps</dd>
      <dt>Display</dt>
      <dd>{perf.displayRates.map((r) => `${r.hz}`).join(' / ') || '–'}{perf.displayRates.length > 0 && ' Hz'}</dd>
      <dt>Late frames</dt>
      <dd>{perf.lateFramePercent.toFixed(1)}%</dd>
      <dt>Draw time p95</dt>
      <dd>{perf.renderCpu.p95.toFixed(1)} ms</dd>
      <dt>Input to draw p95</dt>
      <dd>{perf.inputToDraw.p95.toFixed(1)} ms</dd>
      <dt>Release delay p95</dt>
      <dd>{perf.strokeRelease.p95.toFixed(1)} ms</dd>
      <dt>Memory</dt>
      <dd>{mb(memory.layers + memory.history + memory.screen)} MB</dd>
    </dl>
  )
}

const INPUT_STEPS = [
  { key: 'touch', goal: 10, text: 'Draw quick strokes with one finger' },
  { key: 'zoom', goal: 5, text: 'Zoom in and out with two fingers' },
  { key: 'pen', goal: 10, text: 'Draw with your pen, if you have one' },
] as const

export function InputTestPanel({ engine, onFinish }: { engine: StudioEngine; onFinish: () => void }) {
  const count = () =>
    INPUT_STEPS.map(({ key }) => {
      const perf = engine.realInput[key].snapshot()
      return key === 'zoom' ? perf.navigationRelease.count : perf.strokeRelease.count
    })
  const [counts, setCounts] = useState(count)
  useEffect(() => {
    const timer = window.setInterval(() => setCounts(count()), 400)
    return () => window.clearInterval(timer)
  })
  return (
    <section className={styles.inputTest} aria-label="Finger and pen test">
      <ol>
        {INPUT_STEPS.map(({ key, goal, text }, i) => (
          <li key={key} data-done={counts[i]! >= goal}>
            <span>{text}</span>
            <output>
              {Math.min(counts[i]!, goal)}/{goal}
            </output>
          </li>
        ))}
      </ol>
      <button type="button" className={styles.primary} onClick={onFinish}>
        Finish and show report
      </button>
    </section>
  )
}

export function ReportDialog(props: {
  report: string
  missing: 'device' | 'input' | null
  onNext: () => void
  onClose: () => void
}) {
  const textRef = useRef<HTMLTextAreaElement>(null)
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(props.report)
      setCopied(true)
    } catch {
      // Blocked or missing on some mobile browsers; the selection route still works there.
      textRef.current?.select()
      setCopied(document.execCommand('copy'))
    }
  }

  return (
    <div className={styles.dialog} role="dialog" aria-label="Device report">
      <h2>Device report</h2>
      <textarea ref={textRef} readOnly value={props.report} aria-label="Report text" />
      <button type="button" className={styles.primary} onClick={() => void copy()}>
        {copied ? 'Copied' : 'Copy report'}
      </button>
      <div className={styles.dialogActions}>
        {props.missing ? (
          <button type="button" className={styles.wide} onClick={props.onNext}>
            {props.missing === 'input' ? 'Next: finger and pen' : 'Next: device test'}
          </button>
        ) : null}
        <button type="button" className={styles.wide} onClick={props.onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
