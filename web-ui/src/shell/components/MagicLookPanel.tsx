import { useEffect, useRef, useState } from 'react'
import { Share2, X } from 'lucide-react'
import { ConfirmDialog } from '@/components/studio/ConfirmDialog'
import { LegalConsentField } from '@/components/LegalConsentField'
import {
  PUBLIC_PUBLISH_FULL_TERMS_INTRO,
  PUBLIC_PUBLISH_FULL_TERMS_POINTS,
} from '@/lib/publicPublishConsent'
import { RUNWAY_SHARE_CHECKBOX_LABEL } from '@/lib/runwayShareConsent'
import { requestShare, type SharePayload } from '@/lib/sharePromo'
import type { MagicLookResult } from '@/services/ai/aiJobTypes'
import type { TryOnExperimentVerdict } from '@/services/ai/magicApi'
import { ShareSheet } from '@/shell/components/ShareSheet'
import styles from './MagicLookPanel.module.css'

type DownloadMethod = 'web' | 'gallery' | 'share'

function downloadSuccessCopy(method: DownloadMethod): string {
  if (method === 'gallery') return 'Saved to your gallery ✓'
  if (method === 'share') return 'Opened the system share sheet — save from there to finish.'
  return 'Download started.'
}

export type MagicPhase = 'idle' | 'capturing' | 'submitting' | 'polling' | 'ready' | 'failed'

export type MagicSidePhase = 'idle' | 'polling' | 'ready' | 'failed'

export type MagicSidePanelState = {
  phase: MagicSidePhase
  result: MagicLookResult | null
  lookObjectUrl: string | null
  sketchObjectUrl: string | null
  error: string | null
  canRetry: boolean
}

export type MagicDualPanelState = {
  operationId: string
  viewSide: 'front' | 'back'
  onViewSide: (side: 'front' | 'back') => void
  front: MagicSidePanelState
  back: MagicSidePanelState
  onRetrySide: (side: 'front' | 'back') => void
  onDownloadSide: (side: 'front' | 'back') => void | Promise<DownloadMethod>
}

export type MagicResultMode = 'fashion' | 'try_on'

type Props = {
  open: boolean
  phase: MagicPhase
  result: MagicLookResult | null
  lookObjectUrl: string | null
  sketchObjectUrl: string | null
  /** Original model photo for Try On Person before/after compare. */
  originalPhotoUrl?: string | null
  error: string | null
  /** Optional one-click pipeline status (e.g. FASHN realism → fidelity → try-on). */
  statusHint?: string | null
  canRecover: boolean
  /** Fashion Magic (illustration) vs Try On Person (photorealistic). */
  resultMode?: MagicResultMode
  dual?: MagicDualPanelState | null
  /** #176 — owner FASHN comparison verdict (Accepted / Rejected / Unreviewed). */
  onExperimentVerdict?: (verdict: TryOnExperimentVerdict) => void
  experimentVerdictBusy?: boolean
  onClose: () => void
  onCancel: () => void
  onDownload: () => void | Promise<DownloadMethod>
  onRecover: () => void
  onBackToSketch: () => void
  onViewInMyLooks?: () => void
  /** Confirmed My Looks record for this result. Publish stays hidden until this is true. */
  savedToMyLooks?: boolean
  publishedItemId?: string | null
  /** True only for the publication that just succeeded in this result session. */
  justPublished?: boolean
  lookLookupFailed?: boolean
  onRetryLookLookup?: () => void
  onPublish?: () => void | Promise<void>
  onViewOnFashionRise?: () => void
  onExploreFashionRise?: () => void
}

function sideStatusLabel(side: MagicSidePanelState): string {
  if (side.phase === 'polling') return 'Working…'
  if (side.phase === 'ready') {
    if (side.result?.status === 'completed_unverified') return 'Review needed'
    return side.result?.status === 'completed' ? 'Ready' : String(side.result?.status ?? 'Ready')
  }
  if (side.phase === 'failed') return 'Failed'
  return 'Pending'
}

export type TryOnCompareMode = 'result' | 'original' | 'garment' | 'side_by_side'

export function MagicLookPanel({
  open,
  phase,
  result,
  lookObjectUrl,
  sketchObjectUrl,
  originalPhotoUrl = null,
  error,
  statusHint = null,
  canRecover,
  resultMode = 'fashion',
  dual,
  onExperimentVerdict,
  experimentVerdictBusy = false,
  onClose,
  onCancel: _onCancel,
  onDownload,
  onRecover,
  onBackToSketch,
  onViewInMyLooks: _onViewInMyLooks,
  savedToMyLooks = false,
  publishedItemId = null,
  justPublished = false,
  lookLookupFailed = false,
  onRetryLookLookup,
  onPublish,
  onViewOnFashionRise,
  onExploreFashionRise,
}: Props) {
  void _onViewInMyLooks
  void _onCancel
  const [compareSketch, setCompareSketch] = useState(false)
  const [tryOnCompare, setTryOnCompare] = useState<TryOnCompareMode>('result')
  const [shareOpen, setShareOpen] = useState(false)
  const [downloadBusy, setDownloadBusy] = useState(false)
  const downloadInFlight = useRef(false)
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null)
  const [downloadNoticeTone, setDownloadNoticeTone] = useState<'ok' | 'info' | 'error'>('ok')
  const downloadNoticeTimer = useRef<number | null>(null)
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false)
  const [publishAgreed, setPublishAgreed] = useState(false)
  const [publishBusy, setPublishBusy] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)
  const publishInFlight = useRef(false)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReducedMotion(mq.matches)
    sync()
    mq.addEventListener?.('change', sync)
    return () => mq.removeEventListener?.('change', sync)
  }, [])

  useEffect(() => {
    return () => {
      if (downloadNoticeTimer.current != null) window.clearTimeout(downloadNoticeTimer.current)
    }
  }, [])

  useEffect(() => {
    if (!open) {
      setDownloadBusy(false)
      downloadInFlight.current = false
      setDownloadNotice(null)
      setTryOnCompare('result')
      setCompareSketch(false)
      setPublishConfirmOpen(false)
      setPublishAgreed(false)
      setPublishBusy(false)
      setPublishError(null)
      publishInFlight.current = false
      if (downloadNoticeTimer.current != null) {
        window.clearTimeout(downloadNoticeTimer.current)
        downloadNoticeTimer.current = null
      }
    }
  }, [open])

  // New try-on result must not inherit a stale compare mode from the prior job.
  useEffect(() => {
    setTryOnCompare('result')
    setCompareSketch(false)
    setPublishConfirmOpen(false)
    setPublishAgreed(false)
    setPublishError(null)
  }, [lookObjectUrl, originalPhotoUrl])

  function showDownloadNotice(message: string, tone: 'ok' | 'info' | 'error') {
    if (downloadNoticeTimer.current != null) window.clearTimeout(downloadNoticeTimer.current)
    setDownloadNoticeTone(tone)
    setDownloadNotice(message)
    if (tone !== 'error') {
      downloadNoticeTimer.current = window.setTimeout(() => {
        setDownloadNotice(null)
        downloadNoticeTimer.current = null
      }, 4500)
    }
  }

  async function runDownload(action: () => void | Promise<DownloadMethod>) {
    if (downloadBusy || downloadInFlight.current) return
    downloadInFlight.current = true
    setDownloadBusy(true)
    setDownloadNotice(null)
    try {
      const method = await Promise.resolve(action())
      if (method === 'share') showDownloadNotice(downloadSuccessCopy('share'), 'info')
      else if (method === 'gallery' || method === 'web') {
        showDownloadNotice(downloadSuccessCopy(method), 'ok')
      } else {
        // Sync void handlers (tests / legacy) — still confirm the tap completed.
        showDownloadNotice('Saved ✓', 'ok')
      }
    } catch (err) {
      const cancelled =
        (err instanceof Error && err.name === 'SaveCancelledError') ||
        (err instanceof Error && /cancel|dismiss/i.test(err.message))
      if (cancelled) {
        showDownloadNotice('Download cancelled', 'info')
      } else {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Could not download the look image.'
        showDownloadNotice(message, 'error')
      }
    } finally {
      setDownloadBusy(false)
      downloadInFlight.current = false
    }
  }

  if (!open) return null

  const tryOn = resultMode === 'try_on' && !dual
  const dualActive = Boolean(dual)
  const activeSide = dual?.viewSide ?? 'front'
  const activeSideState = dual ? (activeSide === 'front' ? dual.front : dual.back) : null
  const activeLookUrl = dualActive ? activeSideState?.lookObjectUrl : lookObjectUrl
  const activeSketchUrl = dualActive ? activeSideState?.sketchObjectUrl : sketchObjectUrl
  const activeResult = dualActive ? activeSideState?.result : result

  const busy = phase === 'capturing' || phase === 'submitting' || phase === 'polling'
  const comparing = !tryOn && phase === 'ready' && compareSketch
  const showLook =
    phase === 'ready' &&
    activeLookUrl &&
    (tryOn ? tryOnCompare === 'result' : !comparing)
  const showSketchCompare = comparing && Boolean(activeSketchUrl)
  const showTryOnOriginal = tryOn && tryOnCompare === 'original' && Boolean(originalPhotoUrl)
  const showTryOnGarment = tryOn && tryOnCompare === 'garment' && Boolean(activeSketchUrl)
  const showTryOnSideBySide =
    tryOn &&
    tryOnCompare === 'side_by_side' &&
    Boolean(activeLookUrl) &&
    Boolean(originalPhotoUrl)
  const structureRejected = Boolean(activeResult?.structureRejected)
  const fidelityBanner =
    structureRejected &&
    (activeResult?.structureReviewMessage ||
      activeResult?.summary ||
      'This try-on does not match your sketch well enough to treat as a faithful result.')
  // #176 — experiment comparison results stay private (never auto My Looks).
  const experimentBlocksLooks = Boolean(activeResult?.experimentMeta?.experiment)
  const canViewInLooks =
    phase === 'ready' &&
    !structureRejected &&
    !experimentBlocksLooks &&
    (dualActive
      ? Boolean(dual?.front.lookObjectUrl || dual?.back.lookObjectUrl)
      : Boolean(lookObjectUrl))
  const canPublish =
    canViewInLooks &&
    savedToMyLooks &&
    Boolean(publishedItemId ? onViewOnFashionRise : onPublish)
  const compareLabel = comparing ? 'Show look' : 'Compare sketch'
  const lookSharePayload: SharePayload = {
    kind: 'look',
    title: tryOn ? 'Try-on look' : dualActive ? `Magic look (${activeSide})` : 'Magic look',
    imageUrl: activeLookUrl,
    imageFileName: tryOn
      ? `fashionrise-tryon-${Date.now()}.png`
      : dualActive
        ? `fashionrise-look-${activeSide}-${Date.now()}.png`
        : `fashionrise-look-${Date.now()}.png`,
  }
  const onShareLook = () => {
    void (async () => {
      const result = await requestShare(lookSharePayload)
      if (result === 'needs-fallback') setShareOpen(true)
    })()
  }
  const cycleTryOnCompare = () => {
    const order: TryOnCompareMode[] = originalPhotoUrl
      ? ['result', 'side_by_side', 'original', 'garment']
      : ['result', 'garment']
    const available = order.filter((mode) => {
      if (mode === 'garment') return Boolean(activeSketchUrl)
      if (mode === 'original' || mode === 'side_by_side') return Boolean(originalPhotoUrl)
      return true
    })
    const idx = available.indexOf(tryOnCompare)
    const next = available[(idx + 1) % available.length] ?? 'result'
    setTryOnCompare(next)
  }
  // Labels describe the *next* action (cycle button), not the current mode.
  const confirmPublish = () => {
    if (!publishAgreed || publishBusy || publishInFlight.current || !onPublish) return
    publishInFlight.current = true
    setPublishBusy(true)
    setPublishError(null)
    void Promise.resolve(onPublish())
      .then(() => {
        setPublishConfirmOpen(false)
        setPublishAgreed(false)
      })
      .catch((err: unknown) => {
        setPublishError(err instanceof Error && err.message ? err.message : 'Could not publish this look.')
      })
      .finally(() => {
        setPublishBusy(false)
        publishInFlight.current = false
      })
  }
  // FashionRise stores one public image per look. Dual looks publish the front
  // image when it exists, even if the owner is currently viewing the back.
  const publishPreviewUrl = dualActive
    ? dual?.front.lookObjectUrl || dual?.back.lookObjectUrl || activeLookUrl
    : activeLookUrl
  const publishPrivacyNote = tryOn
    ? 'Your original photo stays private.'
    : dualActive
      ? dual?.front.lookObjectUrl
        ? 'FashionRise shows the front look. Your sketches stay private.'
        : 'FashionRise shows the back look. Your sketches stay private.'
      : 'Your sketch and comparison stay private.'
  const downloadLabel = downloadBusy ? 'Saving…' : 'Download'
  const tryOnCompareLabel =
    tryOnCompare === 'result'
      ? originalPhotoUrl
        ? 'Compare original'
        : 'Compare garment'
      : tryOnCompare === 'side_by_side'
        ? 'Show original only'
        : tryOnCompare === 'original'
          ? activeSketchUrl
            ? 'Show garment sketch'
            : 'Show try-on preview'
          : 'Show try-on preview'

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={tryOn ? 'Try On Person' : 'Your Look'}
    >
      <div className={styles.panel}>
        <div className={styles.header}>
          <div className={styles.titleBlock}>
            <p className={styles.eyebrow}>
              {tryOn ? 'Try On Person' : 'FashionRise Magic'}
            </p>
            <h2>
              {phase === 'ready'
                ? tryOn
                  ? 'Your preview'
                  : 'Your Look'
                : busy
                  ? tryOn
                    ? 'Creating preview'
                    : 'Creating your look'
                  : tryOn
                    ? 'Try On Person'
                    : 'Magic'}
            </h2>
            <p>
              {busy
                ? dualActive
                  ? 'Polishing Front and Back together — stay on this screen or come back anytime.'
                  : tryOn
                    ? 'Building a photorealistic preview on your original photo…'
                    : 'Turning your sketch into a finished fashion illustration…'
                : phase === 'ready'
                  ? dualActive
                    ? 'Private Studio results — switch Front / Back, then download or share.'
                    : tryOn
                      ? structureRejected
                        ? 'Private review only — this preview is not accepted as a faithful try-on or My Look.'
                        : 'Concept preview only — not a fit guarantee. Your photo and sketch stay private.'
                      : 'Private Studio result — your sketch stays unchanged.'
                  : tryOn
                    ? 'FashionRise Try On Person'
                    : 'FashionRise Magic'}
            </p>
          </div>
          <button type="button" className={styles.close} aria-label="Close Magic" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className={styles.panelBody}>
        {dualActive && dual ? (
          <div className={styles.dualTabs} role="tablist" aria-label="Magic results by side">
            {(['front', 'back'] as const).map((side) => {
              const state = side === 'front' ? dual.front : dual.back
              const selected = dual.viewSide === side
              return (
                <button
                  key={side}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={selected ? styles.dualTabActive : styles.dualTab}
                  onClick={() => dual.onViewSide(side)}
                >
                  <span className={styles.dualTabLabel}>{side === 'front' ? 'Front' : 'Back'}</span>
                  <span className={styles.dualTabStatus} data-status={state.phase}>
                    {sideStatusLabel(state)}
                  </span>
                </button>
              )
            })}
          </div>
        ) : null}

        {fidelityBanner && phase === 'ready' ? (
          <div className={styles.fidelityBanner} role="status">
            <strong>Not a faithful try-on</strong>
            <p>{fidelityBanner}</p>
          </div>
        ) : null}

        <div
          className={
            showTryOnSideBySide ? `${styles.stage} ${styles.stageCompare}` : styles.stage
          }
          data-compare-mode={tryOn ? tryOnCompare : comparing ? 'sketch' : 'result'}
        >
          {busy ? (
            <div className={styles.statusBox} data-testid="magic-generating">
              <div className={styles.generatingVisual} aria-hidden>
                <span className={styles.pulseRing} />
                <span className={styles.pulseRingDelayed} />
                <div className={styles.spinner} />
              </div>
              <strong>
                {tryOn
                  ? // #178 — normal try-on never exposes provider/stage/cost text.
                    statusHint &&
                    !/fashn|openai|credit|¢|max\b|v1\.6|provider|realistic garment/i.test(
                      statusHint,
                    )
                    ? statusHint
                    : 'Generating your try-on preview…'
                  : statusHint
                    ? statusHint
                    : phase === 'capturing'
                      ? 'Capturing sketch…'
                      : phase === 'submitting'
                        ? 'Starting Magic…'
                        : dualActive
                          ? 'Creating Front & Back…'
                          : 'Creating your look…'}
              </strong>
              <span className={styles.statusPill} data-testid="magic-status-pill">
                {phase === 'capturing'
                  ? 'Capturing'
                  : phase === 'submitting'
                    ? 'Queued'
                    : dualActive
                      ? 'Rendering both sides'
                      : 'Rendering'}
              </span>
              <span>Hang tight — you can leave this open. We recover the same job if the network blips.</span>
            </div>
          ) : null}

          {dualActive && dual && phase === 'ready' ? (
            <>
              {/* Mobile: one full-bleed active side (tabs switch). Desktop: dual compare grid. */}
              <div className={styles.dualHero} data-testid="magic-dual-hero">
                {activeSideState?.phase === 'failed' ? (
                  <div className={styles.dualPaneError}>
                    <span>{activeSideState.error || 'This side did not finish.'}</span>
                    {activeSideState.canRetry ? (
                      <button type="button" onClick={() => dual.onRetrySide(activeSide)}>
                        Retry {activeSide}
                      </button>
                    ) : null}
                  </div>
                ) : comparing && activeSketchUrl ? (
                  <img
                    className={styles.sketchPreview}
                    src={activeSketchUrl}
                    alt={`Original sketch (${activeSide})`}
                  />
                ) : activeLookUrl ? (
                  <img
                    className={styles.image}
                    src={activeLookUrl}
                    alt={`Magic fashion look (${activeSide})`}
                  />
                ) : (
                  <div className={styles.dualPanePending}>
                    {activeSideState?.phase === 'polling' ? 'Still working…' : 'No preview yet.'}
                  </div>
                )}
              </div>
              <div className={styles.dualStageGrid} data-testid="magic-dual-compare">
                {(['front', 'back'] as const).map((side) => {
                  const state = side === 'front' ? dual.front : dual.back
                  const url = state.lookObjectUrl
                  return (
                    <button
                      key={side}
                      type="button"
                      className={`${styles.dualPane} ${dual.viewSide === side ? styles.dualPaneActive : ''}`}
                      onClick={() => dual.onViewSide(side)}
                      aria-label={`Show ${side} look`}
                    >
                      <div className={styles.dualPaneHead}>
                        <strong>{side === 'front' ? 'Front' : 'Back'}</strong>
                        <span>{sideStatusLabel(state)}</span>
                      </div>
                      {state.phase === 'failed' ? (
                        <div className={styles.dualPaneError}>
                          <span>{state.error || 'This side did not finish.'}</span>
                        </div>
                      ) : url ? (
                        <img
                          className={styles.dualImage}
                          src={url}
                          alt={`Magic fashion look (${side})`}
                        />
                      ) : (
                        <div className={styles.dualPanePending}>
                          {state.phase === 'polling' ? 'Still working…' : 'No preview yet.'}
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            </>
          ) : null}

          {!dualActive && showLook && activeLookUrl ? (
            <img
              className={styles.image}
              src={activeLookUrl}
              alt={
                structureRejected
                  ? 'Try On Person preview — structural mismatch flagged'
                  : tryOn
                    ? 'Try On Person preview'
                    : 'Magic fashion look'
              }
            />
          ) : null}

          {showTryOnSideBySide && activeLookUrl && originalPhotoUrl ? (
            <div className={styles.compareGrid} aria-label="Original versus try-on">
              <figure className={styles.comparePane}>
                <figcaption>Original photo</figcaption>
                <img src={originalPhotoUrl} alt="Original model photo" />
              </figure>
              <figure className={styles.comparePane}>
                <figcaption>Try-on preview</figcaption>
                <img src={activeLookUrl} alt="Try On Person preview" />
              </figure>
            </div>
          ) : null}

          {showTryOnOriginal && originalPhotoUrl ? (
            <img
              className={styles.image}
              src={originalPhotoUrl}
              alt="Original model photo"
            />
          ) : null}

          {showTryOnGarment && activeSketchUrl ? (
            <img
              className={styles.sketchPreview}
              src={activeSketchUrl}
              alt="Garment artwork"
            />
          ) : null}

          {showSketchCompare && activeSketchUrl ? (
            <img
              className={styles.sketchPreview}
              src={activeSketchUrl}
              alt="Original sketch"
            />
          ) : null}

          {phase === 'failed' ? (
            <div className={styles.statusBox}>
              <strong>{tryOn ? 'Try On Person did not finish' : 'Magic did not finish'}</strong>
              <p className={styles.errorText}>{error || 'Something went wrong.'}</p>
            </div>
          ) : null}

          {phase === 'ready' && !dualActive && !activeLookUrl ? (
            <div className={styles.statusBox}>
              <strong>Look ready</strong>
              <span>{activeResult?.summary || 'Completed without an image preview.'}</span>
            </div>
          ) : null}
        </div>

        {error && phase !== 'failed' ? <p className={styles.error}>{error}</p> : null}

        {tryOn &&
        phase === 'ready' &&
        activeResult?.experimentMeta?.experiment === true &&
        onExperimentVerdict ? (
          <div className={styles.details} data-testid="try-on-experiment-meta">
            <div className={styles.actions} data-testid="try-on-experiment-verdict">
              <span className={styles.summary}>
                Verdict: {activeResult.experimentMeta.verdict || 'unreviewed'}
              </span>
              {(['accepted', 'rejected', 'unreviewed'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={experimentVerdictBusy || activeResult.experimentMeta?.verdict === v}
                  onClick={() => onExperimentVerdict(v)}
                >
                  {v === 'accepted' ? 'Accepted' : v === 'rejected' ? 'Rejected' : 'Unreviewed'}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        </div>

        <div className={styles.actions}>
          {downloadBusy || downloadNotice ? (
            <p
              className={
                downloadNoticeTone === 'error'
                  ? styles.downloadToastError
                  : downloadNoticeTone === 'info'
                    ? styles.downloadToastInfo
                    : styles.downloadToastOk
              }
              role="status"
              aria-live="polite"
              data-testid="magic-download-notice"
            >
              {downloadBusy ? 'Saving image…' : downloadNotice}
            </p>
          ) : null}
          {phase === 'ready' && (dualActive ? Boolean(dual) : Boolean(lookObjectUrl)) ? (
            <>
              {canViewInLooks && lookLookupFailed && !savedToMyLooks ? (
                <button
                  type="button"
                  className={styles.publishRetry}
                  onClick={onRetryLookLookup}
                  data-testid="magic-look-lookup-retry"
                >
                  Check My Looks to publish
                </button>
              ) : null}
              {canPublish ? (
                <p className={styles.savedNote} data-testid="magic-saved-look">
                  ✓ Saved to My Looks
                </p>
              ) : null}
              {canPublish && publishedItemId && justPublished ? (
                <div
                  className={styles.celebrate}
                  data-testid="magic-publish-celebrate"
                  data-reduced-motion={reducedMotion ? 'true' : 'false'}
                >
                  <p className={styles.celebrateTitle}>🎉 You're live!</p>
                  {!reducedMotion ? (
                    <span className={styles.celebrateSpark} aria-hidden>
                      ✨
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className={`${styles.primary} ${styles.publish}`}
                    onClick={onViewOnFashionRise}
                    disabled={downloadBusy || publishBusy}
                    data-testid="magic-view-my-look"
                  >
                    View my look
                  </button>
                  {onExploreFashionRise ? (
                    <button
                      type="button"
                      className={styles.celebrateSecondary}
                      onClick={onExploreFashionRise}
                      data-testid="magic-explore-more"
                    >
                      Explore more ✨
                    </button>
                  ) : null}
                </div>
              ) : null}
              {canPublish && publishedItemId && !justPublished ? (
                <button
                  type="button"
                  className={`${styles.primary} ${styles.publish}`}
                  onClick={onViewOnFashionRise}
                  disabled={downloadBusy || publishBusy}
                  data-testid="magic-view-fashionrise"
                >
                  ✓ View on FashionRise
                </button>
              ) : null}
              {canPublish && !publishedItemId ? (
                <>
                  <button
                    type="button"
                    className={`${styles.primary} ${styles.publish}`}
                    onClick={() => {
                      setPublishError(null)
                      setPublishAgreed(false)
                      setPublishConfirmOpen(true)
                    }}
                    disabled={downloadBusy || publishBusy}
                    data-testid="magic-publish"
                  >
                    ✨ Publish to FashionRise
                  </button>
                  <p className={styles.loveNote} data-testid="magic-get-some-love">
                    Get some love ❤️
                  </p>
                </>
              ) : null}
              {dualActive && dual ? (
                <button
                  type="button"
                  onClick={() => {
                    void runDownload(() => dual.onDownloadSide(activeSide))
                  }}
                  disabled={!activeLookUrl || downloadBusy}
                  data-testid="magic-download-side"
                >
                  {downloadLabel}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    void runDownload(onDownload)
                  }}
                  disabled={downloadBusy}
                  data-testid="magic-download"
                >
                  {downloadLabel}
                </button>
              )}
              <button
                type="button"
                onClick={onShareLook}
                disabled={(dualActive && !activeLookUrl) || downloadBusy}
                data-testid="magic-share-look"
                title="Share look — pick WhatsApp, Instagram, Facebook, or another app"
              >
                <Share2 size={14} aria-hidden style={{ marginInlineEnd: 6, verticalAlign: '-2px' }} />
                Share
              </button>
              {tryOn ? (
                <button
                  type="button"
                  onClick={cycleTryOnCompare}
                  disabled={(!originalPhotoUrl && !sketchObjectUrl) || downloadBusy}
                >
                  {tryOnCompareLabel}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setCompareSketch((v) => !v)}
                  disabled={!activeSketchUrl || downloadBusy}
                >
                  {dualActive ? (comparing ? 'Show look' : 'Compare sketch') : compareLabel}
                </button>
              )}
              {dualActive && dual?.front.canRetry ? (
                <button type="button" onClick={() => dual.onRetrySide('front')} disabled={downloadBusy}>
                  Retry front
                </button>
              ) : null}
              {dualActive && dual?.back.canRetry ? (
                <button type="button" onClick={() => dual.onRetrySide('back')} disabled={downloadBusy}>
                  Retry back
                </button>
              ) : null}
            </>
          ) : null}
          {phase === 'failed' && canRecover ? (
            <button type="button" className={styles.primary} onClick={onRecover}>
              Recover result
            </button>
          ) : null}
          {/* Busy/start: no Stop waiting / Back to sketch — Close (X) dismisses; recover later if needed. */}
          {!busy ? (
            <button type="button" onClick={onBackToSketch}>
              Back to sketch
            </button>
          ) : null}
        </div>
      </div>
      <ShareSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        payload={lookSharePayload}
      />
      {publishConfirmOpen ? (
        <ConfirmDialog
          title="Publish to FashionRise"
          busy={publishBusy}
          scrollable
          onEscape={() => {
            if (!publishBusy) {
              setPublishConfirmOpen(false)
              setPublishAgreed(false)
              setPublishError(null)
            }
          }}
          actions={[
            {
              label: 'Cancel',
              variant: 'ghost',
              onClick: () => {
                if (publishBusy) return
                setPublishConfirmOpen(false)
                setPublishAgreed(false)
                setPublishError(null)
              },
            },
            {
              label: publishError ? 'Try again' : 'Publish',
              variant: 'primary',
              disabled: !publishAgreed || publishBusy,
              onClick: confirmPublish,
            },
          ]}
        >
          {publishPreviewUrl ? (
            <img
              className={styles.publishPreview}
              src={publishPreviewUrl}
              alt="Generated look that will be published"
              data-testid="magic-publish-preview"
            />
          ) : null}
          <p>
            This publishes the generated look. It stays saved privately in My Looks, and sharing
            outside FashionRise is a separate action.
          </p>
          <p>{publishPrivacyNote}</p>
          <p>
            Publishing makes this look visible to other FashionRise users on the Runway community
            feed. This is separate from private Create Model upload — upload consent does not
            authorize public publishing.
          </p>
          <LegalConsentField
            checked={publishAgreed}
            onCheckedChange={setPublishAgreed}
            disabled={publishBusy}
            shortLabel={RUNWAY_SHARE_CHECKBOX_LABEL}
            intro={PUBLIC_PUBLISH_FULL_TERMS_INTRO}
            points={PUBLIC_PUBLISH_FULL_TERMS_POINTS}
            checkboxTestId="runway-share-consent"
            termsTestId="runway-share-terms"
          />
          {publishError ? (
            <p className={styles.error} role="alert">
              {publishError}
            </p>
          ) : null}
        </ConfirmDialog>
      ) : null}
    </div>
  )
}
