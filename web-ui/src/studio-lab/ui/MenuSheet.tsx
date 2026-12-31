import { Activity, Shapes, SquareDashedMousePointer, ClipboardCopy, FileImage, Gauge, Hand, Image, Maximize } from 'lucide-react'
import { useState } from 'react'
import { Sheet, Switch } from './controls'
import styles from './studio.module.css'

export function MenuSheet(props: {
  hasReference: boolean
  hasReport: boolean
  showPerf: boolean
  onExport: (options: { paper: boolean; reference: boolean }) => void
  onAdvanced: (mode: 'shape' | 'select') => void
  onFit: () => void
  onFingers: () => void
  onDeviceTest: () => void
  onInputTest: () => void
  onReport: () => void
  onTogglePerf: () => void
  onClose: () => void
}) {
  const [withReference, setWithReference] = useState(false)
  const reference = props.hasReference && withReference
  return (
    <Sheet title="Export and tools" onClose={props.onClose}>
      <h3>Export this side</h3>
      <button type="button" className={styles.wide} onClick={() => props.onExport({ paper: true, reference })}>
        <FileImage /> PNG on white paper
      </button>
      <button type="button" className={styles.wide} onClick={() => props.onExport({ paper: false, reference })}>
        <Image /> PNG with transparent background
      </button>
      {props.hasReference ? (
        <Switch label="Include the croquis" on={withReference} onChange={setWithReference} />
      ) : null}
      <h3>View</h3>
      <button type="button" className={styles.wide} onClick={props.onFit}>
        <Maximize /> Fit page and straighten
      </button>
      <button type="button" className={styles.wide} onClick={props.onFingers}>
        <Hand /> Draw with fingers again after using a pen
      </button>
      <h3>Advanced tools</h3>
      <button type="button" className={styles.wide} onClick={() => props.onAdvanced('shape')}>
        <Shapes /> Shapes and details
      </button>
      <button type="button" className={styles.wide} onClick={() => props.onAdvanced('select')}>
        <SquareDashedMousePointer /> Select
      </button>
      <h3>Test this device</h3>
      <button type="button" className={styles.wide} onClick={props.onDeviceTest}>
        <Gauge /> Automatic test (about 3 minutes)
      </button>
      <button type="button" className={styles.wide} onClick={props.onInputTest}>
        <Hand /> Test my finger and pen
      </button>
      {props.hasReport ? (
        <button type="button" className={styles.wide} onClick={props.onReport}>
          <ClipboardCopy /> Show the report
        </button>
      ) : null}
      <button type="button" className={styles.wide} aria-pressed={props.showPerf} onClick={props.onTogglePerf}>
        <Activity /> {props.showPerf ? 'Hide' : 'Show'} live measurements
      </button>
    </Sheet>
  )
}
