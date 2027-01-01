import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { sha256Hex } from '@/lib/personalCroquisNotices'
import {
  RUNWAY_SHARE_NOTICE_TEXT,
  RUNWAY_SHARE_NOTICE_VERSION,
} from '@/lib/runwayShareConsent'
import { getLook, publishLookToRunway } from '@/services/looksApi'
import { modelLabel } from '@/assets/modelLibrary'
import { matchStudioShortcut } from '@/lib/studioShortcuts'
import { rearUnavailableReasonForModel } from '@/shell/rearUnavailableReason'
import {
  centerPan,
  fitPage,
  fitWidth,
  hundredPercent,
  type ViewportState,
  zoomAt,
  zoomPercent,
} from '@/lib/viewportTransform'
import { ConfirmDialog } from '@/components/studio/ConfirmDialog'
import { FashnGarmentReview } from '@/components/studio/FashnGarmentReview'
import { SaveDesignDialog } from '@/components/studio/SaveDesignDialog'
import { ColorAndMaterialsPanel } from '@/shell/components/ColorAndMaterialsPanel'
import { BrushControls } from '@/shell/components/BrushControls'
import { BrushKindStrip } from '@/shell/components/BrushKindStrip'
import { DrawingWorkspace } from '@/shell/components/DrawingWorkspace'
import { FloatingToolRail } from '@/shell/components/FloatingToolRail'
import { ImmersiveToolbar, type ImmersiveTool } from '@/shell/components/ImmersiveToolbar'
import { ModelLibraryPanel } from '@/shell/components/ModelLibraryPanel'
import {
  BrushDockIcon,
  MaterialsDockIcon,
  ModelsDockIcon,
} from '@/shell/components/StudioToolIcons'
import { CreateModelWizard } from '@/shell/createModel'
import { BetaNotice } from '@/shell/components/BetaNotice'
import { isMyCroquisUiEnabled } from '@/config/myCroquisUi'
import { MagicLookPanel } from '@/shell/components/MagicLookPanel'
import { SettingsInspector } from '@/shell/components/SettingsInspector'
import { WorkspaceHeader } from '@/shell/components/WorkspaceHeader'
import type { StudioEditor } from '@/hooks/useStudioEditor'
import styles from './CreatorWorkspace.module.css'

type Dock = 'models' | 'materials' | 'settings' | 'brush' | null

type Props = {
  editor: StudioEditor
  onOpenLibrary?: () => void
  onOpenLooks?: (lookId?: string) => void
  onOpenFashionRise?: (itemId: string) => void
  onExploreFashionRise?: () => void
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** True when a blocking dialog (save/confirm/color/magic) owns Escape — not dock overlays. */
function modalOpen(): boolean {
  return (
    document.querySelector('[aria-modal="true"]:not([data-dock-overlay="true"])') !== null
  )
}

function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.getAttribute('aria-hidden') === 'true') return false
    const style = window.getComputedStyle(el)
    return style.display !== 'none' && style.visibility !== 'hidden'
  })
}

function fullscreenElement(): Element | null {
  const doc = document as Document & { webkitFullscreenElement?: Element | null }
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null
}

export function CreatorWorkspace({
  editor,
  onOpenLibrary,
  onOpenFashionRise,
  onExploreFashionRise,
}: Props) {
  const [savedLook, setSavedLook] = useState<{ id: string; runwayItemId: string | null } | null>(null)
  const [lookLookupFailed, setLookLookupFailed] = useState(false)
  const [lookLookupToken, setLookLookupToken] = useState(0)
  const [justPublishedItemId, setJustPublishedItemId] = useState<string | null>(null)
  const publishInFlight = useRef(false)
  const magicLookIdRef = useRef<string | null>(null)
  const loadedForLookId = useRef<string | null>(null)

  const magicLookId =
    editor.magicDualActive && editor.magicOperationId
      ? editor.magicOperationId
      : editor.magicResult?.jobId ?? null
  const magicBlockedFromLooks = Boolean(
    editor.magicResult?.structureRejected || editor.magicResult?.experimentMeta?.experiment,
  )
  useLayoutEffect(() => {
    magicLookIdRef.current = magicLookId
  }, [magicLookId])

  useEffect(() => {
    setSavedLook(null)
    setLookLookupFailed(false)
    setJustPublishedItemId(null)
    loadedForLookId.current = null
    if (!editor.magicOpen || editor.magicPhase !== 'ready' || !magicLookId || magicBlockedFromLooks) {
      return
    }
    const lookId = magicLookId
    let cancelled = false
    const load = async () => {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          const record = await getLook(lookId)
          if (cancelled || magicLookIdRef.current !== lookId) return
          if (!record?.id) throw new Error('Look lookup returned no record')
          loadedForLookId.current = lookId
          setSavedLook({ id: record.id, runwayItemId: record.runway_item_id ?? null })
          setLookLookupFailed(false)
          return
        } catch {
          if (cancelled || magicLookIdRef.current !== lookId) return
          if (attempt < 3) {
            await new Promise((resolve) => window.setTimeout(resolve, 350 * (attempt + 1)))
          }
        }
      }
      if (!cancelled && magicLookIdRef.current === lookId) {
        setSavedLook(null)
        setLookLookupFailed(true)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [editor.magicOpen, editor.magicPhase, magicLookId, magicBlockedFromLooks, lookLookupToken])

  const publishSavedLook = async () => {
    const look = savedLook
    const lookId = magicLookIdRef.current
    if (!look || !lookId || loadedForLookId.current !== lookId) {
      throw new Error('This result changed. Open Publish again.')
    }
    if (publishInFlight.current) throw new Error('Publishing is already in progress.')
    publishInFlight.current = true
    try {
      const notice_text_hash = await sha256Hex(RUNWAY_SHARE_NOTICE_TEXT)
      const next = await publishLookToRunway(look.id, {
        runway_share_attested: true,
        notice_version: RUNWAY_SHARE_NOTICE_VERSION,
        notice_text_hash,
      })
      if (magicLookIdRef.current !== lookId || loadedForLookId.current !== lookId) {
        throw new Error('This result changed. Open Publish again.')
      }
      if (!next.runway_item_id) throw new Error('Publish finished without a FashionRise item.')
      setSavedLook({ id: next.id, runwayItemId: next.runway_item_id })
      setJustPublishedItemId(next.runway_item_id)
    } finally {
      publishInFlight.current = false
    }
  }
  const [dock, setDock] = useState<Dock>(null)
  const [immersive, setImmersive] = useState(false)
  const [nativeFullscreen, setNativeFullscreen] = useState(false)
  const [panTool, setPanTool] = useState(false)
  const [viewport, setViewport] = useState<ViewportState>(() =>
    fitPage({ width: 800, height: 1000 }),
  )
  const [narrow, setNarrow] = useState(false)
  const [tablet, setTablet] = useState(false)
  const workspaceRef = useRef<HTMLElement | null>(null)
  const modelsDialogRef = useRef<HTMLDivElement | null>(null)
  const modelsTriggerRef = useRef<HTMLElement | null>(null)
  const immersiveTool: ImmersiveTool = panTool ? 'pan' : editor.tool
  const preImmersiveTool = useRef(editor.tool)

  const closeDock = useCallback(() => setDock(null), [])

  const toggleModels = useCallback(() => {
    setDock((current) => {
      if (current === 'models') return null
      const active = document.activeElement
      if (active instanceof HTMLElement) modelsTriggerRef.current = active
      return 'models'
    })
  }, [])

  useEffect(() => {
    const n = window.matchMedia('(max-width: 820px)')
    const t = window.matchMedia('(max-width: 1024px)')
    const apply = () => {
      setNarrow(n.matches)
      setTablet(t.matches)
    }
    apply()
    n.addEventListener('change', apply)
    t.addEventListener('change', apply)
    return () => {
      n.removeEventListener('change', apply)
      t.removeEventListener('change', apply)
    }
  }, [])

  const { setTool, undo, redo } = editor
  /** Tablet / phone / immersive: panels open as overlays (do not shrink the canvas). */
  const overlayPanels = tablet || narrow || immersive

  const exitNativeFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void
    }
    if (!fullscreenElement()) return
    try {
      if (document.exitFullscreen) await document.exitFullscreen()
      else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen()
    } catch {
      /* browser may reject; immersive CSS fallback still exits */
    }
  }, [])

  const exitImmersive = useCallback(() => {
    // Clear immersive UI immediately; fullscreen exit may reject or lag on some browsers.
    setImmersive(false)
    setNativeFullscreen(false)
    setPanTool(false)
    setDock(null)
    // Restore last drawing tool if Hand was active (editor.tool is unchanged while panning).
    setTool(preImmersiveTool.current)
    void exitNativeFullscreen()
  }, [exitNativeFullscreen, setTool])

  const enterImmersive = useCallback(async () => {
    preImmersiveTool.current = editor.tool
    setDock(null)
    setPanTool(false)
    setImmersive(true)
    setViewport(fitPage({ width: window.innerWidth, height: window.innerHeight }))
    const el = workspaceRef.current
    if (!el) return
    const req =
      el.requestFullscreen?.bind(el) ??
      (el as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen?.bind(
        el,
      )
    if (!req) return
    try {
      await req()
      setNativeFullscreen(true)
    } catch {
      setNativeFullscreen(false)
    }
  }, [editor.tool])

  useEffect(() => {
    const onFs = () => {
      const active = !!fullscreenElement()
      setNativeFullscreen(active)
      // Browser exited fullscreen independently — keep immersive CSS fallback until user exits.
    }
    document.addEventListener('fullscreenchange', onFs)
    document.addEventListener('webkitfullscreenchange', onFs as EventListener)
    return () => {
      document.removeEventListener('fullscreenchange', onFs)
      document.removeEventListener('webkitfullscreenchange', onFs as EventListener)
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = matchStudioShortcut(event)
      if (!action || modalOpen()) return
      if (immersive && panTool) return
      event.preventDefault()
      if (action === 'draw') {
        setPanTool(false)
        setTool('draw')
      } else if (action === 'erase') {
        setPanTool(false)
        setTool('erase')
      } else if (action === 'fill') {
        setPanTool(false)
        setTool('fill')
      } else if (action === 'eyedropper') {
        setPanTool(false)
        setTool('eyedropper')
      } else if (action === 'undo') undo()
      else redo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [immersive, panTool, redo, setTool, undo])

  useEffect(() => {
    if (!dock && !immersive) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // 1) Topmost modal / color picker / model-switch confirm
      if (modalOpen()) return
      // 2) Open dock / sheet
      if (dock) {
        setDock(null)
        return
      }
      // 3) Exit immersive / native fullscreen → normal Studio
      if (immersive) {
        event.preventDefault()
        exitImmersive()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dock, exitImmersive, immersive])

  /** Models gallery a11y: initial focus, Tab trap, restore Models trigger on close. */
  useEffect(() => {
    const open = overlayPanels && dock === 'models'
    if (!open) return
    const node = modelsDialogRef.current
    if (!node) return

    // Model-switch / save / color modals keep ownership while they are open.
    if (!modalOpen()) {
      const done = Array.from(node.querySelectorAll('button')).find(
        (btn) => btn.textContent?.trim() === 'Done',
      )
      const selected = node.querySelector<HTMLElement>('button[aria-pressed="true"]')
      ;(done ?? selected ?? node).focus()
    }

    return () => {
      // Blocking dialogs own focus restoration while open.
      if (modalOpen()) return
      const previous = modelsTriggerRef.current
      modelsTriggerRef.current = null
      if (previous && document.contains(previous)) previous.focus()
    }
  }, [dock, overlayPanels])

  useEffect(() => {
    if (!(overlayPanels && dock === 'models')) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      // Confirm / save / color modals take precedence over the Models trap.
      if (modalOpen()) return
      const root = modelsDialogRef.current
      if (!root) return
      const nodes = focusableWithin(root)
      if (nodes.length === 0) return
      const first = nodes[0]!
      const last = nodes[nodes.length - 1]!
      const active = document.activeElement as HTMLElement | null
      if (event.shiftKey) {
        if (active === first || !root.contains(active)) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last || !root.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [dock, overlayPanels])

  // Brush sheet opens from the dock (phone/tablet) or More → Brush (desktop).
  const brushOverlay = dock === 'brush'
  // Settings is always a sheet/drawer (More menu) — never a permanent desktop column.
  const panelScrim =
    dock === 'settings' ||
    ((dock === 'materials' || dock === 'models') && overlayPanels)
  const betaNotice = editor.magicNotice
    ? { message: editor.magicNotice, dismiss: () => editor.setMagicNotice(null) }
    : editor.comingSoon
      ? { message: editor.comingSoon, dismiss: () => editor.setComingSoon(null) }
      : editor.studioNotice
        ? {
            message: editor.studioNotice,
            dismiss: () => {
              editor.setStudioNotice(null)
              // Offline banner is often a one-shot restore miss while the API is fine —
              // retry personal croquis underlay when dismissing.
              if (/working offline/i.test(editor.studioNotice ?? '')) {
                editor.reloadPersonalCroquisUnderlay()
              }
            },
          }
        : null

  const applyImmersiveTool = (next: ImmersiveTool) => {
    if (next === 'pan') {
      setPanTool(true)
      return
    }
    setPanTool(false)
    setTool(next)
  }

  const zoomStep = (dir: 1 | -1) => {
    const host = workspaceRef.current?.querySelector('[data-testid="drawing-canvas-host"]')
    const rect = host?.getBoundingClientRect()
    const box = {
      width: rect?.width || window.innerWidth,
      height: rect?.height || window.innerHeight,
    }
    const factor = dir > 0 ? 1.12 : 1 / 1.12
    setViewport(
      zoomAt(viewport, box, viewport.scale * factor, box.width / 2, box.height / 2),
    )
  }

  const modelsPanel = (
    <ModelLibraryPanel
      selected={editor.model}
      customPreviewUrl={editor.customUrl}
      onSelect={editor.setModel}
      onCustomFile={editor.onCustomFile}
      onCreateMyCroquis={editor.openCroquisWizard}
      onSelectPersonal={editor.requestPersonalCroquisPin}
      personalCroquisId={editor.personalCroquisId}
      variant={overlayPanels ? 'gallery' : 'sidebar'}
    />
  )

  return (
    <section
      ref={workspaceRef}
      className={`${styles.workspace} ${immersive ? styles.immersiveMode : ''}`}
      aria-label="Creator workspace"
      data-immersive={immersive ? 'true' : 'false'}
      data-native-fullscreen={nativeFullscreen ? 'true' : 'false'}
    >
      {!immersive ? (
        <WorkspaceHeader
          canUndo={editor.canUndo}
          canRedo={editor.canRedo}
          onUndo={editor.undo}
          onRedo={editor.redo}
          onMagic={editor.onMagic}
          magicEnabled={editor.magicEnabled}
          magicBusy={editor.magicBusy}
          magicPanelOpen={editor.magicOpen}
          canRecoverLastMagic={editor.magicCanRecover}
          onRecoverLastMagic={editor.recoverLastMagic}
          saveStatus={editor.saveStatus}
          saveStatusLabel={editor.saveStatusLabel}
          saveError={editor.saveError}
          onRetrySave={editor.retrySave}
          onSaveDesign={editor.beginSaveDesign}
          onOpenLibrary={onOpenLibrary}
          onOpenSettings={() => setDock('settings')}
        />
      ) : null}

      {betaNotice ? (
        <BetaNotice message={betaNotice.message} onDismiss={betaNotice.dismiss} />
      ) : null}

      {editor.magicDestinationOpen ? (
        <ConfirmDialog
          title="Magic"
          busy={editor.magicDestinationBusy}
          scrollable
          onEscape={editor.cancelMagicDestination}
          actions={[
            {
              label: 'Cancel',
              onClick: editor.cancelMagicDestination,
              variant: 'ghost',
            },
            {
              label: 'Fashion Magic',
              onClick: editor.chooseFashionMagic,
              variant: 'ghost',
            },
            {
              label: 'Try On Person',
              onClick: editor.chooseTryOnPerson,
              variant: 'primary',
            },
          ]}
        >
          <p>
            Fashion Magic polishes this sketch into an illustration. Try On Person shows your design
            on the original Create Model photo — concept preview only, not a fit guarantee.
          </p>
        </ConfirmDialog>
      ) : null}

      {editor.tryOnSexPromptOpen ? (
        <ConfirmDialog
          title="Male or female?"
          busy={editor.tryOnSexPromptBusy}
          onEscape={editor.cancelTryOnSexPrompt}
          actions={[
            {
              label: 'Cancel',
              onClick: editor.cancelTryOnSexPrompt,
              variant: 'ghost',
              disabled: editor.tryOnSexPromptBusy,
            },
            {
              label: 'Female',
              onClick: () => void editor.confirmTryOnSex('female'),
              variant: 'ghost',
              disabled: editor.tryOnSexPromptBusy,
            },
            {
              label: 'Male',
              onClick: () => void editor.confirmTryOnSex('male'),
              variant: 'primary',
              disabled: editor.tryOnSexPromptBusy,
            },
          ]}
        >
          <p>
            Tell FashionRise whether this Create Model photo is male or female. Try On Person uses
            that flag so pants and skirts are not confused.
          </p>
          {editor.tryOnSexPromptError ? (
            <p role="alert">{editor.tryOnSexPromptError}</p>
          ) : null}
        </ConfirmDialog>
      ) : null}

      {editor.fashnPrepOpen && editor.fashnPrep ? (
        <ConfirmDialog
          title={
            editor.fashnRealisticPieces?.length
              ? 'Accept realistic garment'
              : 'Review garment for Try On'
          }
          busy={editor.fashnPrepBusy || editor.fashnRealismBusy}
          scrollable
          onEscape={editor.cancelFashnPrep}
          actions={[
            {
              label: 'Cancel',
              onClick: editor.cancelFashnPrep,
              variant: 'ghost',
            },
            ...(editor.fashnRealisticPieces?.length
              ? [
                  {
                    label: 'Regenerate Garment',
                    onClick: () => {
                      void editor.generateFashnRealisticGarment()
                    },
                    variant: 'ghost' as const,
                    disabled:
                      editor.fashnPrep.quality_ok === false ||
                      editor.fashnPrep.openai_live_http === false,
                  },
                  {
                    label:
                      editor.fashnOwnerExperimentAllowed &&
                      editor.fashnMaxOwnerAllowed &&
                      editor.fashnExperimentProvider === 'fashn_max'
                        ? `Accept & Try On Max (${editor.fashnMaxMode})`
                        : 'Accept & Try On',
                    onClick: () => {
                      void editor.confirmFashnTryOn()
                    },
                    variant: 'primary' as const,
                    disabled:
                      !editor.fashnPrep.configured ||
                      !editor.fashnPrep.live_http ||
                      Boolean(
                        editor.fashnRealisticPieces?.some(
                          (p) => p.fidelity && p.fidelity.ok === false,
                        ),
                      ),
                  },
                ]
              : [
                  {
                    label: 'Generate realistic garment',
                    onClick: () => {
                      void editor.generateFashnRealisticGarment()
                    },
                    variant: 'primary' as const,
                    disabled:
                      editor.fashnPrep.quality_ok === false ||
                      editor.fashnPrep.openai_live_http === false ||
                      !editor.fashnPrep.configured,
                  },
                ]),
          ]}
        >
          <FashnGarmentReview
            prep={editor.fashnPrep}
            realisticPieces={editor.fashnRealisticPieces}
            realismBusy={editor.fashnRealismBusy}
            realismError={editor.fashnRealismError}
            detailsOpen={editor.fashnDetailsOpen}
            onToggleDetails={editor.toggleFashnDetails}
            experiment={
              editor.fashnOwnerExperimentAllowed
                ? {
                    ownerAllowed: true,
                    maxSelectable: Boolean(editor.fashnMaxOwnerAllowed),
                    maxUnavailableReason: editor.fashnMaxUnavailableReason,
                    provider: editor.fashnExperimentProvider,
                    onProviderChange: editor.setFashnExperimentProvider,
                    mode: editor.fashnMaxMode,
                    onModeChange: editor.setFashnMaxMode,
                    resolution: editor.fashnMaxResolution,
                    onResolutionChange: editor.setFashnMaxResolution,
                    prompt: editor.fashnMaxPrompt,
                    onPromptChange: editor.setFashnMaxPrompt,
                    promptOpen: editor.fashnMaxPromptOpen,
                    onTogglePrompt: () =>
                      editor.setFashnMaxPromptOpen(!editor.fashnMaxPromptOpen),
                    softBudgetCredits: editor.fashnMaxSoftBudgetCredits,
                    creditsBalanced: editor.fashnMaxCreditsBalanced,
                    creditsQuality: editor.fashnMaxCreditsQuality,
                    estimateBalancedCents: editor.fashnMaxEstimateBalancedCents,
                    estimateQualityCents: editor.fashnMaxEstimateQualityCents,
                    v16Category: editor.fashnV16Category,
                    onV16CategoryChange: editor.setFashnV16Category,
                    v16SegmentationFree: editor.fashnV16SegmentationFree,
                    onV16SegmentationFreeChange: editor.setFashnV16SegmentationFree,
                    v16Mode: editor.fashnV16Mode,
                    onV16ModeChange: editor.setFashnV16Mode,
                    v16Seed: editor.fashnV16Seed,
                    onV16SeedChange: editor.setFashnV16Seed,
                    acceptedOptions: editor.fashnAcceptedOptions.map((row) => ({
                      jobId: row.job_id,
                      label: `${(row.accepted_at || 'accepted').slice(0, 19)} · ${
                        row.piece_categories.join('+') || `${row.piece_count} pcs`
                      } · ${(row.piece_shas[0] || '').slice(0, 8) || 'sha?'}`,
                      pieceCount: row.piece_count,
                      categories: row.piece_categories,
                    })),
                    selectedAcceptedJobId: editor.fashnSelectedAcceptedJobId,
                    onSelectAcceptedJobId: editor.setFashnSelectedAcceptedJobId,
                    onLoadAcceptedJob: (jobId) => {
                      void editor.loadAcceptedFashnGarment(jobId)
                    },
                    acceptedLoadBusy: editor.fashnAcceptedLoadBusy,
                  }
                : null
            }
          />
        </ConfirmDialog>
      ) : null}

      <MagicLookPanel
        open={editor.magicOpen}
        phase={editor.magicPhase}
        result={editor.magicResult}
        lookObjectUrl={editor.magicLookUrl}
        sketchObjectUrl={editor.magicSketchUrl}
        originalPhotoUrl={editor.magicOriginalPhotoUrl}
        error={editor.magicError}
        statusHint={editor.magicStatusHint}
        canRecover={editor.magicCanRecover}
        resultMode={editor.magicResultMode}
        experimentVerdictBusy={editor.experimentVerdictBusy}
        onExperimentVerdict={
          editor.magicResult?.experimentMeta?.experiment
            ? (verdict) => {
                void editor.setExperimentVerdict(verdict)
              }
            : undefined
        }
        dual={
          editor.magicDualActive && editor.magicOperationId
            ? {
                operationId: editor.magicOperationId,
                viewSide: editor.magicDualViewSide,
                onViewSide: editor.setMagicDualViewSide,
                front: editor.magicFront,
                back: editor.magicBack,
                onRetrySide: editor.retryMagicSide,
                onDownloadSide: editor.downloadMagicSide,
              }
            : null
        }
        onClose={editor.closeMagicPanel}
        onCancel={editor.cancelMagicWait}
        onDownload={editor.downloadMagicLook}
        onRecover={editor.recoverLastMagic}
        onBackToSketch={editor.backToSketchFromMagic}
        savedToMyLooks={Boolean(savedLook)}
        publishedItemId={savedLook?.runwayItemId ?? null}
        justPublished={Boolean(
          justPublishedItemId && savedLook?.runwayItemId === justPublishedItemId,
        )}
        lookLookupFailed={lookLookupFailed}
        onRetryLookLookup={() => setLookLookupToken((n) => n + 1)}
        onPublish={savedLook ? publishSavedLook : undefined}
        onViewOnFashionRise={
          savedLook?.runwayItemId && onOpenFashionRise
            ? () => {
                const itemId = savedLook.runwayItemId
                if (!itemId) return
                editor.closeMagicPanel()
                onOpenFashionRise(itemId)
              }
            : undefined
        }
        onExploreFashionRise={
          onExploreFashionRise
            ? () => {
                editor.closeMagicPanel()
                onExploreFashionRise()
              }
            : undefined
        }
      />

      <div
        className={`${styles.mobileDock} ${!immersive ? styles.mobileDockVisible : ''}`}
        aria-label="Studio panels"
      >
        <button
          type="button"
          className={dock === 'models' ? styles.dockActive : styles.dockBtn}
          onClick={toggleModels}
        >
          <ModelsDockIcon size={15} />
          <span>Models</span>
        </button>
        <button
          type="button"
          className={dock === 'brush' ? styles.dockActive : styles.dockBtn}
          onClick={() => setDock(dock === 'brush' ? null : 'brush')}
          aria-label="Brush panel"
        >
          <BrushDockIcon size={15} />
          <span>Brush</span>
        </button>
        <button
          type="button"
          className={dock === 'materials' ? styles.dockActive : styles.dockBtn}
          onClick={() => setDock(dock === 'materials' ? null : 'materials')}
        >
          <MaterialsDockIcon size={15} />
          <span>Materials</span>
        </button>
      </div>

      {panelScrim ? (
        <button
          type="button"
          className={styles.panelScrim}
          aria-label="Close panel"
          onClick={closeDock}
        />
      ) : null}

      <div className={styles.body}>
        <div
          className={`${styles.modelsSlot} ${dock === 'models' ? styles.slotOpen : ''}`}
          data-testid="models-slot"
        >
          {overlayPanels && dock === 'models' ? (
            <div
              ref={modelsDialogRef}
              className={styles.modelsSheet}
              role="dialog"
              aria-modal="true"
              aria-label="Models gallery"
              data-dock-overlay="true"
              tabIndex={-1}
            >
              <div className={styles.sheetHead}>
                <strong>Models</strong>
                <button type="button" className={styles.sheetClose} onClick={closeDock}>
                  Done
                </button>
              </div>
              <div className={styles.sheetBody}>{modelsPanel}</div>
            </div>
          ) : (
            modelsPanel
          )}
        </div>

        <div className={styles.center}>
          {!immersive ? (
            <div className={styles.toolColumn}>
              <FloatingToolRail
                tool={editor.tool}
                canUndo={editor.canUndo}
                canRedo={editor.canRedo}
                onTool={editor.setTool}
                onUndo={editor.undo}
                onRedo={editor.redo}
                onClear={editor.clear}
                canClear={editor.strokes.length > 0 || editor.fills.length > 0}
                orientation={narrow ? 'horizontal' : 'vertical'}
                showCloseSmallGaps={editor.showCloseSmallGaps}
                closeSmallGapsArmed={editor.fillCloseSmallGaps}
                onCloseSmallGaps={editor.armCloseSmallGaps}
              />
              {editor.tool === 'draw' && editor.setBrushKind ? (
                <div className={styles.kindStripWrap}>
                  <BrushKindStrip
                    compact={narrow}
                    brushKind={editor.brushEngine?.brushKind ?? 'tapered'}
                    onBrushKind={editor.setBrushKind}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
          <div className={styles.canvasStage}>
            <DrawingWorkspace
              strokes={editor.strokes}
              fills={editor.fills}
              tool={editor.tool}
              brushColor={editor.color}
              brushSize={editor.brushSize}
              brushOpacity={editor.opacity}
              brushEngine={editor.brushEngine}
              fillStyle={editor.fillStyle}
              referenceUrl={editor.referenceUrl}
              referenceOpacity={editor.referenceOpacity}
              onStrokeComplete={editor.onStrokeComplete}
              onRectEraseComplete={editor.onRectEraseComplete}
              onFillComplete={editor.onFillComplete}
              onFillError={editor.onFillError}
              fillCloseSmallGaps={editor.fillCloseSmallGaps}
              onFillCloseSmallGapsConsumed={editor.onFillCloseSmallGapsConsumed}
              fillGapHint={editor.fillGapHint}
              onEyedropperSample={editor.onEyedropperSample}
              onBrushSize={editor.setBrushSizePx}
              immersive={immersive}
              panTool={panTool}
              viewport={immersive ? viewport : undefined}
              onViewportChange={immersive ? setViewport : undefined}
              frontBackEnabled={editor.frontBackEnabled}
              activeSide={editor.activeSide}
              rearAvailable={editor.rearAvailable}
              rearUnavailableReason={rearUnavailableReasonForModel(editor.model)}
              onSideChange={editor.changeActiveSide}
              onUnavailableFlip={(reason) => editor.publishStudioNotice(reason)}
              onEnterFullscreen={immersive ? undefined : () => void enterImmersive()}
            />
            {immersive ? (
              <ImmersiveToolbar
                tool={immersiveTool}
                canUndo={editor.canUndo}
                canRedo={editor.canRedo}
                brushSize={editor.brushSize}
                brushKind={editor.brushEngine?.brushKind ?? 'tapered'}
                zoomPercent={zoomPercent(viewport.scale)}
                nativeFullscreen={nativeFullscreen}
                onTool={applyImmersiveTool}
                onBrushKind={editor.setBrushKind}
                onUndo={editor.undo}
                onRedo={editor.redo}
                onZoomIn={() => zoomStep(1)}
                onZoomOut={() => zoomStep(-1)}
                onFitPage={() =>
                  setViewport(
                    fitPage({
                      width: workspaceRef.current?.clientWidth || window.innerWidth,
                      height: workspaceRef.current?.clientHeight || window.innerHeight,
                    }),
                  )
                }
                onFitWidth={() =>
                  setViewport(
                    fitWidth({
                      width: workspaceRef.current?.clientWidth || window.innerWidth,
                      height: workspaceRef.current?.clientHeight || window.innerHeight,
                    }),
                  )
                }
                onHundred={() =>
                  setViewport(
                    hundredPercent({
                      width: workspaceRef.current?.clientWidth || window.innerWidth,
                      height: workspaceRef.current?.clientHeight || window.innerHeight,
                    }),
                  )
                }
                onCenter={() =>
                  setViewport(
                    centerPan(viewport.scale, {
                      width: workspaceRef.current?.clientWidth || window.innerWidth,
                      height: workspaceRef.current?.clientHeight || window.innerHeight,
                    }),
                  )
                }
                onOpenMaterials={() => setDock(dock === 'materials' ? null : 'materials')}
                onOpenBrush={() => setDock(dock === 'brush' ? null : 'brush')}
                onOpenModels={toggleModels}
                onSave={editor.beginSaveDesign}
                onExit={exitImmersive}
                onClear={editor.clear}
                // V2-0005: never reuse autosave status ("Saved…") as the Save-design action label.
                saveLabel="Save design"
              />
            ) : null}
          </div>
          <div className={`${styles.materialsSlot} ${dock === 'materials' ? styles.slotOpen : ''}`}>
            {overlayPanels && dock === 'materials' ? (
              <>
                <div className={styles.sheetHead}>
                  <strong>Materials</strong>
                  <button type="button" className={styles.sheetClose} onClick={() => setDock(null)}>
                    Done
                  </button>
                </div>
                <div className={styles.sheetBody}>
                  <ColorAndMaterialsPanel
                    color={editor.color}
                    onColor={editor.setColor}
                    onColorHex={editor.setColorHex}
                    fillStyle={editor.fillStyle}
                    onFillStyle={editor.setFillStyle}
                    eyedropperActive={editor.tool === 'eyedropper'}
                    onToggleEyedropper={() =>
                      editor.setTool(editor.tool === 'eyedropper' ? 'draw' : 'eyedropper')
                    }
                    onNotice={editor.publishStudioNotice}
                  />
                </div>
              </>
            ) : (
              <ColorAndMaterialsPanel
                color={editor.color}
                onColor={editor.setColor}
                onColorHex={editor.setColorHex}
                fillStyle={editor.fillStyle}
                onFillStyle={editor.setFillStyle}
                eyedropperActive={editor.tool === 'eyedropper'}
                onToggleEyedropper={() =>
                  editor.setTool(editor.tool === 'eyedropper' ? 'draw' : 'eyedropper')
                }
                onNotice={editor.publishStudioNotice}
              />
            )}
          </div>
        </div>

        <div
          className={`${styles.settingsSlot} ${dock === 'settings' ? styles.slotOpen : ''}`}
          data-testid="settings-slot"
        >
          {dock === 'settings' ? (
            <>
              <div className={styles.sheetHead}>
                <strong>Settings</strong>
                <button type="button" className={styles.sheetClose} onClick={() => setDock(null)}>
                  Done
                </button>
              </div>
              <div className={styles.sheetBody}>
                <SettingsInspector
                  dimmed={editor.dimmed}
                  onToggleDim={() => editor.setDimmed((v) => !v)}
                />
              </div>
            </>
          ) : null}
        </div>
      </div>

      {brushOverlay ? (
        <div className={styles.brushOverlay}>
          <button
            type="button"
            className={styles.brushScrim}
            aria-label="Close brush panel"
            onClick={() => setDock(null)}
          />
          <div className={styles.brushSheet} role="dialog" aria-label="Brush settings sheet">
            <div className={styles.brushSheetHead}>
              <strong>Brush</strong>
              <button type="button" className={styles.brushClose} onClick={() => setDock(null)}>
                Done
              </button>
            </div>
            <BrushControls
              tool={editor.tool}
              brushSize={editor.brushSize}
              opacity={editor.opacity}
              brushColor={editor.color}
              brushEngine={editor.brushEngine}
              variant="flat"
              onBrushSize={editor.setBrushSizePx}
              onOpacity={editor.setBrushOpacity}
              onBrushColor={editor.setColor}
              onOpenMaterials={() => setDock('materials')}
              onBrushKind={editor.setBrushKind}
              onBrushEnginePatch={editor.patchBrushEngine}
            />
          </div>
        </div>
      ) : null}

      {editor.modelSwitchPrompt ? (
        <ConfirmDialog
          title="Change reference model?"
          actions={[
            { label: 'Cancel', onClick: editor.cancelModelSwitch, variant: 'ghost' },
            {
              label: 'Keep strokes',
              onClick: () => editor.confirmModelKeepStrokes(),
              variant: 'primary',
            },
            {
              label: 'Clear strokes',
              onClick: () => editor.confirmModelClearStrokes(),
              variant: 'danger',
            },
          ]}
        >
          <p>
            Your current sketch will stay on the canvas if you keep strokes. Clearing removes ink
            before switching to{' '}
            <strong>{modelLabel(editor.modelSwitchPrompt.next)}</strong>.
          </p>
        </ConfirmDialog>
      ) : null}

      {editor.personalPinPrompt ? (
        <ConfirmDialog
          title="Switch personal model?"
          actions={[
            { label: 'Cancel', onClick: editor.cancelPersonalPinSwitch, variant: 'ghost' },
            {
              label: 'Keep strokes',
              onClick: () => editor.confirmPersonalPinKeepStrokes(),
              variant: 'primary',
            },
            {
              label: 'Clear strokes',
              onClick: () => editor.confirmPersonalPinClearStrokes(),
              variant: 'danger',
            },
          ]}
        >
          <p>
            Your current sketch will stay on the canvas if you keep strokes. Clearing removes ink
            before switching to the selected My Model underlay. Front and Back artwork follow the
            same choice.
          </p>
        </ConfirmDialog>
      ) : null}

      {editor.draftConflict ? (
        <ConfirmDialog
          title="Draft recovery conflict"
          busy={editor.saveStatus === 'saving'}
          actions={[
            {
              label: 'Use cloud draft',
              onClick: editor.resolveConflictUseServer,
              variant: 'ghost',
            },
            {
              label: 'Keep this device',
              onClick: editor.resolveConflictKeepLocal,
              variant: 'primary',
            },
          ]}
        >
          <p>
            This device and your private cloud draft both have changes. Both copies are kept until
            you choose. Nothing is overwritten automatically.
          </p>
        </ConfirmDialog>
      ) : null}

      {editor.damagedCloud && editor.damagedCloudDialogOpen ? (
        <ConfirmDialog
          title="Damaged cloud draft"
          actions={[
            {
              label: 'Continue on this device only',
              onClick: editor.resolveDamagedCloudContinueLocal,
              variant: 'ghost',
            },
            ...(editor.damagedCloud.hasLocalRecovery || editor.hasBackInk || editor.strokes.length > 0
              ? [
                  {
                    label: 'Replace cloud with this device',
                    onClick: editor.resolveDamagedCloudReplaceCloud,
                    variant: 'danger' as const,
                  },
                ]
              : []),
          ]}
        >
          <p>
            Your private cloud Studio draft exists but could not be read safely. The original cloud
            row was left unchanged. Automatic sync is paused. Choose recovery deliberately — nothing
            is overwritten until you confirm.
          </p>
        </ConfirmDialog>
      ) : null}

      {editor.damagedCloud && !editor.damagedCloudDialogOpen ? (
        <div className={styles.damagedCloudBanner} role="alert">
          <p>
            Cloud draft recovery is still paused. The damaged private copy was not changed.
          </p>
          <button type="button" className={styles.damagedCloudBannerButton} onClick={editor.reopenDamagedCloudRecovery}>
            Review recovery options
          </button>
        </div>
      ) : null}

      {editor.saveDesignDialog &&
      !editor.draftConflict &&
      !editor.damagedCloudDialogOpen &&
      !editor.modelSwitchPrompt &&
      !editor.personalPinPrompt ? (
        <SaveDesignDialog
          defaultTitle={editor.saveDesignDialog.defaultTitle}
          saving={editor.saveDesignDialog.saving}
          error={editor.saveDesignDialog.error}
          customReferenceOmitted={editor.saveDesignDialog.customReferenceOmitted}
          onConfirm={(title) => void editor.confirmSaveDesign(title)}
          onCancel={editor.cancelSaveDesign}
        />
      ) : null}

      {editor.model === 'personal' && editor.personalUnavailable ? (
        <div className={styles.damagedCloudBanner} role="status">
          <p>
            This design&apos;s model couldn&apos;t load — your drawing is safe. If a friend shared
            this look, try again in a moment. Or switch to a Studio model below to keep editing.
          </p>
          <div className={styles.damagedCloudBannerActions}>
            <button
              type="button"
              className={styles.damagedCloudBannerButton}
              onClick={() => editor.reloadPersonalCroquisUnderlay()}
            >
              Try again
            </button>
            <button
              type="button"
              className={styles.damagedCloudBannerButton}
              onClick={() => editor.setModel('female-hand-hip')}
            >
              Use Studio model
            </button>
          </div>
        </div>
      ) : null}

      {isMyCroquisUiEnabled() && editor.croquisWizardOpen ? (
        <CreateModelWizard
          open
          entryPoint="studio"
          onClose={editor.closeCroquisWizard}
          onPinAccepted={(croquisId, version) =>
            editor.requestPersonalCroquisPin(croquisId, version)
          }
        />
      ) : null}
    </section>
  )
}
