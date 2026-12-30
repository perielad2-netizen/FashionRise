import type { EngineState, StudioEngine } from '../engine/studioEngine'
import { ColorPicker } from './ColorPicker'
import { Sheet } from './controls'

export function ColorSheet(props: { engine: StudioEngine; state: EngineState; onClose: () => void }) {
  return (
    <Sheet title="Color" onClose={props.onClose}>
      <ColorPicker color={props.state.color} onChange={(color) => props.engine.setStyle({ color })} />
    </Sheet>
  )
}
