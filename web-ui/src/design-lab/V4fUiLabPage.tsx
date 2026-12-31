import { useMemo, useState } from 'react'
import { ColorAndMaterialsPanel } from '@/shell/components/ColorAndMaterialsPanel'
import { MagicLookPanel, type MagicResultMode } from '@/shell/components/MagicLookPanel'
import { solidStyle, type FillStyle } from '@/lib/fills'

type LabResultKind = 'magic' | 'try_on' | 'dual'

/** DEV-only harness for WEB-V4F visual checks (picker + Magic modal contain). */
export function V4fUiLabPage() {
  const [color, setColor] = useState('#C2185B')
  const [fillStyle, setFillStyle] = useState<FillStyle>(() => solidStyle('#C2185B'))
  const [eyedropper, setEyedropper] = useState(false)
  const [magicOpen, setMagicOpen] = useState(false)
  const [kind, setKind] = useState<LabResultKind>('magic')
  const [dualSide, setDualSide] = useState<'front' | 'back'>('front')
  const [publishedItemId, setPublishedItemId] = useState<string | null>(null)
  const lookObjectUrl = useMemo(() => makePortraitLookUrl(), [])
  const sketchObjectUrl = useMemo(() => makeSketchUrl(), [])
  const photoObjectUrl = useMemo(() => makePhotoUrl(), [])
  const resultMode: MagicResultMode = kind === 'try_on' ? 'try_on' : 'fashion'

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'grid',
        gridTemplateColumns: 'minmax(280px, 340px) 1fr',
        gap: 16,
        padding: 16,
        background: 'radial-gradient(ellipse at 20% 0%, #2a1830, #0b1220 55%)',
        color: '#f4efe8',
      }}
    >
      <div style={{ minHeight: 0, maxHeight: '96dvh' }}>
        <h1 style={{ margin: '0 0 12px', fontSize: 18 }}>WEB-V4F Colors lab</h1>
        <ColorAndMaterialsPanel
          color={color}
          onColor={(next) => {
            setColor(next)
            setFillStyle(solidStyle(next))
          }}
          onColorHex={(hex) => {
            setColor(hex)
            setFillStyle(solidStyle(hex))
            return true
          }}
          fillStyle={fillStyle}
          onFillStyle={setFillStyle}
          eyedropperActive={eyedropper}
          onToggleEyedropper={() => setEyedropper((v) => !v)}
        />
      </div>
      <div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {(
            [
              ['magic', 'Magic result'],
              ['try_on', 'Try On Person result'],
              ['dual', 'Front / Back Magic result'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              style={{
                minHeight: 40,
                padding: '0 14px',
                borderRadius: 12,
                border: '1px solid rgba(255,255,255,0.16)',
                background: kind === id ? 'rgba(236,72,153,0.45)' : 'rgba(236,72,153,0.18)',
                color: '#fff',
                cursor: 'pointer',
              }}
              onClick={() => {
                setKind(id)
                setPublishedItemId(null)
                setMagicOpen(true)
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <p style={{ color: 'rgba(244,239,232,0.7)', fontSize: 13 }}>
          Current Studio color: {color} · fill {fillStyle.kind}
        </p>
        <div style={{ position: 'relative', height: 'min(86dvh, 820px)' }}>
          <MagicLookPanel
            open={magicOpen}
            phase="ready"
            resultMode={resultMode}
            result={
              kind === 'dual'
                ? null
                : {
                    jobId: 'lab',
                    status: 'completed',
                    summary:
                      kind === 'try_on'
                        ? 'Lab try-on preview'
                        : 'Lab preview look for contain-fit verification.',
                    bullets: ['Hat visible', 'Shoes visible', 'Full 2:3 frame'],
                    hasImage: true,
                  }
            }
            lookObjectUrl={kind === 'dual' ? null : lookObjectUrl}
            sketchObjectUrl={kind === 'dual' ? null : sketchObjectUrl}
            originalPhotoUrl={kind === 'try_on' ? photoObjectUrl : null}
            error={null}
            canRecover={false}
            dual={
              kind === 'dual'
                ? {
                    operationId: 'lab-dual',
                    viewSide: dualSide,
                    onViewSide: setDualSide,
                    front: {
                      phase: 'ready',
                      result: {
                        jobId: 'lab-front',
                        status: 'completed',
                        summary: 'Front look',
                        bullets: [],
                        hasImage: true,
                      },
                      lookObjectUrl,
                      sketchObjectUrl,
                      error: null,
                      canRetry: false,
                    },
                    back: {
                      phase: 'ready',
                      result: {
                        jobId: 'lab-back',
                        status: 'completed',
                        summary: 'Back look',
                        bullets: [],
                        hasImage: true,
                      },
                      lookObjectUrl,
                      sketchObjectUrl,
                      error: null,
                      canRetry: false,
                    },
                    onRetrySide: () => undefined,
                    onDownloadSide: () => undefined,
                  }
                : null
            }
            onClose={() => setMagicOpen(false)}
            onCancel={() => setMagicOpen(false)}
            onDownload={() => undefined}
            onRecover={() => undefined}
            onBackToSketch={() => setMagicOpen(false)}
            savedToMyLooks
            publishedItemId={publishedItemId}
            onPublish={() => setPublishedItemId('lab-item')}
            onViewOnFashionRise={() => setMagicOpen(false)}
          />
        </div>
      </div>
    </div>
  )
}

function makePortraitLookUrl(): string {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1536
  const ctx = canvas.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 0, 1536)
  g.addColorStop(0, '#f7d6e8')
  g.addColorStop(0.45, '#d4538c')
  g.addColorStop(1, '#2b1630')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1024, 1536)
  ctx.fillStyle = '#1a1020'
  ctx.beginPath()
  ctx.ellipse(512, 220, 90, 110, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff7fb'
  ctx.font = 'bold 54px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.fillText('HAT', 512, 120)
  ctx.fillText('BODY', 512, 760)
  ctx.fillText('SHOES', 512, 1460)
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 6
  ctx.strokeRect(24, 24, 976, 1488)
  return canvas.toDataURL('image/png')
}

function makeSketchUrl(): string {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 1152
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#f8f4f0'
  ctx.fillRect(0, 0, 768, 1152)
  ctx.strokeStyle = '#222'
  ctx.lineWidth = 4
  ctx.strokeRect(40, 40, 688, 1072)
  ctx.font = '42px sans-serif'
  ctx.fillStyle = '#333'
  ctx.textAlign = 'center'
  ctx.fillText('Sketch', 384, 580)
  return canvas.toDataURL('image/png')
}

function makePhotoUrl(): string {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 1152
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#d8c4b0'
  ctx.fillRect(0, 0, 768, 1152)
  ctx.fillStyle = '#5b4638'
  ctx.beginPath()
  ctx.ellipse(384, 240, 90, 120, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f4efe8'
  ctx.font = '42px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('Photo', 384, 620)
  return canvas.toDataURL('image/png')
}
