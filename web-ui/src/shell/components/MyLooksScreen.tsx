import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Archive,
  ArrowLeft,
  Download,
  FileText,
  Heart,
  RefreshCw,
  Share2,
  Star,
  Trash2,
  MessageCircle,
  X,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/studio/ConfirmDialog'
import { useAuthJobImage } from '@/hooks/useAuthJobImage'
import { fetchJobImageBlob } from '@/services/ai/magicApi'
import {
  deleteLook,
  listLooks,
  lookThumbnailJobId,
  publishLookToRunway,
  unpublishLookFromRunway,
  updateLook,
  type LookFilter,
  type LookRecord,
} from '@/services/looksApi'
import { openOrCreateTechpackForLook } from '@/services/techpacksApi'
import { sha256Hex } from '@/lib/personalCroquisNotices'
import {
  RUNWAY_SHARE_CHECKBOX_LABEL,
  RUNWAY_SHARE_NOTICE_TEXT,
  RUNWAY_SHARE_NOTICE_VERSION,
} from '@/lib/runwayShareConsent'
import {
  PUBLIC_PUBLISH_FULL_TERMS_INTRO,
  PUBLIC_PUBLISH_FULL_TERMS_POINTS,
} from '@/lib/publicPublishConsent'
import { LegalConsentField } from '@/components/LegalConsentField'
import { onAndroidEditableFocus } from '@/lib/androidKeyboardInput'
import { requestShare } from '@/lib/sharePromo'
import { ShareSheet } from '@/shell/components/ShareSheet'
import styles from './MyLooksScreen.module.css'

const DATE_FORMAT = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })
const PAGE_SIZE = 24

type Props = {
  focusLookId?: string | null
  onBackToStudio: () => void
  onFocusConsumed?: () => void
  onOpenTechpack?: (draftId: string) => void
  onOpenFashionRise?: (itemId: string) => void
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: LookRecord[]; total: number }

type DeleteDialog =
  | { phase: 'confirm'; look: LookRecord }
  | { phase: 'deleting'; look: LookRecord }
  | { phase: 'error'; look: LookRecord; message: string; canRetry: boolean }

function lookHasEngagement(look: LookRecord): boolean {
  return Boolean(look.runway_item_id) && typeof look.likes_count === 'number'
}

function lookRatingText(look: LookRecord): string {
  if ((look.rating_count ?? 0) <= 0 || look.rating_average == null) return '—'
  return look.rating_average.toFixed(1)
}

function lookIsNew(look: LookRecord): boolean {
  return (
    (look.likes_count ?? 0) + (look.rating_count ?? 0) + (look.comments_count ?? 0) === 0
  )
}

function LookEngagementStats({
  look,
  onOpen,
}: {
  look: LookRecord
  onOpen?: (itemId: string) => void
}) {
  if (!lookHasEngagement(look) || !look.runway_item_id) return null
  const likes = look.likes_count ?? 0
  const comments = look.comments_count ?? 0
  const rating = lookRatingText(look)
  const label = `Open public look, ${likes} likes, ${rating === '—' ? 'no rating yet' : `${rating} average`}, ${comments} comments`
  return (
    <button
      type="button"
      className={styles.lookStats}
      data-testid={`look-stats-${look.id}`}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation()
        onOpen?.(look.runway_item_id as string)
      }}
    >
      <span className={styles.lookStatsRow}>
        <span>
          <Heart size={12} aria-hidden />
          {likes}
        </span>
        <span>
          <Star size={12} aria-hidden />
          {rating}
        </span>
        <span>
          <MessageCircle size={12} aria-hidden />
          {comments}
        </span>
      </span>
      {lookIsNew(look) ? <small className={styles.lookStatsNew}>✨ Just published</small> : null}
    </button>
  )
}

function formatDate(iso: string): string {
  const t = Date.parse(iso)
  return Number.isNaN(t) ? 'Unknown date' : DATE_FORMAT.format(t)
}

function sideBadges(look: LookRecord): string[] {
  const badges: string[] = []
  if (look.front?.has_image) badges.push('Front')
  if (look.back?.has_image) badges.push('Back')
  if (badges.length === 0 && look.kind === 'dual') badges.push('Dual')
  return badges
}

function LazyLookThumb({ look }: { look: LookRecord }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)
  const jobId = lookThumbnailJobId(look)
  useEffect(() => {
    const node = ref.current
    if (!node || visible) return
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true)
          obs.disconnect()
        }
      },
      { rootMargin: '160px' },
    )
    obs.observe(node)
    return () => obs.disconnect()
  }, [visible])
  const { url, loading } = useAuthJobImage(jobId, visible)
  return (
    <div ref={ref} className={styles.previewWrap}>
      {url ? (
        <img className={styles.previewImg} src={url} alt="" loading="lazy" draggable={false} />
      ) : (
        <div className={styles.previewPending} aria-hidden>
          {loading || !visible ? 'Loading…' : 'Preview unavailable'}
        </div>
      )}
      <div className={styles.badges}>
        {sideBadges(look).map((b) => (
          <span key={b} className={styles.badge}>
            {b}
          </span>
        ))}
      </div>
      {look.is_favorite ? <Star className={styles.favMark} size={16} fill="currentColor" aria-hidden /> : null}
    </div>
  )
}

async function downloadJobImage(
  jobId: string,
  filename: string,
): Promise<'web' | 'gallery' | 'share'> {
  const blob = await fetchJobImageBlob(jobId)
  const { saveOrDownloadBlob } = await import('@/lib/exportCanvas')
  return saveOrDownloadBlob(blob, filename)
}

function downloadSuccessCopy(method: 'web' | 'gallery' | 'share'): string {
  if (method === 'gallery') return 'Saved to your gallery ✓'
  if (method === 'share') return 'Opened the system share sheet — save from there to finish.'
  return 'Download started.'
}

function LookDetailDialog({
  look,
  onClose,
  onUpdated,
  onAskDelete,
  onCreateRealDesign,
  onOpenFashionRise,
  deleteBusy,
}: {
  look: LookRecord
  onClose: () => void
  onUpdated: (next: LookRecord) => void
  onAskDelete: (look: LookRecord) => void
  onCreateRealDesign?: (look: LookRecord) => void
  onOpenFashionRise?: (itemId: string) => void
  deleteBusy: boolean
}) {
  const titleId = useId()
  const [title, setTitle] = useState(look.title)
  const [busy, setBusy] = useState(false)
  const [downloadBusy, setDownloadBusy] = useState(false)
  const downloadInFlight = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null)
  const [downloadNoticeTone, setDownloadNoticeTone] = useState<'ok' | 'info' | 'error'>('ok')
  const downloadNoticeTimer = useRef<number | null>(null)
  const [shareOpen, setShareOpen] = useState(false)

  useEffect(() => {
    return () => {
      if (downloadNoticeTimer.current != null) window.clearTimeout(downloadNoticeTimer.current)
    }
  }, [])

  function showDownloadNotice(message: string, tone: 'ok' | 'info' | 'error') {
    if (downloadNoticeTimer.current != null) window.clearTimeout(downloadNoticeTimer.current)
    setDownloadNoticeTone(tone)
    setDownloadNotice(message)
    // Keep success/info readable on Android; errors stay until next action.
    if (tone !== 'error') {
      downloadNoticeTimer.current = window.setTimeout(() => {
        setDownloadNotice(null)
        downloadNoticeTimer.current = null
      }, 4500)
    }
  }
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false)
  const [unpublishConfirmOpen, setUnpublishConfirmOpen] = useState(false)
  const [runwayShareAgreed, setRunwayShareAgreed] = useState(false)
  const renameInputRef = useRef<HTMLInputElement | null>(null)
  const [mobileSide, setMobileSide] = useState<'front' | 'back'>(
    look.front?.has_image ? 'front' : 'back',
  )
  const frontJob = look.front?.has_image ? look.front.job_id : null
  const backJob = look.back?.has_image ? look.back.job_id : null
  const frontImg = useAuthJobImage(frontJob, true)
  const backImg = useAuthJobImage(backJob, true)
  const notes = look.front?.summary || look.back?.summary || null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !publishConfirmOpen && !unpublishConfirmOpen) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, publishConfirmOpen, unpublishConfirmOpen])

  // looksRise transform on the screen can trap position:fixed — portal + lock.
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const vv = window.visualViewport
    const sync = () => {
      const layoutH = window.innerHeight || 0
      const visibleH = vv?.height ?? layoutH
      const offsetTop = vv?.offsetTop ?? 0
      const chromeBottom = Math.max(0, Math.round(layoutH - visibleH - offsetTop))
      const target = document.querySelector(
        '[data-testid="look-detail-overlay"]',
      ) as HTMLElement | null
      target?.style.setProperty('--fr-browser-chrome-bottom', `${chromeBottom}px`)
      target?.style.setProperty('--fr-visible-height', `${Math.round(visibleH)}px`)
    }
    sync()
    const raf = window.requestAnimationFrame(sync)
    vv?.addEventListener('resize', sync)
    vv?.addEventListener('scroll', sync)
    window.addEventListener('resize', sync)
    return () => {
      document.body.style.overflow = prevOverflow
      window.cancelAnimationFrame(raf)
      vv?.removeEventListener('resize', sync)
      vv?.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
    }
  }, [])

  const patch = async (body: Parameters<typeof updateLook>[1]) => {
    setBusy(true)
    setError(null)
    try {
      const next = await updateLook(look.id, body)
      onUpdated(next)
      if (body.title !== undefined) setTitle(next.title)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update look')
    } finally {
      setBusy(false)
    }
  }

  const openPublishedLook = () => {
    const itemId = look.runway_item_id
    if (!itemId) return
    onOpenFashionRise?.(itemId)
  }

  const confirmUnpublish = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const next = await unpublishLookFromRunway(look.id)
      onUpdated(next)
      setUnpublishConfirmOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove this look from FashionRise')
    } finally {
      setBusy(false)
    }
  }

  const toggleRunway = async () => {
    if (look.runway_item_id) {
      openPublishedLook()
      return
    }
    setRunwayShareAgreed(false)
    setPublishConfirmOpen(true)
  }

  const confirmPublishToRunway = async () => {
    if (!runwayShareAgreed || busy) return
    setBusy(true)
    setError(null)
    try {
      const notice_text_hash = await sha256Hex(RUNWAY_SHARE_NOTICE_TEXT)
      const next = await publishLookToRunway(look.id, {
        runway_share_attested: true,
        notice_version: RUNWAY_SHARE_NOTICE_VERSION,
        notice_text_hash,
      })
      onUpdated(next)
      setPublishConfirmOpen(false)
      setRunwayShareAgreed(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update Runway publish')
    } finally {
      setBusy(false)
    }
  }

  const showBothDesktop = Boolean(frontJob && backJob)
  const dualLike = look.kind === 'dual' || showBothDesktop

  const overlay = (
    <div
      className={`fr-keyboard-overlay ${styles.overlay}`}
      role="presentation"
      data-portal="document-body"
      data-testid="look-detail-overlay"
      onClick={() => {
        // Ignore dismiss while the nested Publish confirm is open — otherwise a
        // checkbox / button tap that reaches this overlay closes the whole look.
        if (publishConfirmOpen || unpublishConfirmOpen) return
        onClose()
      }}
    >
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.dialogHead}>
          <button
            type="button"
            className={styles.backToLooksBtn}
            aria-label="Back to My Looks"
            data-testid="look-detail-back"
            onClick={onClose}
          >
            <ArrowLeft size={18} aria-hidden />
            <span>My Looks</span>
          </button>
          <div className={styles.dialogHeadCopy}>
            <h2 id={titleId} className={styles.dialogTitle}>
              {look.title}
            </h2>
            <p className={styles.dialogMeta}>{formatDate(look.created_at)}</p>
            <LookEngagementStats look={look} onOpen={onOpenFashionRise} />
          </div>
          <button type="button" className={styles.iconBtn} aria-label="Close look details" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className={styles.dialogBody}>
          {dualLike ? (
            <div className={styles.sideSwitch} role="tablist" aria-label="Look side">
              {(['front', 'back'] as const).map((side) => {
                const available = side === 'front' ? Boolean(frontJob) : Boolean(backJob)
                return (
                  <button
                    key={side}
                    type="button"
                    role="tab"
                    aria-selected={mobileSide === side}
                    className={mobileSide === side ? styles.filterActive : styles.filterBtn}
                    disabled={!available}
                    onClick={() => setMobileSide(side)}
                  >
                    {side === 'front' ? 'Front' : 'Back'}
                  </button>
                )
              })}
            </div>
          ) : null}

          <div className={showBothDesktop ? styles.sideGrid : styles.sideGridSingle}>
            {frontJob ? (
              <div
                className={`${styles.sidePane} ${
                  dualLike && mobileSide !== 'front' ? styles.sidePaneHiddenMobile : ''
                }`}
              >
                <span className={styles.sideLabel}>Front</span>
                <div className={styles.sideFrame}>
                  {frontImg.url ? (
                    <img src={frontImg.url} alt={`${look.title} front`} />
                  ) : (
                    <span>{frontImg.loading ? 'Loading…' : 'Unavailable'}</span>
                  )}
                </div>
              </div>
            ) : null}
            {backJob ? (
              <div
                className={`${styles.sidePane} ${
                  dualLike && mobileSide !== 'back' ? styles.sidePaneHiddenMobile : ''
                }`}
              >
                <span className={styles.sideLabel}>Back</span>
                <div className={styles.sideFrame}>
                  {backImg.url ? (
                    <img src={backImg.url} alt={`${look.title} back`} />
                  ) : (
                    <span>{backImg.loading ? 'Loading…' : 'Unavailable'}</span>
                  )}
                </div>
              </div>
            ) : null}
          </div>

          {notes ? <p className={styles.notes}>{notes}</p> : null}

          <div className={styles.renameRow}>
            <label className="sr-only" htmlFor={`${titleId}-rename`}>
              Look name
            </label>
            <input
              ref={renameInputRef}
              id={`${titleId}-rename`}
              className={styles.renameInput}
              value={title}
              maxLength={120}
              disabled={busy}
              autoComplete="off"
              enterKeyHint="done"
              onChange={(e) => setTitle(e.target.value)}
              onFocus={() => onAndroidEditableFocus(renameInputRef.current)}
            />
            <button
              type="button"
              className={styles.ghostBtn}
              disabled={busy || !title.trim() || title.trim() === look.title}
              data-fr-kbd-safe="1"
              onClick={() => void patch({ title: title.trim() })}
            >
              Rename
            </button>
          </div>
          {error ? <p className={styles.stateError}>{error}</p> : null}
        </div>

        <div className={styles.dialogActions}>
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
              data-testid="look-download-notice"
            >
              {downloadBusy ? 'Saving image…' : downloadNotice}
            </p>
          ) : null}
          {onCreateRealDesign ? (
            <button
              type="button"
              className={`${styles.primaryBtn} ${styles.actionFull}`}
              disabled={busy || downloadBusy || deleteBusy}
              onClick={() => onCreateRealDesign(look)}
            >
              <FileText size={16} aria-hidden />
              Create Real Design
            </button>
          ) : null}

          <div className={styles.actionIconRow} role="group" aria-label="Look actions">
            <button
              type="button"
              className={styles.actionIconBtn}
              disabled={
                busy ||
                downloadBusy ||
                deleteBusy ||
                !(mobileSide === 'back' ? backJob && backImg.url : frontJob && frontImg.url)
              }
              data-testid="look-download"
              onClick={() => {
                const side = mobileSide === 'back' && backJob ? 'back' : 'front'
                const jobId = side === 'back' ? backJob : frontJob
                if (!jobId || downloadBusy || downloadInFlight.current) return
                downloadInFlight.current = true
                setError(null)
                showDownloadNotice('Saving image…', 'info')
                setDownloadBusy(true)
                void downloadJobImage(jobId, `${look.title}-${side}-${Date.now()}.png`)
                  .then((method) => {
                    setError(null)
                    // Only gallery/web are confirmed saves. Share sheet is not success.
                    if (method === 'share') {
                      showDownloadNotice(downloadSuccessCopy('share'), 'info')
                      return
                    }
                    showDownloadNotice(downloadSuccessCopy(method), 'ok')
                  })
                  .catch(async (err) => {
                    const { SaveCancelledError } = await import('@/lib/nativeImageSave')
                    if (
                      err instanceof SaveCancelledError ||
                      (err instanceof Error && err.name === 'SaveCancelledError')
                    ) {
                      showDownloadNotice('Download cancelled.', 'error')
                      setError(null)
                      return
                    }
                    const message =
                      err instanceof Error ? err.message : 'Could not save image to your gallery'
                    showDownloadNotice(message, 'error')
                    setError(null)
                  })
                  .finally(() => {
                    downloadInFlight.current = false
                    setDownloadBusy(false)
                  })
              }}
            >
              <span className={styles.actionIconGlyph} aria-hidden>
                <Download size={18} strokeWidth={1.75} />
              </span>
              <span>{downloadBusy ? 'Saving…' : 'Download'}</span>
            </button>
            <button
              type="button"
              className={styles.actionIconBtn}
              disabled={
                busy ||
                downloadBusy ||
                deleteBusy ||
                !(mobileSide === 'front' ? frontImg.url : backImg.url)
              }
              onClick={() => {
                void (async () => {
                  const imageUrl = mobileSide === 'back' ? backImg.url : frontImg.url
                  const result = await requestShare({
                    kind: 'look',
                    title: look.title,
                    imageUrl,
                    imageFileName: `fashionrise-${look.title || 'look'}-${mobileSide}.png`,
                  })
                  if (result === 'needs-fallback') setShareOpen(true)
                })()
              }}
              data-testid="look-share"
            >
              <span className={styles.actionIconGlyph} aria-hidden>
                <Share2 size={18} strokeWidth={1.75} />
              </span>
              <span>Share</span>
            </button>
            <button
              type="button"
              className={look.runway_item_id ? styles.actionIconBtnOn : styles.actionIconBtn}
              disabled={busy || deleteBusy || (look.is_archived && !look.runway_item_id)}
              onClick={() => void toggleRunway()}
              data-testid="look-publish-runway"
              title={
                look.is_archived
                  ? 'Unarchive before publishing to FashionRise'
                  : look.runway_item_id
                    ? 'View on FashionRise'
                    : 'Publish to FashionRise'
              }
            >
              <span className={styles.actionIconGlyph} aria-hidden>
                <Star size={18} strokeWidth={1.75} fill={look.runway_item_id ? 'currentColor' : 'none'} />
              </span>
              <span>{look.runway_item_id ? 'View on FashionRise' : 'Publish'}</span>
            </button>
            {look.runway_item_id ? (
              <button
                type="button"
                className={styles.actionIconBtn}
                disabled={busy || deleteBusy}
                onClick={() => {
                  setError(null)
                  setUnpublishConfirmOpen(true)
                }}
                data-testid="look-remove-fashionrise"
                title="Remove from FashionRise"
              >
                <span className={styles.actionIconGlyph} aria-hidden>
                  <Star size={18} strokeWidth={1.75} />
                </span>
                <span>Remove from FashionRise</span>
              </button>
            ) : null}
            <button
              type="button"
              className={look.is_favorite ? styles.actionIconBtnOn : styles.actionIconBtn}
              disabled={busy}
              aria-pressed={look.is_favorite}
              onClick={() => void patch({ is_favorite: !look.is_favorite })}
            >
              <span className={styles.actionIconGlyph} aria-hidden>
                <Heart size={18} strokeWidth={1.75} fill={look.is_favorite ? 'currentColor' : 'none'} />
              </span>
              <span>{look.is_favorite ? 'Favorited' : 'Favorite'}</span>
            </button>
            <button
              type="button"
              className={styles.actionIconBtn}
              disabled={busy || deleteBusy}
              onClick={() => void patch({ is_archived: !look.is_archived })}
            >
              <span className={styles.actionIconGlyph} aria-hidden>
                <Archive size={18} strokeWidth={1.75} />
              </span>
              <span>{look.is_archived ? 'Restore' : 'Archive'}</span>
            </button>
            <button
              type="button"
              className={styles.actionIconBtnDanger}
              disabled={busy || deleteBusy}
              aria-label={`Delete ${look.title}`}
              onClick={() => onAskDelete(look)}
            >
              <span className={styles.actionIconGlyph} aria-hidden>
                <Trash2 size={18} strokeWidth={1.75} />
              </span>
              <span>Delete</span>
            </button>
          </div>
        </div>
      </div>
      <ShareSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        payload={{
          kind: 'look',
          title: look.title,
          imageUrl: mobileSide === 'back' ? backImg.url : frontImg.url,
          imageFileName: `fashionrise-${look.title || 'look'}-${mobileSide}.png`,
        }}
      />
      {publishConfirmOpen ? (
        <ConfirmDialog
          title="Publish to FashionRise"
          busy={busy}
          scrollable
          onEscape={() => {
            if (!busy) {
              setPublishConfirmOpen(false)
              setRunwayShareAgreed(false)
            }
          }}
          actions={[
            {
              label: 'Cancel',
              variant: 'ghost',
              onClick: () => {
                setPublishConfirmOpen(false)
                setRunwayShareAgreed(false)
              },
            },
            {
              label: 'Publish',
              variant: 'primary',
              disabled: !runwayShareAgreed || busy,
              onClick: () => {
                void confirmPublishToRunway()
              },
            },
          ]}
        >
          {frontImg.url ? (
            <img
              className={styles.publishPreview}
              src={frontImg.url}
              alt="Generated look that will be published"
              data-testid="look-publish-preview"
            />
          ) : null}
          <p data-testid="look-publish-intro">
            {look.kind === 'dual'
              ? 'Your look will be public on FashionRise. FashionRise shows the front look. Your original sketches stay private.'
              : /try on/i.test(look.front?.summary || '')
                ? 'Your look will be public on FashionRise. Your original photo and sketch stay private.'
                : 'Your look will be public on FashionRise. Your original sketch stays private.'}
          </p>
          <LegalConsentField
            className={styles.runwayConsent}
            checked={runwayShareAgreed}
            onCheckedChange={setRunwayShareAgreed}
            disabled={busy}
            shortLabel={RUNWAY_SHARE_CHECKBOX_LABEL}
            intro={PUBLIC_PUBLISH_FULL_TERMS_INTRO}
            points={PUBLIC_PUBLISH_FULL_TERMS_POINTS}
            checkboxTestId="runway-share-consent"
            termsTestId="runway-share-terms"
          />
          {error ? (
            <p className={styles.errorInline} role="alert">
              {error}
            </p>
          ) : null}
        </ConfirmDialog>
      ) : null}
      {unpublishConfirmOpen ? (
        <ConfirmDialog
          title="Remove from FashionRise?"
          busy={busy}
          onEscape={() => {
            if (!busy) setUnpublishConfirmOpen(false)
          }}
          actions={[
            {
              label: 'Cancel',
              variant: 'ghost',
              onClick: () => {
                if (!busy) setUnpublishConfirmOpen(false)
              },
            },
            {
              label: 'Remove',
              variant: 'danger',
              disabled: busy,
              onClick: () => {
                void confirmUnpublish()
              },
            },
          ]}
        >
          <p>Your look will stay in My Looks.</p>
          {error ? (
            <p className={styles.errorInline} role="alert">
              {error}
            </p>
          ) : null}
        </ConfirmDialog>
      ) : null}
    </div>
  )

  if (typeof document === 'undefined') return overlay
  return createPortal(overlay, document.body)
}

export function MyLooksScreen({
  focusLookId,
  onBackToStudio,
  onFocusConsumed,
  onOpenTechpack,
  onOpenFashionRise,
}: Props) {
  const [filter, setFilter] = useState<LookFilter>('all')
  const [query, setQuery] = useState('')
  const [deferredQuery, setDeferredQuery] = useState('')
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [offset, setOffset] = useState(0)
  const [reloadToken, setReloadToken] = useState(0)
  const [selected, setSelected] = useState<LookRecord | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialog | null>(null)
  const [techpackBusy, setTechpackBusy] = useState(false)
  const deleteInFlightRef = useRef(false)
  const deleteTriggerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setDeferredQuery(query.trim()), 200)
    return () => window.clearTimeout(t)
  }, [query])

  useEffect(() => {
    setOffset(0)
  }, [filter, deferredQuery])

  useEffect(() => {
    const controller = new AbortController()
    setState((prev) => (offset === 0 ? { status: 'loading' } : prev))
    listLooks({
      filter,
      q: deferredQuery || undefined,
      limit: PAGE_SIZE,
      offset,
      signal: controller.signal,
    })
      .then((page) => {
        if (controller.signal.aborted) return
        setState((prev) => {
          if (offset === 0 || prev.status !== 'ready') {
            return { status: 'ready', items: page.items, total: page.total }
          }
          const seen = new Set(prev.items.map((i) => i.id))
          const merged = [...prev.items]
          for (const item of page.items) {
            if (!seen.has(item.id)) merged.push(item)
          }
          return { status: 'ready', items: merged, total: page.total }
        })
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setState({
          status: 'error',
          message:
            err instanceof Error && err.message
              ? err.message
              : 'Could not load your looks. Check your connection and try again.',
        })
      })
    return () => controller.abort()
  }, [filter, deferredQuery, offset, reloadToken])

  useEffect(() => {
    if (!focusLookId || state.status !== 'ready') return
    const hit = state.items.find((i) => i.id === focusLookId)
    if (hit) {
      setSelected(hit)
      onFocusConsumed?.()
      return
    }
    // Focus id may be outside first page — still open via list scan after reload.
    if (offset === 0 && state.items.every((i) => i.id !== focusLookId)) {
      void listLooks({ filter: 'all', limit: 100, offset: 0 })
        .then((page) => {
          const found = page.items.find((i) => i.id === focusLookId)
          if (found) setSelected(found)
        })
        .finally(() => onFocusConsumed?.())
    }
  }, [focusLookId, state, offset, onFocusConsumed])

  const refresh = useCallback(() => {
    setOffset(0)
    setReloadToken((v) => v + 1)
  }, [])

  const onUpdated = useCallback((next: LookRecord) => {
    setSelected(next)
    setState((prev) => {
      if (prev.status !== 'ready') return prev
      const items = prev.items.map((i) => (i.id === next.id ? next : i))
      const visible =
        filter === 'archived'
          ? items.filter((i) => i.is_archived)
          : filter === 'favorites'
            ? items.filter((i) => i.is_favorite && !i.is_archived)
            : items.filter((i) => !i.is_archived)
      return { status: 'ready', items: visible, total: visible.length }
    })
    if (filter !== 'archived' && next.is_archived) {
      setSelected(null)
    }
  }, [filter])

  const toggleFavorite = async (look: LookRecord) => {
    setActionError(null)
    try {
      const next = await updateLook(look.id, { is_favorite: !look.is_favorite })
      onUpdated(next)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update favorite')
    }
  }

  const askDelete = useCallback((look: LookRecord) => {
    deleteTriggerRef.current = document.activeElement as HTMLElement | null
    setNotice(null)
    setActionError(null)
    setSelected(null)
    setDeleteDialog({ phase: 'confirm', look })
  }, [])

  const createRealDesign = useCallback(
    async (look: LookRecord) => {
      if (!onOpenTechpack || techpackBusy) return
      setTechpackBusy(true)
      setActionError(null)
      setNotice(null)
      try {
        const draft = await openOrCreateTechpackForLook(look.id, look.title)
        setSelected(null)
        onOpenTechpack(draft.id)
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Could not open Create Real Design')
      } finally {
        setTechpackBusy(false)
      }
    },
    [onOpenTechpack, techpackBusy],
  )

  const closeDeleteDialog = useCallback(() => {
    if (deleteInFlightRef.current) return
    setDeleteDialog(null)
    const trigger = deleteTriggerRef.current
    deleteTriggerRef.current = null
    if (trigger && document.contains(trigger)) {
      queueMicrotask(() => trigger.focus())
    }
  }, [])

  const removeLookFromList = useCallback((lookId: string, title: string, alreadyGone: boolean) => {
    setState((prev) => {
      if (prev.status !== 'ready') return prev
      const had = prev.items.some((i) => i.id === lookId)
      const items = prev.items.filter((i) => i.id !== lookId)
      return {
        status: 'ready',
        items,
        total: had ? Math.max(0, prev.total - 1) : prev.total,
      }
    })
    setSelected((prev) => (prev?.id === lookId ? null : prev))
    setNotice(alreadyGone ? `“${title}” was already deleted.` : `“${title}” was permanently deleted.`)
    setDeleteDialog(null)
    deleteTriggerRef.current = null
  }, [])

  const confirmDelete = useCallback(async () => {
    if (!deleteDialog || deleteInFlightRef.current) return
    const look = deleteDialog.look
    deleteInFlightRef.current = true
    setDeleteDialog({ phase: 'deleting', look })
    try {
      const result = await deleteLook(look.id)
      if (result.ok) {
        removeLookFromList(look.id, look.title, result.alreadyGone)
        return
      }
      setDeleteDialog({
        phase: 'error',
        look,
        message: result.error,
        canRetry: result.canRetry,
      })
    } finally {
      deleteInFlightRef.current = false
    }
  }, [deleteDialog, removeLookFromList])

  const deleteBusy = deleteDialog?.phase === 'deleting'
  const dialogTitle = deleteDialog
    ? deleteDialog.phase === 'error'
      ? 'Could not delete look'
      : `Delete “${deleteDialog.look.title}”?`
    : ''

  const emptyCopy = useMemo(() => {
    if (filter === 'favorites') return 'No favorite looks yet. Heart a look to keep it close.'
    if (filter === 'archived') return 'No archived looks. Archive keeps paid Magic results recoverable.'
    if (deferredQuery) return 'No looks match that name.'
    return 'Finished Magic looks will appear here automatically — no extra save step.'
  }, [filter, deferredQuery])

  return (
    <section className={styles.screen} aria-label="My Looks">
      <div className={styles.head}>
        <div className={styles.titleBlock}>
          <p className={styles.eyebrow}>FashionRise</p>
          <h1 className={styles.title}>My Looks</h1>
          <p className={styles.subtitle}>Your finished Magic illustrations.</p>
        </div>
        <div className={styles.headActions}>
          <button type="button" className={styles.ghostBtn} onClick={refresh}>
            <RefreshCw size={14} aria-hidden />
            Refresh
          </button>
          <button type="button" className={styles.ghostBtn} onClick={onBackToStudio}>
            <ArrowLeft size={14} aria-hidden />
            Back to Studio
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.filters} role="tablist" aria-label="Look filters">
          {(
            [
              ['all', 'All'],
              ['favorites', 'Favorites'],
              ['archived', 'Archived'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={filter === id}
              className={filter === id ? styles.filterActive : styles.filterBtn}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          className={styles.search}
          type="search"
          placeholder="Search by look name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search looks by name"
        />
      </div>

      <div className={styles.scroll}>
        {notice ? (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        ) : null}
        {actionError ? <p className={styles.stateError}>{actionError}</p> : null}

        {state.status === 'loading' ? (
          <p className={styles.stateMsg} role="status">
            Loading your looks…
          </p>
        ) : null}

        {state.status === 'error' ? (
          <div className={styles.stateError} role="alert">
            <p>{state.message}</p>
            <button type="button" className={styles.primaryBtn} onClick={refresh}>
              Try again
            </button>
          </div>
        ) : null}

        {state.status === 'ready' && state.items.length === 0 ? (
          <div className={styles.emptyCard}>
            <p className={styles.emptyTitle}>No looks here yet</p>
            <p className={styles.stateMsg}>{emptyCopy}</p>
            <button type="button" className={styles.primaryBtn} onClick={onBackToStudio}>
              Back to Studio
            </button>
          </div>
        ) : null}

        {state.status === 'ready' && state.items.length > 0 ? (
          <>
            <ul className={styles.grid} aria-label="My Looks gallery">
              {state.items.map((look) => (
                <li key={look.id} className={styles.card}>
                  <div className={styles.tile}>
                    <div
                      className={styles.previewHit}
                      role="presentation"
                      onClick={() => {
                        if (!deleteBusy) setSelected(look)
                      }}
                    >
                      <LazyLookThumb look={look} />
                    </div>
                    <button
                      type="button"
                      className={styles.deleteIcon}
                      onClick={() => askDelete(look)}
                      disabled={deleteBusy}
                      aria-label={`Delete ${look.title}`}
                    >
                      <Trash2 size={15} aria-hidden />
                      <span className={styles.srOnly}>Delete</span>
                    </button>
                    <button
                      type="button"
                      className={look.is_favorite ? styles.favIconActive : styles.favIcon}
                      aria-label={look.is_favorite ? `Unfavorite ${look.title}` : `Favorite ${look.title}`}
                      aria-pressed={look.is_favorite}
                      disabled={deleteBusy}
                      onClick={() => void toggleFavorite(look)}
                    >
                      <Heart size={14} fill={look.is_favorite ? 'currentColor' : 'none'} />
                    </button>
                    <div className={styles.tileFooter}>
                      <div className={styles.tileCopy}>
                        <h3 className={styles.cardTitle} title={look.title}>
                          {look.title}
                        </h3>
                        <p className={styles.cardMeta}>{formatDate(look.created_at)}</p>
                        <LookEngagementStats
                          look={look}
                          onOpen={onOpenFashionRise}
                        />
                      </div>
                      <button
                        type="button"
                        className={styles.cardOpen}
                        onClick={() => setSelected(look)}
                        disabled={deleteBusy}
                        aria-label={`View details for ${look.title}`}
                      >
                        View details
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {state.items.length < state.total ? (
              <button
                type="button"
                className={`${styles.ghostBtn} ${styles.moreBtn}`}
                onClick={() => setOffset((v) => v + PAGE_SIZE)}
              >
                Load more
              </button>
            ) : null}
          </>
        ) : null}
      </div>

      {selected ? (
        <LookDetailDialog
          look={selected}
          onClose={() => setSelected(null)}
          onUpdated={onUpdated}
          onAskDelete={askDelete}
          onCreateRealDesign={onOpenTechpack ? (look) => void createRealDesign(look) : undefined}
          onOpenFashionRise={onOpenFashionRise}
          deleteBusy={Boolean(deleteBusy) || techpackBusy}
        />
      ) : null}

      {deleteDialog ? (
        <ConfirmDialog
          title={dialogTitle}
          busy={deleteDialog.phase === 'deleting'}
          onEscape={deleteDialog.phase === 'deleting' ? undefined : closeDeleteDialog}
          actions={
            deleteDialog.phase === 'error'
              ? [
                  { label: 'Close', onClick: closeDeleteDialog, variant: 'ghost' },
                  ...(deleteDialog.canRetry
                    ? [{ label: 'Try again', onClick: () => void confirmDelete(), variant: 'danger' as const }]
                    : []),
                ]
              : [
                  {
                    label: 'Cancel',
                    onClick: closeDeleteDialog,
                    variant: 'ghost',
                    disabled: deleteDialog.phase === 'deleting',
                  },
                  {
                    label: deleteDialog.phase === 'deleting' ? 'Deleting…' : 'Delete permanently',
                    onClick: () => void confirmDelete(),
                    variant: 'danger',
                    disabled: deleteDialog.phase === 'deleting',
                  },
                ]
          }
        >
          {deleteDialog.phase === 'error' ? (
            <p role="alert">{deleteDialog.message}</p>
          ) : deleteDialog.phase === 'deleting' ? (
            <p role="status">Deleting “{deleteDialog.look.title}”…</p>
          ) : (
            <>
              <p>
                This permanently removes “{deleteDialog.look.title}” from My Looks. This cannot be
                undone.
              </p>
              <p>Archive remains available for reversible hiding. Studio drafts and My Designs are not affected.</p>
            </>
          )}
        </ConfirmDialog>
      ) : null}
    </section>
  )
}
