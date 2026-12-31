import type { FillOp } from '@/lib/fills'
import type { Stroke } from '@/lib/strokes'

/** Copied fixture only. It is not a production design and is never uploaded. */
export const LEGACY_FIXTURE: {
  model: string
  strokes: Stroke[]
  fills: FillOp[]
  back: { strokes: Stroke[]; fills: FillOp[] }
} = {
  model: 'female-straight',
  strokes: [
    {
      id: 'fixture-ink',
      tool: 'draw',
      points: [220, 280, 0.5, 280, 420, 0.7, 340, 560, 0.55],
      color: '#1C1C1E',
      size: 1.75,
      opacity: 1,
    },
    {
      id: 'fixture-charcoal-v1',
      tool: 'draw',
      points: [250, 300, 0.4, 310, 360, 0.6, 360, 430, 0.5],
      color: '#3F3A36',
      size: 18,
      opacity: 0.8,
      brushKind: 'charcoal',
      logicalLayer: 'shade',
      blendMode: 'multiply',
      flow: 0.45,
      softness: 0.65,
      textureIntensity: 0.7,
    },
    {
      id: 'fixture-charcoal-v4',
      tool: 'draw',
      points: [400, 310, 0.45, 450, 380, 0.65, 490, 450, 0.5],
      color: '#2A2724',
      size: 16,
      opacity: 0.85,
      brushKind: 'charcoal',
      logicalLayer: 'shade',
      blendMode: 'multiply',
      flow: 0.48,
      softness: 0.86,
      textureIntensity: 0.1,
      charcoalRenderer: 4,
    },
    {
      id: 'fixture-airbrush',
      tool: 'draw',
      points: [300, 500, 0.4, 360, 540, 0.55, 420, 580, 0.4],
      color: '#9F1239',
      size: 22,
      opacity: 0.7,
      brushKind: 'airbrush',
      logicalLayer: 'shade',
      blendMode: 'multiply',
      flow: 0.35,
      softness: 0.75,
    },
  ],
  fills: [],
  back: {
    strokes: [
      {
        id: 'fixture-back',
        tool: 'draw',
        points: [240, 300, 0.5, 300, 460, 0.6, 360, 620, 0.5],
        color: '#1E3A8A',
        size: 2.5,
        opacity: 1,
        brushKind: 'tapered',
      },
    ],
    fills: [],
  },
}
