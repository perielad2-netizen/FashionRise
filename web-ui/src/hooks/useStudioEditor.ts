import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DEFAULT_MODEL, type ModelChoice } from '@/assets/modelLibrary'
import { isStudioDualMagicEnabled } from '@/config/studioDualMagic'
import { isStudioFrontBackEnabled } from '@/config/studioFrontBack'
import {
  createEmptyDraftDocument,
  draftContentFingerprint,
  normalizeActiveSide,
  prepareKeepDeviceDocument,
  StudioDraftSerializeError,
  type SaveStatus,
  type StudioDraftDocument,
} from '@/lib/draftDocument'
import {
  activeArtwork,
  buildDocumentFromEditor,
  documentHasAnyInk,
  patchActiveSideInk,
  canOpenBackPaper,
  displaySideForModel,
  rearReferenceAvailable,
  referenceUrlForModelSide,
  sideStateFromDocument,
  visibleInkFromState,
  type EditorSideState,
} from '@/hooks/studioEditorSides'
import {
  commitKeepDeviceChoice,
  commitReplaceDamagedCloudDraft,
  commitUseCloudChoice,
  persistLocalRecovery,
  persistStudioDraft,
  restoreStudioDraft,
  type DamagedCloudDraft,
} from '@/lib/draftPersistence'
import { documentForCloud } from '@/services/designsApi'
import { isMagicUiEnabled } from '@/config/magicUi'
import {
  saveOrDownloadBlob,
  exportFilename,
  exportFrontBackSheetPng,
  exportSketchPng,
} from '@/lib/exportCanvas'
import { FabricAssetLoadError } from '@/lib/fabricAssetCache'
import {
  bindPersonalCroquisCacheToUser,
  clearPersonalCroquisCache,
  loadPersonalCroquisObjectUrl,
  underlayMatchesPin,
  type PersonalCroquisUnderlayIdentity,
} from '@/lib/personalCroquisCache'
import {
  fetchCroquisAssetBlob,
  getPersonalCroquis,
  getPersonalCroquisVersion,
  updatePersonalCroquisSex,
  type CroquisSex,
} from '@/services/personalCroquisApi'
import { buildTryOnDesignHints } from '@/lib/tryOnDesignHints'
import { checkPersistableFill, solidStyle, type FillOp, type FillStyle } from '@/lib/fills'
import { MAX_SNAPSHOT_FILLS } from '@/lib/savedDesign'
import { captureFabricSwatchForMagic } from '@/lib/fabricSwatchCapture'
import { captureGarmentArtworkForTryOn, captureSketchForMagic } from '@/lib/sketchCapture'
import {
  createSaveRequestId,
  defaultDesignTitle,
  snapshotFromDocument,
  validateDesignTitle,
  workingDocumentFromSnapshot,
  type SavedDesignRecord,
  type SavedDesignSnapshot,
} from '@/lib/savedDesign'
import { fetchSavedDesign, saveDesignSnapshot } from '@/services/savedDesignsApi'
import { ApiError } from '@/services/api/client'
import { getLook } from '@/services/looksApi'
import {
  acceptFashnGarmentRealism,
  enqueueFashnGarmentRealism,
  cancelAiJob,
  enqueuePersonalTryOn,
  enqueueSketchPolish,
  fetchAiJob,
  fetchJobImageBlob,
  fetchMagicOperationJobs,
  fetchPersonalTryOnPreflight,
  listAcceptedGarmentRealismJobs,
  prepareFashnGarmentReference,
  setTryOnExperimentVerdict,
  toApiContentFingerprint,
  type AcceptedGarmentRealismJob,
  type FashnGarmentPrepareResult,
  type FashnRealisticPiece,
  mapMagicOperationJobsBySide,
  type PersonalTryOnPreflight,
  type TryOnExperimentVerdict,
} from '@/services/ai/magicApi'
import {
  DualPolishUnavailableError,
  enqueueDualPolish,
} from '@/services/ai/magicDualPolish'
import { buildSharedGarmentSpec } from '@/services/ai/magicGarmentSpec'
import { settleMagicJobWithImage } from '@/services/ai/magicPipelineHelpers'
import {
  SMART_TRY_ON_FAILURE,
  SMART_TRY_ON_STATUS,
  SMART_TRY_ON_STOP_WAITING,
  isOpenAiTryOnEligibleForMaxFallback,
  smartTryOnTerminalFailureMessage,
  isOpenAiTryOnTerminalFailure,
  isSmartTryOnOperationId,
  newSmartOperationId,
} from '@/services/ai/smartTryOn'
import {
  ADULTS_ATTESTATION_REQUIRED,
  ensureAdultsAttestationForTryOn,
  isAdultsAttestationError,
} from '@/services/ai/ensureAdultsAttestation'
import {
  allocateMagicRetryIdempotencyKey,
  patchMagicOperationJob,
  persistMagicJobId,
  persistMagicOperation,
  readMagicJobId,
  readMagicOperation,
  resolveSmartTryOnRecoverJobId,
} from '@/services/ai/magicJobStore'
import { resolveDualMagicJobIds } from '@/services/ai/magicOperationRecovery'
import type { StudioPaperSide } from '@/lib/studioSideArtwork'
import { sideHasInk } from '@/lib/studioSideArtwork'
import { recoverMagicJob } from '@/services/ai/pollAiJob'
import {
  isMagicSafetyRefusal,
  toMagicLookResult,
  type MagicLookResult,
} from '@/services/ai/aiJobTypes'
import { StrokeHistory } from '@/lib/history'
import { eraseArtworkInRect, type PaperRect } from '@/lib/rectErase'
import {
  DEFAULT_BRUSH_ENGINE,
  defaultSizeForBrushKind,
  defaultsForBrushKind,
  type BrushEngineState,
  type BrushKind,
} from '@/lib/professionalBrushes'
import { validateReferenceImageFile } from '@/lib/referenceFile'
import {
  BRUSH_SIZE_DEFAULT_PX,
  BRUSH_SIZES,
  INK_SWATCHES,
  nearestBrushSizeId,
  resolveBrushSizePx,
  snapBrushSizePx,
  type BrushSizeId,
  type Stroke,
  type ToolKind,
} from '@/lib/strokes'
import { useAuth } from '@/services/auth/AuthProvider'
import type {
  MagicPhase,
  MagicResultMode,
  MagicSidePanelState,
} from '@/shell/components/MagicLookPanel'

const MAGIC_NOTICE = 'AI enhancement will be available in a later milestone.'
const FRONT_BACK_MAGIC_COMING_SOON = 'Front/Back Magic coming soon'

function emptyMagicSide(): MagicSidePanelState {
  return {
    phase: 'idle',
    result: null,
    lookObjectUrl: null,
    sketchObjectUrl: null,
    error: null,
    canRetry: false,
  }
}
const AUTOSAVE_MS = 1600
const CUSTOM_REF_BETA_NOTICE =
  'Custom reference images stay on this device for this session only. They are not saved to your account yet — re-select after refresh if needed.'

export { nearestBrushSizeId }

export type ModelSwitchPrompt = {
  next: ModelChoice
}

/** Keep/Clear when switching between distinct personal croquis pins with ink present. */
export type PersonalCroquisPinPrompt = {
  croquisId: string
  version: number
}

export type DraftConflictPrompt = {
  local: StudioDraftDocument
  server: StudioDraftDocument
  designId: string
}

export type DamagedCloudDraftPrompt = DamagedCloudDraft

export type SaveDesignDialogState = {
  defaultTitle: string
  saving: boolean
  error: string | null
  customReferenceOmitted: boolean
}

export type OpenDesignState =
  | { phase: 'loading'; designId: string }
  | { phase: 'confirm'; record: SavedDesignRecord }
  | { phase: 'unsynced'; record: SavedDesignRecord; message: string }
  | { phase: 'conflict'; record: SavedDesignRecord }
  | { phase: 'opening'; record: SavedDesignRecord }
  | { phase: 'error'; designId: string; record: SavedDesignRecord | null; message: string; canRetry: boolean }

type PendingSave = {
  saveRequestId: string
  snapshot: SavedDesignSnapshot
  sourceRevision: number | null
  uncertain: boolean
}

const EXPORT_FAILED =
  'PNG export failed. Your sketch is unchanged. Try again, or reload the page if it keeps failing.'
const EXPORT_NO_REFERENCE =
  'PNG exported without the reference image because it could not be loaded. Your ink is included.'
const OPEN_CUSTOM_REFERENCE_NOTE =
  ' Custom reference images are not saved with designs. Choose the image again if you need it.'

export function useStudioEditor() {
  const { user, logout, refreshUser, applyWalletSnapshot } = useAuth()
  const navigate = useNavigate()
  const historyFront = useRef(new StrokeHistory())
  const historyBack = useRef(new StrokeHistory())
  const frontBackEnabled = isStudioFrontBackEnabled()
  const dualMagicEnabled = isStudioDualMagicEnabled()
  /** Last committed document snapshot — never rebuild saves from uncommitted React state. */
  const authoritativeDocRef = useRef<StudioDraftDocument>(createEmptyDraftDocument())
  const designIdRef = useRef<string | null>(null)
  const syncedRevisionRef = useRef<number | null>(null)
  const syncedFingerprintRef = useRef<string | null>(null)
  const localPersistedFpRef = useRef<string | null>(null)
  const saveTimerRef = useRef<number | null>(null)
  const saveChainRef = useRef<Promise<void>>(Promise.resolve())
  const cloudDirtyRef = useRef(false)
  const bootedRef = useRef(false)
  const skipNextAutosaveRef = useRef(true)
  const scheduleCloudSaveRef = useRef<() => void>(() => {})
  /** Blocks automatic cloud writes until the operator resolves a conflict. */
  const conflictOpenRef = useRef(false)
  /** Prevents double-tap Keep/Use-cloud from racing two OCC saves. */
  const conflictResolveInFlightRef = useRef(false)
  /** Blocks automatic cloud writes while a damaged cloud draft awaits explicit recovery. */
  const damagedCloudBlockRef = useRef(false)
  /** Blocks automatic cloud writes while a saved design replaces the working-draft content. */
  const openingRef = useRef(false)
  const cloudInFlightRef = useRef(0)
  const pendingSaveRef = useRef<PendingSave | null>(null)
  const saveInFlightRef = useRef(false)
  const exportingRef = useRef(false)
  const openRequestRef = useRef(0)
  /**
   * Saved design the operator asked to open, blocked by a draft conflict.
   * After Keep-this-device / Use-cloud succeeds, resume open automatically so the
   * old working sketch is not left on the canvas.
   */
  const pendingOpenAfterConflictRef = useRef<SavedDesignRecord | null>(null)
  const performOpenRef = useRef<(record: SavedDesignRecord) => void>(() => {})

  const [activeSide, setActiveSide] = useState<StudioPaperSide>('front')
  const [frontStrokes, setFrontStrokes] = useState<Stroke[]>([])
  const [frontFills, setFrontFills] = useState<FillOp[]>([])
  const [backStrokes, setBackStrokes] = useState<Stroke[]>([])
  const [backFills, setBackFills] = useState<FillOp[]>([])
  const [tool, setTool] = useState<ToolKind>('draw')
  const [brushSizePx, setBrushSizePxState] = useState(BRUSH_SIZE_DEFAULT_PX)
  const [opacity, setOpacity] = useState(1)
  const [brushEngine, setBrushEngine] = useState<BrushEngineState>(DEFAULT_BRUSH_ENGINE)
  /** Independent size memory per brush kind so Ink stays fine after Charcoal. */
  const [, setSizeByKind] = useState<Record<BrushKind, number>>({
    tapered: defaultSizeForBrushKind('tapered'),
    charcoal: defaultSizeForBrushKind('charcoal'),
    airbrush: defaultSizeForBrushKind('airbrush'),
  })
  const [color, setColor] = useState<string>(INK_SWATCHES[0]!.color)
  const [fillStyle, setFillStyle] = useState<FillStyle>(() => solidStyle(INK_SWATCHES[0]!.color))
  const [model, setModelState] = useState<ModelChoice>(DEFAULT_MODEL)
  const [customUrl, setCustomUrl] = useState<string | null>(null)
  const [customKey, setCustomKey] = useState<string | null>(null)
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [personalCroquisId, setPersonalCroquisId] = useState<string | null>(null)
  const [personalCroquisVersion, setPersonalCroquisVersion] = useState<number | null>(null)
  const [personalObjectUrl, setPersonalObjectUrl] = useState<string | null>(null)
  const [personalUnderlayIdentity, setPersonalUnderlayIdentity] =
    useState<PersonalCroquisUnderlayIdentity | null>(null)
  const [personalUnavailable, setPersonalUnavailable] = useState(false)
  const personalLoadGenRef = useRef(0)
  /**
   * Bumped whenever applyDocument clears the personal underlay so the load effect
   * re-runs even when model + pin id/version are unchanged (open same My Croquis
   * design from My Designs). Without this, underlay stays blank after open.
   */
  const [personalUnderlayReloadToken, setPersonalUnderlayReloadToken] = useState(0)
  const [croquisWizardOpen, setCroquisWizardOpen] = useState(false)
  const [dimmed, setDimmed] = useState(false)
  const [magicNotice, setMagicNotice] = useState<string | null>(null)
  const [magicOpen, setMagicOpen] = useState(false)
  const [magicPhase, setMagicPhase] = useState<MagicPhase>('idle')
  const [magicResult, setMagicResult] = useState<MagicLookResult | null>(null)
  const [magicError, setMagicError] = useState<string | null>(null)
  const [magicLookUrl, setMagicLookUrl] = useState<string | null>(null)
  const [magicSketchUrl, setMagicSketchUrl] = useState<string | null>(null)
  /** Authenticated original croquis photo for Try On before/after compare. */
  const [magicOriginalPhotoUrl, setMagicOriginalPhotoUrl] = useState<string | null>(null)
  const [magicJobId, setMagicJobId] = useState<string | null>(null)
  const [magicResultMode, setMagicResultMode] = useState<MagicResultMode>('fashion')
  const [magicDestinationOpen, setMagicDestinationOpen] = useState(false)
  const [magicDestinationBusy, setMagicDestinationBusy] = useState(false)
  /** Ask male/female before Try On when the pinned My Model has no sex flag yet. */
  const [tryOnSexPromptOpen, setTryOnSexPromptOpen] = useState(false)
  const [tryOnSexPromptBusy, setTryOnSexPromptBusy] = useState(false)
  const [tryOnSexPromptError, setTryOnSexPromptError] = useState<string | null>(null)
  const [tryOnSexPendingProvider, setTryOnSexPendingProvider] = useState<'openai' | 'fashn'>(
    'openai',
  )
  const [magicTryOnNotice, setMagicTryOnNotice] = useState<string | null>(null)
  const [magicTryOnEstimateCents, setMagicTryOnEstimateCents] = useState<number | null>(null)
  const [magicFashnAvailable, setMagicFashnAvailable] = useState(false)
  /** #178 — owner-only destination entry for manual FASHN experiment (not normal users). */
  const [magicOwnerExperimentAvailable, setMagicOwnerExperimentAvailable] = useState(false)
  const [magicFashnEstimatePerCall, setMagicFashnEstimatePerCall] = useState<number | null>(null)
  const [magicFashnCombinedEstimateCents, setMagicFashnCombinedEstimateCents] = useState<
    number | null
  >(null)
  const [magicStatusHint, setMagicStatusHint] = useState<string | null>(null)
  const [fashnPrepOpen, setFashnPrepOpen] = useState(false)
  const [fashnPrepBusy, setFashnPrepBusy] = useState(false)
  const [fashnPrep, setFashnPrep] = useState<FashnGarmentPrepareResult | null>(null)
  const [fashnPrepGarmentDataUrl, setFashnPrepGarmentDataUrl] = useState<string | null>(null)
  const [fashnPrepCroquis, setFashnPrepCroquis] = useState<{
    croquisId: string
    croquisVersion: number
    sourceRevision: number
    contentFingerprint: string
  } | null>(null)
  const [fashnRealisticPieces, setFashnRealisticPieces] = useState<FashnRealisticPiece[] | null>(
    null,
  )
  const [fashnRealismJobId, setFashnRealismJobId] = useState<string | null>(null)
  const [fashnRealismBusy, setFashnRealismBusy] = useState(false)
  const [fashnRealismError, setFashnRealismError] = useState<string | null>(null)
  const [fashnDetailsOpen, setFashnDetailsOpen] = useState(false)
  /** #173/#177 owner experiment — allowlist unlocks UI; Max needs live-armed separately. */
  const [fashnOwnerExperimentAllowed, setFashnOwnerExperimentAllowed] = useState(false)
  const [fashnMaxOwnerAllowed, setFashnMaxOwnerAllowed] = useState(false)
  const [fashnMaxUnavailableReason, setFashnMaxUnavailableReason] = useState<string | null>(null)
  const [fashnExperimentProvider, setFashnExperimentProvider] = useState<'fashn' | 'fashn_max'>(
    'fashn',
  )
  const [fashnMaxMode, setFashnMaxMode] = useState<'balanced' | 'quality'>('balanced')
  const [fashnMaxResolution, setFashnMaxResolution] = useState<'1k' | '2k'>('1k')
  const [fashnMaxPrompt, setFashnMaxPrompt] = useState<string>('')
  const [fashnMaxPromptOpen, setFashnMaxPromptOpen] = useState(false)
  const [fashnMaxSoftBudgetCredits, setFashnMaxSoftBudgetCredits] = useState<number | null>(null)
  const [fashnMaxCreditsBalanced, setFashnMaxCreditsBalanced] = useState<number | null>(null)
  const [fashnMaxCreditsQuality, setFashnMaxCreditsQuality] = useState<number | null>(null)
  const [fashnMaxEstimateBalancedCents, setFashnMaxEstimateBalancedCents] = useState<number | null>(
    null,
  )
  const [fashnMaxEstimateQualityCents, setFashnMaxEstimateQualityCents] = useState<number | null>(
    null,
  )
  /** #176 owner v1.6 experiment knobs + accepted-garment reuse. */
  const [fashnV16Category, setFashnV16Category] = useState<'one-pieces' | 'auto'>('one-pieces')
  const [fashnV16SegmentationFree, setFashnV16SegmentationFree] = useState(true)
  const [fashnV16Mode, setFashnV16Mode] = useState<'balanced' | 'quality'>('balanced')
  const [fashnV16Seed, setFashnV16Seed] = useState(42)
  const [fashnAcceptedOptions, setFashnAcceptedOptions] = useState<AcceptedGarmentRealismJob[]>([])
  const [fashnSelectedAcceptedJobId, setFashnSelectedAcceptedJobId] = useState<string | null>(null)
  const [fashnAcceptedLoadBusy, setFashnAcceptedLoadBusy] = useState(false)
  const [experimentVerdictBusy, setExperimentVerdictBusy] = useState(false)
  const tryOnPreflightRef = useRef<PersonalTryOnPreflight | null>(null)
  const [magicDualActive, setMagicDualActive] = useState(false)
  const [magicOperationId, setMagicOperationId] = useState<string | null>(null)
  const [magicDualViewSide, setMagicDualViewSide] = useState<StudioPaperSide>('front')
  const [magicFront, setMagicFront] = useState<MagicSidePanelState>(emptyMagicSide)
  const [magicBack, setMagicBack] = useState<MagicSidePanelState>(emptyMagicSide)
  const magicAbortRef = useRef<AbortController | null>(null)
  const magicLookUrlRef = useRef<string | null>(null)
  const magicSketchUrlRef = useRef<string | null>(null)
  const magicOriginalPhotoUrlRef = useRef<string | null>(null)
  const magicSideLookUrlsRef = useRef<{ front: string | null; back: string | null }>({
    front: null,
    back: null,
  })
  const magicSideSketchUrlsRef = useRef<{ front: string | null; back: string | null }>({
    front: null,
    back: null,
  })
  const magicInFlightRef = useRef(false)
  const magicEnabled = isMagicUiEnabled()
  const magicBusy =
    magicPhase === 'capturing' || magicPhase === 'submitting' || magicPhase === 'polling'
  const [studioNotice, setStudioNotice] = useState<string | null>(null)
  const [comingSoon, setComingSoon] = useState<string | null>(null)

  const publishStudioNotice = useCallback((message: string) => {
    setMagicNotice(null)
    setComingSoon(null)
    setStudioNotice(message)
  }, [])
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('restoring')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [modelSwitchPrompt, setModelSwitchPrompt] = useState<ModelSwitchPrompt | null>(null)
  const [personalPinPrompt, setPersonalPinPrompt] = useState<PersonalCroquisPinPrompt | null>(null)
  const [draftConflict, setDraftConflict] = useState<DraftConflictPrompt | null>(null)
  const [damagedCloud, setDamagedCloud] = useState<DamagedCloudDraftPrompt | null>(null)
  const [damagedCloudDialogOpen, setDamagedCloudDialogOpen] = useState(false)
  const [ready, setReady] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [saveDesignDialog, setSaveDesignDialog] = useState<SaveDesignDialogState | null>(null)
  const [openDesign, setOpenDesign] = useState<OpenDesignState | null>(null)
  /** Bumped after each acknowledged Save as design so My Designs refetches. */
  const [libraryVersion, setLibraryVersion] = useState(0)

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl)
    }
  }, [blobUrl])

  useEffect(() => {
    bindPersonalCroquisCacheToUser(user?.id ?? null)
    // #177 — never reuse another account's Try On preflight / owner experiment gates.
    tryOnPreflightRef.current = null
    setFashnOwnerExperimentAllowed(false)
    setFashnMaxOwnerAllowed(false)
    setFashnMaxUnavailableReason(null)
    setFashnExperimentProvider('fashn')
    return () => {
      clearPersonalCroquisCache()
      setPersonalObjectUrl(null)
    }
  }, [user?.id])

  useEffect(() => {
    if (!user?.id || model !== 'personal' || !personalCroquisId || personalCroquisVersion == null) {
      personalLoadGenRef.current += 1
      setPersonalObjectUrl(null)
      setPersonalUnderlayIdentity(null)
      return
    }
    const gen = ++personalLoadGenRef.current
    const pinCroquisId = personalCroquisId
    const pinVersion = personalCroquisVersion
    const pinUserId = user.id
    let cancelled = false
    const ac = new AbortController()
    ;(async () => {
      try {
        const ver = await getPersonalCroquisVersion(pinCroquisId, pinVersion, ac.signal)
        if (cancelled || personalLoadGenRef.current !== gen) return
        const assetId = ver.generated_asset_id
        if (!assetId) {
          setPersonalObjectUrl(null)
          setPersonalUnderlayIdentity(null)
          setPersonalUnavailable(true)
          return
        }
        const identity = {
          userId: pinUserId,
          croquisId: pinCroquisId,
          version: pinVersion,
          assetId,
        }
        const url = await loadPersonalCroquisObjectUrl(identity, ac.signal)
        if (cancelled || personalLoadGenRef.current !== gen) return
        // Only publish when the pin is still exactly this identity.
        if (
          model !== 'personal' ||
          personalCroquisId !== pinCroquisId ||
          personalCroquisVersion !== pinVersion ||
          user?.id !== pinUserId
        ) {
          return
        }
        setPersonalUnderlayIdentity(identity)
        setPersonalObjectUrl(url)
        setPersonalUnavailable(false)
      } catch {
        if (cancelled || personalLoadGenRef.current !== gen) return
        setPersonalObjectUrl(null)
        setPersonalUnderlayIdentity(null)
        setPersonalUnavailable(true)
      }
    })()
    return () => {
      cancelled = true
      ac.abort()
    }
  }, [user?.id, model, personalCroquisId, personalCroquisVersion, personalUnderlayReloadToken])

  const activeHistory = useCallback(() => {
    return activeSide === 'back' ? historyBack.current : historyFront.current
  }, [activeSide])

  const syncHistoryFlags = useCallback(() => {
    const h = activeHistory()
    setCanUndo(h.canUndo())
    setCanRedo(h.canRedo())
  }, [activeHistory])

  const editorSideState = useCallback((): EditorSideState => {
    return {
      activeSide,
      frontStrokes,
      frontFills,
      backStrokes,
      backFills,
    }
  }, [activeSide, backFills, backStrokes, frontFills, frontStrokes])

  const strokes = activeSide === 'back' ? backStrokes : frontStrokes
  const fills = activeSide === 'back' ? backFills : frontFills

  const applyDocument = useCallback((doc: StudioDraftDocument, designId: string | null) => {
    authoritativeDocRef.current = doc
    designIdRef.current = designId
    historyFront.current = new StrokeHistory()
    historyBack.current = new StrokeHistory()
    const sides = sideStateFromDocument(doc)
    // V2-0034: personal drafts may store activeSide=back from an older session —
    // show Front without wiping preserved Back artwork bags.
    const viewSide = displaySideForModel(doc.model, sides.activeSide)
    // Avoid a spurious revision bump when React state mirrors an already-committed doc.
    skipNextAutosaveRef.current = true
    setActiveSide(viewSide)
    setFrontStrokes(sides.frontStrokes)
    setFrontFills(sides.frontFills)
    setBackStrokes(sides.backStrokes)
    setBackFills(sides.backFills)
    // Coerce persisted view preference for personal without dropping Back bags.
    if (viewSide !== sides.activeSide) {
      authoritativeDocRef.current = { ...doc, activeSide: viewSide }
    }
    setModelState(doc.model)
    setCustomUrl(doc.customReferenceUrl)
    setCustomKey(doc.customReferenceKey)
    setPersonalCroquisId(doc.personalCroquisId ?? null)
    setPersonalCroquisVersion(doc.personalCroquisVersion ?? null)
    // Invalidate any in-flight underlay and force the load effect to re-fetch even
    // when the opened design reuses the same personal croquis pin (deps unchanged).
    personalLoadGenRef.current += 1
    setPersonalObjectUrl(null)
    setPersonalUnderlayIdentity(null)
    setPersonalUnavailable(false)
    setPersonalUnderlayReloadToken((n) => n + 1)
    setBrushSizePxState(resolveBrushSizePx(doc.brush))
    setOpacity(doc.brush.opacity)
    setBrushEngine({
      ...DEFAULT_BRUSH_ENGINE,
      ...(doc.brush.brushKind ? { brushKind: doc.brush.brushKind } : {}),
      ...(doc.brush.logicalLayer ? { logicalLayer: doc.brush.logicalLayer } : {}),
      ...(doc.brush.blendMode ? { blendMode: doc.brush.blendMode } : {}),
      ...(typeof doc.brush.flow === 'number' ? { flow: doc.brush.flow } : {}),
      ...(typeof doc.brush.softness === 'number' ? { softness: doc.brush.softness } : {}),
      ...(typeof doc.brush.textureIntensity === 'number'
        ? { textureIntensity: doc.brush.textureIntensity }
        : {}),
      ...(typeof doc.brush.garmentMask === 'boolean'
        ? { garmentMask: doc.brush.garmentMask }
        : {}),
    })
    setColor(doc.brush.color)
    setFillStyle(solidStyle(doc.brush.color))
    setDimmed(doc.dimmed)
    setCanUndo(false)
    setCanRedo(false)
    setBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
  }, [])

  const flushCloudSave = useCallback(async () => {
    if (!user?.id || !bootedRef.current) return
    if (conflictOpenRef.current || damagedCloudBlockRef.current) return
    const doc = authoritativeDocRef.current
    const fingerprint = draftContentFingerprint(documentForCloud(doc))
    cloudDirtyRef.current = false

    const run = async () => {
      // A save queued behind an in-flight request must not run after that
      // request opens a conflict. Check at execution time, before any API call.
      if (conflictOpenRef.current || damagedCloudBlockRef.current || openingRef.current) {
        return
      }
      setSaveStatus((prev) => (prev === 'pending' ? 'pending' : 'saving'))
      setSaveError(null)
      cloudInFlightRef.current += 1
      let result: Awaited<ReturnType<typeof persistStudioDraft>>
      try {
        result = await persistStudioDraft({
          userId: user.id,
          designId: designIdRef.current,
          document: doc,
          fingerprint,
          lastSyncedFingerprint: syncedFingerprintRef.current,
          expectedRevision: syncedRevisionRef.current,
          skipLocalWrite: localPersistedFpRef.current === draftContentFingerprint(doc),
        })
      } finally {
        cloudInFlightRef.current -= 1
      }

      // A newer edit may have landed while this request was in flight.
      const stillCurrent =
        draftContentFingerprint(authoritativeDocRef.current) === draftContentFingerprint(doc)

      if (result.ok) {
        designIdRef.current = result.designId
        // Record what the server acknowledged for this request's document (even if stale).
        syncedRevisionRef.current = result.syncedRevision
        syncedFingerprintRef.current = result.fingerprint
        // clearBackIntent is session-only metadata — drop after a successful ACK so
        // later autosaves do not keep replaying the transient clear flag.
        if (stillCurrent && authoritativeDocRef.current.clearBackIntent) {
          const { clearBackIntent: _ackIntent, ...acked } = authoritativeDocRef.current
          authoritativeDocRef.current = acked
        }
        if (stillCurrent && !cloudDirtyRef.current) {
          setSaveStatus('saved')
          setSaveError(null)
        } else {
          // Newer local edits remain; keep honest status and schedule their cloud save.
          if (localPersistedFpRef.current === draftContentFingerprint(authoritativeDocRef.current)) {
            setSaveStatus('local-only')
          } else {
            setSaveStatus('pending')
          }
          if (!stillCurrent || cloudDirtyRef.current) {
            scheduleCloudSaveRef.current()
          }
        }
        return
      }

      if (result.conflict) {
        const serverFp = draftContentFingerprint(documentForCloud(result.conflict.server))
        const localFp = draftContentFingerprint(documentForCloud(result.conflict.local))
        const authFp = draftContentFingerprint(documentForCloud(authoritativeDocRef.current))
        // Single-session recovery: same-content ACK, or a stale in-flight save whose
        // 409 payload already matches the newer authoritative local (e.g. draw→undo).
        // Genuine multi-tab divergence (server ≠ local and server ≠ auth) still conflicts.
        if (serverFp === localFp || serverFp === authFp) {
          designIdRef.current = result.conflict.designId
          syncedRevisionRef.current = result.conflict.server.clientRevision
          syncedFingerprintRef.current = serverFp
          if (authoritativeDocRef.current.clearBackIntent && serverFp === authFp) {
            const { clearBackIntent: _ackIntent, ...acked } = authoritativeDocRef.current
            authoritativeDocRef.current = acked
          }
          if (authFp === serverFp && !cloudDirtyRef.current) {
            setSaveStatus('saved')
            setSaveError(null)
          } else {
            setSaveStatus('pending')
            scheduleCloudSaveRef.current()
          }
          return
        }
        conflictOpenRef.current = true
        setDraftConflict(result.conflict)
        setSaveError(result.error)
        setSaveStatus(result.localPersisted ? 'local-only' : 'error')
        return
      }

      setSaveError(result.error)
      if (result.localPersisted && stillCurrent) {
        setSaveStatus('local-only')
      } else if (!stillCurrent) {
        setSaveStatus('pending')
      } else {
        setSaveStatus('error')
      }
    }

    saveChainRef.current = saveChainRef.current.then(run, run)
    await saveChainRef.current
  }, [user?.id])

  const scheduleCloudSave = useCallback(() => {
    if (!bootedRef.current || !user?.id) return
    if (conflictOpenRef.current || damagedCloudBlockRef.current || openingRef.current) return
    cloudDirtyRef.current = true
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
    saveTimerRef.current = window.setTimeout(() => {
      void flushCloudSave()
    }, AUTOSAVE_MS)
  }, [flushCloudSave, user?.id])

  scheduleCloudSaveRef.current = scheduleCloudSave

  /**
   * Commit an authoritative document snapshot: update the ref first, mirror to React,
   * durable local write, then debounce the API save from the ref only.
   */
  const commitDocument = useCallback(
    async (doc: StudioDraftDocument, options?: { syncCloudImmediately?: boolean }) => {
      authoritativeDocRef.current = doc
      if (!user?.id || !bootedRef.current) return

      setSaveStatus('pending')
      setSaveError(null)
      const local = await persistLocalRecovery({
        userId: user.id,
        designId: designIdRef.current,
        document: doc,
        syncedRevision: syncedRevisionRef.current,
      })
      if (!local.ok) {
        setSaveError(local.error)
        setSaveStatus('error')
      } else {
        localPersistedFpRef.current = draftContentFingerprint(doc)
        setSaveStatus('local-only')
      }

      if (options?.syncCloudImmediately) {
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
        await flushCloudSave()
      } else {
        scheduleCloudSave()
      }
    },
    [flushCloudSave, scheduleCloudSave, user?.id],
  )

  const commitFromEditor = useCallback(
    (patch: {
      frontStrokes?: Stroke[]
      frontFills?: FillOp[]
      backStrokes?: Stroke[]
      backFills?: FillOp[]
      activeSide?: StudioPaperSide
      model?: ModelChoice
      customReferenceUrl?: string | null
      customReferenceKey?: string | null
      personalCroquisId?: string | null
      personalCroquisVersion?: number | null
      sizeId?: BrushSizeId
      sizePx?: number
      opacity?: number
      color?: string
      dimmed?: boolean
      clearBackIntent?: boolean
    }) => {
      const prev = authoritativeDocRef.current
      const sizePx =
        typeof patch.sizePx === 'number'
          ? snapBrushSizePx(patch.sizePx)
          : patch.sizeId
            ? BRUSH_SIZES[patch.sizeId]
            : resolveBrushSizePx(prev.brush)
      const state: EditorSideState = {
        activeSide: patch.activeSide ?? activeSide,
        frontStrokes: patch.frontStrokes ?? frontStrokes,
        frontFills: patch.frontFills ?? frontFills,
        backStrokes: patch.backStrokes ?? backStrokes,
        backFills: patch.backFills ?? backFills,
      }
      const next = buildDocumentFromEditor({
        prev,
        state,
        model: patch.model ?? prev.model,
        customReferenceUrl:
          patch.customReferenceUrl !== undefined ? patch.customReferenceUrl : prev.customReferenceUrl,
        customReferenceKey:
          patch.customReferenceKey !== undefined ? patch.customReferenceKey : prev.customReferenceKey,
        personalCroquisId:
          patch.personalCroquisId !== undefined
            ? patch.personalCroquisId
            : (prev.personalCroquisId ?? null),
        personalCroquisVersion:
          patch.personalCroquisVersion !== undefined
            ? patch.personalCroquisVersion
            : (prev.personalCroquisVersion ?? null),
        sizeId: nearestBrushSizeId(sizePx),
        sizePx,
        opacity: patch.opacity ?? prev.brush.opacity,
        color: patch.color ?? prev.brush.color,
        dimmed: patch.dimmed ?? prev.dimmed,
        clearBackIntent: patch.clearBackIntent,
      })
      void commitDocument(next)
      return next
    },
    [activeSide, backFills, backStrokes, commitDocument, frontFills, frontStrokes],
  )

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    ;(async () => {
      setSaveStatus('restoring')
      try {
        const restored = await restoreStudioDraft(user.id)
        if (cancelled) return

        // Authoritative ref BEFORE React state — any immediate flush uses this snapshot.
        authoritativeDocRef.current = restored.conflict
          ? restored.conflict.local
          : restored.document
        designIdRef.current = restored.designId
        syncedRevisionRef.current = restored.syncedRevision
        let frontBackSerializeBlocked = false
        if (restored.syncedRevision != null && !restored.conflict) {
          // Fingerprint is best-effort: V2 drafts must not throw the boot UI into a
          // permanent "Restoring draft…" state when Front/Back is compiled off (#136).
          try {
            syncedFingerprintRef.current = draftContentFingerprint(
              documentForCloud(restored.document),
            )
          } catch (err) {
            syncedFingerprintRef.current = null
            if (err instanceof StudioDraftSerializeError) {
              frontBackSerializeBlocked = true
              publishStudioNotice(
                'This design uses Front/Back. Studio Front/Back is currently unavailable — your draft was kept and was not overwritten.',
              )
            } else {
              throw err
            }
          }
        }

        if (restored.damagedCloud || restored.blockAutomaticCloudWrites) {
          damagedCloudBlockRef.current = true
          setDamagedCloud(restored.damagedCloud)
          setDamagedCloudDialogOpen(Boolean(restored.damagedCloud))
          applyDocument(restored.document, restored.designId)
          setSaveStatus(restored.damagedCloud?.hasLocalRecovery ? 'local-only' : 'idle')
        } else if (restored.conflict) {
          conflictOpenRef.current = true
          setDraftConflict(restored.conflict)
          applyDocument(restored.conflict.local, restored.conflict.designId)
          setSaveStatus('local-only')
        } else if (frontBackSerializeBlocked) {
          // Keep V2 document on canvas; block automatic cloud writes until Front/Back is on.
          damagedCloudBlockRef.current = true
          applyDocument(restored.document, restored.designId)
          setSaveStatus('local-only')
        } else {
          damagedCloudBlockRef.current = false
          setDamagedCloud(null)
          setDamagedCloudDialogOpen(false)
          applyDocument(restored.document, restored.designId)
          setSaveStatus(restored.designId ? 'saved' : 'idle')
        }
        if (restored.notice) publishStudioNotice(restored.notice)

        bootedRef.current = true
        setReady(true)

        const needsSync =
          restored.conflict === null &&
          !restored.blockAutomaticCloudWrites &&
          !restored.damagedCloud &&
          !frontBackSerializeBlocked &&
          (restored.designId === null
            ? documentHasAnyInk(restored.document)
            : restored.notice?.includes('Syncing') === true)
        if (needsSync) {
          void flushCloudSave()
        }
      } catch (err) {
        if (cancelled) return
        // Non-destructive: leave IndexedDB/cloud drafts untouched; exit restoring.
        bootedRef.current = true
        setReady(true)
        setSaveStatus('error')
        damagedCloudBlockRef.current = true
        const detail =
          err instanceof StudioDraftSerializeError
            ? 'Front/Back draft could not be prepared for sync while Front/Back is disabled. Your saved work was not overwritten.'
            : 'Could not finish restoring your draft. Your saved work was not overwritten — try refreshing after Studio features are restored.'
        publishStudioNotice(detail)
      }
    })()
    return () => {
      cancelled = true
    }
    // Intentionally boot once per user session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  // Mirror React brush/model edits into the authoritative snapshot after the boot skip.
  useEffect(() => {
    if (!ready) return
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false
      return
    }
    const prev = authoritativeDocRef.current
    const next = buildDocumentFromEditor({
      prev,
      state: editorSideState(),
      model,
      customReferenceUrl: customUrl,
      customReferenceKey: customKey,
      personalCroquisId,
      personalCroquisVersion,
      sizeId: nearestBrushSizeId(brushSizePx),
      sizePx: brushSizePx,
      opacity,
      color,
      dimmed,
      brushKind: brushEngine.brushKind,
      logicalLayer: brushEngine.logicalLayer,
      blendMode: brushEngine.blendMode,
      flow: brushEngine.flow,
      softness: brushEngine.softness,
      textureIntensity: brushEngine.textureIntensity,
      garmentMask: brushEngine.garmentMask,
    })
    if (draftContentFingerprint(prev) === draftContentFingerprint(next)) return
    void commitDocument(next)
  }, [
    frontStrokes,
    frontFills,
    backStrokes,
    backFills,
    activeSide,
    model,
    customUrl,
    customKey,
    personalCroquisId,
    personalCroquisVersion,
    brushSizePx,
    opacity,
    brushEngine,
    color,
    dimmed,
    ready,
    commitDocument,
    editorSideState,
  ])

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
    }
  }, [])

  const brushSize = brushSizePx
  const sizeId = nearestBrushSizeId(brushSizePx)

  // Canvas Flip only when Back paper is allowed (V2-0034: personal excluded).
  const rearAvailable = canOpenBackPaper(model)
  const personalUnderlayMatchesPin = useMemo(() => {
    if (model !== 'personal' || !personalObjectUrl) return false
    return underlayMatchesPin(personalUnderlayIdentity, {
      userId: user?.id,
      croquisId: personalCroquisId,
      version: personalCroquisVersion,
    })
  }, [
    model,
    personalObjectUrl,
    personalUnderlayIdentity,
    personalCroquisId,
    personalCroquisVersion,
    user?.id,
  ])

  const referenceUrl = useMemo(() => {
    const personalUrl = personalUnderlayMatchesPin ? personalObjectUrl : null
    return referenceUrlForModelSide(model, activeSide, blobUrl ?? customUrl, personalUrl)
  }, [model, customUrl, blobUrl, activeSide, personalObjectUrl, personalUnderlayMatchesPin])

  const referenceOpacity = dimmed ? 0.4 : 1

  const artwork = useCallback(() => activeArtwork(editorSideState()), [editorSideState])

  const [fillCloseSmallGaps, setFillCloseSmallGaps] = useState(false)
  const [fillGapHint, setFillGapHint] = useState<{ x: number; y: number } | null>(null)
  const [showCloseSmallGaps, setShowCloseSmallGaps] = useState(false)

  const clearFillGapUi = useCallback(() => {
    setFillGapHint(null)
    setShowCloseSmallGaps(false)
    setFillCloseSmallGaps(false)
  }, [])

  const onStrokeComplete = useCallback(
    (stroke: Stroke) => {
      activeHistory().push(artwork())
      const state = editorSideState()
      const ink = visibleInkFromState(state)
      const nextStrokes = [...ink.strokes, stroke]
      const patch = patchActiveSideInk(state, nextStrokes, ink.fills)
      if (patch.activeSide === 'back') {
        setBackStrokes(patch.backStrokes)
        setBackFills(patch.backFills)
      } else {
        setFrontStrokes(patch.frontStrokes)
        setFrontFills(patch.frontFills)
      }
      syncHistoryFlags()
      commitFromEditor({
        frontStrokes: patch.frontStrokes,
        frontFills: patch.frontFills,
        backStrokes: patch.backStrokes,
        backFills: patch.backFills,
        activeSide: patch.activeSide,
      })
      // Stale gap markers / armed Gaps must not survive new draw or erase ink.
      clearFillGapUi()
    },
    [activeHistory, artwork, clearFillGapUi, commitFromEditor, editorSideState, syncHistoryFlags],
  )

  /** V2-0030 — erase ink inside a design-space rectangle on the active paper side. */
  const onRectEraseComplete = useCallback(
    (rect: PaperRect) => {
      const state = editorSideState()
      const ink = visibleInkFromState(state)
      const next = eraseArtworkInRect(ink, rect, {
        logicalLayer: brushEngine.logicalLayer,
        includeStrokeWidth: true,
      })
      if (!next.changed) return
      activeHistory().push(artwork())
      const patch = patchActiveSideInk(state, next.strokes, next.fills)
      if (patch.activeSide === 'back') {
        setBackStrokes(patch.backStrokes)
        setBackFills(patch.backFills)
      } else {
        setFrontStrokes(patch.frontStrokes)
        setFrontFills(patch.frontFills)
      }
      syncHistoryFlags()
      commitFromEditor({
        frontStrokes: patch.frontStrokes,
        frontFills: patch.frontFills,
        backStrokes: patch.backStrokes,
        backFills: patch.backFills,
        activeSide: patch.activeSide,
      })
      clearFillGapUi()
    },
    [
      activeHistory,
      artwork,
      brushEngine.logicalLayer,
      clearFillGapUi,
      commitFromEditor,
      editorSideState,
      syncHistoryFlags,
    ],
  )

  const onFillComplete = useCallback(
    (fill: FillOp) => {
      // Keep saved designs recoverable: refuse fills past the snapshot limit.
      const visibleFills = visibleInkFromState(editorSideState()).fills
      if (visibleFills.length >= MAX_SNAPSHOT_FILLS) {
        publishStudioNotice(
          `This design already has ${MAX_SNAPSHOT_FILLS} fills (the save limit). Undo some fills before adding more.`,
        )
        return
      }
      // Stamp stroke-list length so earlier erasers cannot punch this new fill.
      const stateForStamp = editorSideState()
      const inkForStamp = visibleInkFromState(stateForStamp)
      const stamped: FillOp = {
        ...fill,
        eraseAfterStrokeIndex: inkForStamp.strokes.length,
      }
      // Contours must satisfy persisted-fill bounds before any state/save write.
      const persistable = checkPersistableFill(stamped)
      if (!persistable.ok) {
        publishStudioNotice(persistable.message)
        return
      }
      activeHistory().push(artwork())
      const state = editorSideState()
      const ink = visibleInkFromState(state)
      const nextFills = [...ink.fills, persistable.fill]
      const patch = patchActiveSideInk(state, ink.strokes, nextFills)
      if (patch.activeSide === 'back') {
        setBackStrokes(patch.backStrokes)
        setBackFills(patch.backFills)
      } else {
        setFrontStrokes(patch.frontStrokes)
        setFrontFills(patch.frontFills)
      }
      syncHistoryFlags()
      commitFromEditor({
        frontStrokes: patch.frontStrokes,
        frontFills: patch.frontFills,
        backStrokes: patch.backStrokes,
        backFills: patch.backFills,
      })
      setFillGapHint(null)
      setShowCloseSmallGaps(false)
      setFillCloseSmallGaps(false)
      // No success toast — fill result is visible on canvas; Undo stays in the toolbar.
    },
    [activeHistory, artwork, commitFromEditor, editorSideState, syncHistoryFlags],
  )

  const onFillError = useCallback(
    (
      message: string,
      detail?: {
        reason: string
        gapHint?: { x: number; y: number }
        suggestCloseGaps?: boolean
      },
    ) => {
      publishStudioNotice(message)
      if (detail?.gapHint) setFillGapHint(detail.gapHint)
      else setFillGapHint(null)
      if (detail?.reason === 'open_outline') {
        setShowCloseSmallGaps(true)
        if (detail.suggestCloseGaps) setFillCloseSmallGaps(false)
      }
    },
    [publishStudioNotice],
  )

  const armCloseSmallGaps = useCallback(() => {
    setFillCloseSmallGaps(true)
    setTool('fill')
    publishStudioNotice('Close small gaps armed — tap Fill inside the outline.')
  }, [publishStudioNotice])

  const onFillCloseSmallGapsConsumed = useCallback(() => {
    setFillCloseSmallGaps(false)
  }, [])

  const onEyedropperSample = useCallback(
    (sampled: string) => {
      setColor(sampled)
      setFillStyle(solidStyle(sampled))
      setTool('draw')
      publishStudioNotice(`Color set to ${sampled}`)
    },
    [publishStudioNotice],
  )

  /**
   * Undo/Redo that empties previously present Back ink is an intentional clear —
   * must stamp clearBackIntent so OCC does not 409 as a false multi-device conflict.
   */
  const backClearIntentForPatch = useCallback(
    (before: EditorSideState, after: EditorSideState): boolean => {
      if (!frontBackEnabled) return false
      const hadBack = sideHasInk({ strokes: before.backStrokes, fills: before.backFills })
      const hasBack = sideHasInk({ strokes: after.backStrokes, fills: after.backFills })
      return hadBack && !hasBack
    },
    [frontBackEnabled],
  )

  const undo = useCallback(() => {
    const prev = activeHistory().undo(artwork())
    if (!prev) return
    const state = editorSideState()
    const patch = patchActiveSideInk(state, prev.strokes, prev.fills)
    const clearBackIntent = backClearIntentForPatch(state, {
      ...state,
      frontStrokes: patch.frontStrokes,
      frontFills: patch.frontFills,
      backStrokes: patch.backStrokes,
      backFills: patch.backFills,
    })
    if (patch.activeSide === 'back') {
      setBackStrokes(patch.backStrokes)
      setBackFills(patch.backFills)
    } else {
      setFrontStrokes(patch.frontStrokes)
      setFrontFills(patch.frontFills)
    }
    syncHistoryFlags()
    commitFromEditor({
      frontStrokes: patch.frontStrokes,
      frontFills: patch.frontFills,
      backStrokes: patch.backStrokes,
      backFills: patch.backFills,
      clearBackIntent,
    })
    clearFillGapUi()
  }, [
    activeHistory,
    artwork,
    backClearIntentForPatch,
    clearFillGapUi,
    commitFromEditor,
    editorSideState,
    syncHistoryFlags,
  ])

  const redo = useCallback(() => {
    const next = activeHistory().redo(artwork())
    if (!next) return
    const state = editorSideState()
    const patch = patchActiveSideInk(state, next.strokes, next.fills)
    const clearBackIntent = backClearIntentForPatch(state, {
      ...state,
      frontStrokes: patch.frontStrokes,
      frontFills: patch.frontFills,
      backStrokes: patch.backStrokes,
      backFills: patch.backFills,
    })
    if (patch.activeSide === 'back') {
      setBackStrokes(patch.backStrokes)
      setBackFills(patch.backFills)
    } else {
      setFrontStrokes(patch.frontStrokes)
      setFrontFills(patch.frontFills)
    }
    syncHistoryFlags()
    commitFromEditor({
      frontStrokes: patch.frontStrokes,
      frontFills: patch.frontFills,
      backStrokes: patch.backStrokes,
      backFills: patch.backFills,
      clearBackIntent,
    })
    clearFillGapUi()
  }, [
    activeHistory,
    artwork,
    backClearIntentForPatch,
    clearFillGapUi,
    commitFromEditor,
    editorSideState,
    syncHistoryFlags,
  ])

  const clear = useCallback(() => {
    const ink = visibleInkFromState(editorSideState())
    if (ink.strokes.length === 0 && ink.fills.length === 0) return
    activeHistory().push(artwork())
    const state = editorSideState()
    const clearBackIntent =
      frontBackEnabled && state.activeSide === 'back' && sideHasInk({ strokes: backStrokes, fills: backFills })
    if (state.activeSide === 'back') {
      setBackStrokes([])
      setBackFills([])
    } else {
      setFrontStrokes([])
      setFrontFills([])
    }
    syncHistoryFlags()
    commitFromEditor({
      frontStrokes: state.activeSide === 'front' ? [] : frontStrokes,
      frontFills: state.activeSide === 'front' ? [] : frontFills,
      backStrokes: state.activeSide === 'back' ? [] : backStrokes,
      backFills: state.activeSide === 'back' ? [] : backFills,
      clearBackIntent,
    })
  }, [
    activeHistory,
    artwork,
    backFills,
    backStrokes,
    commitFromEditor,
    editorSideState,
    frontBackEnabled,
    frontFills,
    frontStrokes,
    syncHistoryFlags,
  ])

  const designHasInk = useCallback(() => {
    const doc = authoritativeDocRef.current
    return documentHasAnyInk(doc)
  }, [])

  const commitModelChange = useCallback(
    (next: ModelChoice, clearStrokes: boolean) => {
      const leavingPersonal = next !== 'personal'
      const pinId = leavingPersonal ? null : personalCroquisId
      const pinVer = leavingPersonal ? null : personalCroquisVersion
      // Mirror effect watches model + pin state — skip the echo commit so this
      // model change remains a single revision bump.
      skipNextAutosaveRef.current = true
      if (leavingPersonal) {
        personalLoadGenRef.current += 1
        setPersonalCroquisId(null)
        setPersonalCroquisVersion(null)
        setPersonalObjectUrl(null)
        setPersonalUnderlayIdentity(null)
        setPersonalUnavailable(false)
      }
      if (clearStrokes && designHasInk()) {
        historyFront.current.push(artwork())
        historyBack.current.push(artwork())
        setFrontStrokes([])
        setFrontFills([])
        setBackStrokes([])
        setBackFills([])
        syncHistoryFlags()
        setModelState(next)
        if (!canOpenBackPaper(next) && activeSide === 'back') setActiveSide('front')
        commitFromEditor({
          model: next,
          personalCroquisId: pinId,
          personalCroquisVersion: pinVer,
          frontStrokes: [],
          frontFills: [],
          backStrokes: [],
          backFills: [],
          activeSide: canOpenBackPaper(next) ? activeSide : 'front',
        })
      } else {
        setModelState(next)
        if (!canOpenBackPaper(next) && activeSide === 'back') {
          setActiveSide('front')
          commitFromEditor({
            model: next,
            personalCroquisId: pinId,
            personalCroquisVersion: pinVer,
            activeSide: 'front',
          })
        } else {
          commitFromEditor({
            model: next,
            personalCroquisId: pinId,
            personalCroquisVersion: pinVer,
          })
        }
      }
      setModelSwitchPrompt(null)
    },
    [
      activeSide,
      artwork,
      commitFromEditor,
      designHasInk,
      personalCroquisId,
      personalCroquisVersion,
      syncHistoryFlags,
    ],
  )

  const requestModelChange = useCallback(
    (next: ModelChoice) => {
      if (next === model) return
      if (designHasInk()) {
        setModelSwitchPrompt({ next })
        return
      }
      // No-ink switches must go through commitModelChange so personal pins and
      // Front/Back side state stay consistent. setModelState-only left stray
      // personalCroquis pins on builtin models → PUT 200 then false conflict.
      commitModelChange(next, false)
    },
    [commitModelChange, designHasInk, model],
  )

  const changeActiveSide = useCallback(
    (side: StudioPaperSide) => {
      if (!frontBackEnabled) return
      if (side === activeSide) return
      if (side === 'back' && !canOpenBackPaper(model)) return
      skipNextAutosaveRef.current = true
      setActiveSide(side)
      syncHistoryFlags()
      commitFromEditor({ activeSide: side })
      clearFillGapUi()
    },
    [activeSide, clearFillGapUi, commitFromEditor, frontBackEnabled, model, syncHistoryFlags],
  )

  const selectTool = useCallback(
    (next: ToolKind) => {
      // Rectangular area erase removed from the tool rail — freehand eraser covers it.
      const resolved: ToolKind = next === 'rectErase' ? 'erase' : next
      setTool(resolved)
      // Armed Gaps / gap markers are fill-session state — clear when leaving fill
      // or switching drawing tools so they cannot mislead after a tool change.
      if (resolved !== 'fill') clearFillGapUi()
    },
    [clearFillGapUi],
  )

  const onCustomFile = useCallback(
    async (file: File) => {
      const validated = validateReferenceImageFile(file)
      if (!validated.ok) {
        publishStudioNotice(validated.message)
        return
      }

      if (blobUrl) URL.revokeObjectURL(blobUrl)
      const url = URL.createObjectURL(file)
      setBlobUrl(url)
      // Persistent uploads disabled for private beta — /static/uploads is not owner-private.
      setCustomUrl(null)
      setCustomKey(null)
      publishStudioNotice(CUSTOM_REF_BETA_NOTICE)

      if (designHasInk()) {
        setModelSwitchPrompt({ next: 'custom' })
      } else {
        setModelState('custom')
        commitFromEditor({
          model: 'custom',
          customReferenceUrl: null,
          customReferenceKey: null,
        })
      }
    },
    [blobUrl, commitFromEditor, designHasInk, publishStudioNotice],
  )

  const revokeMagicUrls = useCallback(() => {
    if (magicLookUrlRef.current) {
      URL.revokeObjectURL(magicLookUrlRef.current)
      magicLookUrlRef.current = null
    }
    if (magicSketchUrlRef.current) {
      URL.revokeObjectURL(magicSketchUrlRef.current)
      magicSketchUrlRef.current = null
    }
    if (magicOriginalPhotoUrlRef.current) {
      URL.revokeObjectURL(magicOriginalPhotoUrlRef.current)
      magicOriginalPhotoUrlRef.current = null
    }
    for (const side of ['front', 'back'] as const) {
      const look = magicSideLookUrlsRef.current[side]
      if (look) URL.revokeObjectURL(look)
      magicSideLookUrlsRef.current[side] = null
      const sketch = magicSideSketchUrlsRef.current[side]
      if (sketch) URL.revokeObjectURL(sketch)
      magicSideSketchUrlsRef.current[side] = null
    }
    setMagicLookUrl(null)
    setMagicSketchUrl(null)
    setMagicOriginalPhotoUrl(null)
    setMagicDualActive(false)
    setMagicOperationId(null)
    setMagicFront(emptyMagicSide())
    setMagicBack(emptyMagicSide())
  }, [])

  const requestCancelInFlightAiJobs = useCallback(async () => {
    const ids = new Set<string>()
    if (magicJobId) ids.add(magicJobId)
    if (user?.id) {
      const stored = readMagicJobId(user.id)
      if (stored) ids.add(stored)
      const op = readMagicOperation(user.id)
      if (op?.frontJobId) ids.add(op.frontJobId)
      if (op?.backJobId) ids.add(op.backJobId)
    }
    await Promise.all(
      [...ids].map(async (id) => {
        try {
          await cancelAiJob(id)
        } catch {
          /* best-effort — local abort still hides results */
        }
      }),
    )
  }, [magicJobId, user?.id])

  const closeMagicPanel = useCallback(() => {
    magicAbortRef.current?.abort()
    magicAbortRef.current = null
    // Completed / failed / idle results are financially final — never POST cancel
    // (legacy Android VC 308 / iOS 206 + older web still send cancel on close;
    // backend also ignores post-complete cancel, but FE must stop new clients).
    const inFlight =
      magicPhase === 'capturing' ||
      magicPhase === 'submitting' ||
      magicPhase === 'polling'
    if (inFlight) {
      void requestCancelInFlightAiJobs()
    }
    setMagicOpen(false)
    setMagicPhase('idle')
    setMagicError(null)
    setMagicStatusHint(null)
  }, [magicPhase, requestCancelInFlightAiJobs])

  /** Authoritative Stars balance after a billable Magic debit commits — never invent a local delta. */
  const refreshStarsAfterBillableMagicSuccess = useCallback(() => {
    void import('@/lib/refreshWalletAfterSpend').then(({ refreshWalletAfterSpend }) =>
      refreshWalletAfterSpend({ refreshUser, applyWalletSnapshot }),
    )
  }, [refreshUser, applyWalletSnapshot])

  const applySettledMagicJob = useCallback(
    async (jobId: string, signal?: AbortSignal) => {
      const job = await recoverMagicJob(jobId, signal)
      const look = toMagicLookResult(job)
      setMagicResult(look)
      setMagicJobId(job.id)
      if (user?.id) persistMagicJobId(user.id, job.id)
      if (look.status === 'failed') {
        setMagicPhase('failed')
        setMagicError(look.summary)
        return
      }
      if (look.hasImage) {
        const blob = await fetchJobImageBlob(job.id, signal)
        if (magicLookUrlRef.current) URL.revokeObjectURL(magicLookUrlRef.current)
        const url = URL.createObjectURL(blob)
        magicLookUrlRef.current = url
        setMagicLookUrl(url)
      }
      setMagicPhase('ready')
      setMagicError(null)
      // Recovery of a completed paid job: refresh wallet so Create header matches ledger.
      refreshStarsAfterBillableMagicSuccess()
    },
    [refreshStarsAfterBillableMagicSuccess, user?.id],
  )

  const referenceUrlForDocument = useCallback(
    (doc: StudioDraftDocument, side: StudioPaperSide = 'front'): string | null => {
      if (doc.model === 'custom') return blobUrl ?? doc.customReferenceUrl
      if (doc.model === 'personal') {
        if (side === 'back') return null
        if (
          personalUnderlayMatchesPin &&
          doc.personalCroquisId === personalCroquisId &&
          doc.personalCroquisVersion === personalCroquisVersion
        ) {
          return personalObjectUrl
        }
        return null
      }
      return referenceUrlForModelSide(doc.model, side, blobUrl ?? doc.customReferenceUrl)
    },
    [
      blobUrl,
      personalCroquisId,
      personalCroquisVersion,
      personalObjectUrl,
      personalUnderlayMatchesPin,
    ],
  )

  const runMagicPipeline = useCallback(async () => {
    if (!user?.id) {
      setMagicNotice('Sign in to use Magic.')
      return
    }
    if (magicInFlightRef.current) {
      setMagicOpen(true)
      return
    }

    const docGate = authoritativeDocRef.current
    const backBagGate = docGate.back ?? { strokes: [], fills: [] }
    // Dual Magic (and Back-ink Magic) stay off until separately authorized.
    // Front-only Magic continues through the existing single-side polish path.
    if (frontBackEnabled && !dualMagicEnabled && sideHasInk(backBagGate)) {
      setStudioNotice(null)
      setMagicNotice(null)
      setComingSoon(FRONT_BACK_MAGIC_COMING_SOON)
      return
    }

    magicInFlightRef.current = true
    setStudioNotice(null)
    setComingSoon(null)
    setMagicNotice(null)
    setMagicError(null)
    setMagicResult(null)
    setMagicResultMode('fashion')
    setMagicDestinationOpen(false)
    revokeMagicUrls()
    setMagicOpen(true)
    setMagicPhase('capturing')

    magicAbortRef.current?.abort()
    const controller = new AbortController()
    magicAbortRef.current = controller

    try {
      const doc = authoritativeDocRef.current
      const frontBag = { strokes: doc.strokes, fills: doc.fills ?? [] }
      const backBag = doc.back ?? { strokes: [], fills: [] }
      const rearOk = rearReferenceAvailable(doc.model)
      const dual =
        frontBackEnabled &&
        dualMagicEnabled &&
        sideHasInk(frontBag) &&
        sideHasInk(backBag) &&
        rearOk
      // Front drawn + empty Back → Dual Magic invents a coherent rear view.
      const smartBack =
        frontBackEnabled &&
        dualMagicEnabled &&
        sideHasInk(frontBag) &&
        !sideHasInk(backBag) &&
        rearOk

      const designId = designIdRef.current
      const modelId = doc.model
      const operationId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `magic_op_${Date.now()}`

      const captureSide = async (side: StudioPaperSide) => {
        const bag = side === 'front' ? frontBag : backBag
        return captureSketchForMagic({
          strokes: bag.strokes,
          fills: bag.fills,
          referenceUrl: referenceUrlForDocument(doc, side),
          referenceOpacity: doc.dimmed ? 0.4 : 1,
        })
      }

      if (dual || smartBack) {
        const [frontCap, backCap, frontSwatch, backSwatch] = await Promise.all([
          captureSide('front'),
          captureSide('back'),
          captureFabricSwatchForMagic(frontBag.fills),
          captureFabricSwatchForMagic(backBag.fills),
        ])
        if (controller.signal.aborted) return
        const frontSketchUrl = URL.createObjectURL(frontCap.blob)
        const backSketchUrl = URL.createObjectURL(backCap.blob)
        magicSideSketchUrlsRef.current = { front: frontSketchUrl, back: backSketchUrl }
        magicSketchUrlRef.current = activeSide === 'back' ? backSketchUrl : frontSketchUrl
        setMagicSketchUrl(magicSketchUrlRef.current)
        setMagicDualActive(true)
        setMagicDualViewSide(activeSide)
        setMagicOperationId(operationId)
        setMagicFront({
          phase: 'polling',
          result: null,
          lookObjectUrl: null,
          sketchObjectUrl: frontSketchUrl,
          error: null,
          canRetry: false,
        })
        setMagicBack({
          phase: 'polling',
          result: null,
          lookObjectUrl: null,
          sketchObjectUrl: backSketchUrl,
          error: null,
          canRetry: false,
        })

        setMagicPhase('submitting')
        publishStudioNotice(
          smartBack
            ? 'Magic will polish Front and invent a smart Back from your Front sketch. Two renders may cost more when billing is enabled. Good Front is preserved if you retry Back only.'
            : 'Magic will polish Front and Back with a shared garment brief (Back also sees Front as a pair reference when no fabric swatch). Two renders may cost more when billing is enabled. Ready does not guarantee perfect match — retry Back only to preserve a good Front.',
        )
        const frontIdempotencyKey = `${operationId}:front`
        const backIdempotencyKey = `${operationId}:back`
        const garmentNotes = smartBack
          ? 'polish concept with smart back completion'
          : 'polish concept dual front/back consistency'
        const garmentSpec = buildSharedGarmentSpec(doc, garmentNotes)
        const contentFingerprint = draftContentFingerprint(doc)
        const sourceRevision = doc.clientRevision
        persistMagicOperation(user.id, {
          operationId,
          frontIdempotencyKey,
          backIdempotencyKey,
          designId,
          sourceRevision,
          contentFingerprint,
          referenceModelId: modelId,
          sharedGarmentSpec: garmentSpec,
          updatedAt: new Date().toISOString(),
        })
        const smartBackNotes =
          'Smart back completion: designer left Back empty. Invent a TRUE rear-facing fashion illustration (figure faces away) matching the Front garment silhouette, materials, proportions, and construction — full outfit from hood/top through bottoms (pants/shorts/skirt) to footwear when Front has them; never leave bare legs under a hoodie/jacket. Continuous back panels — no invented hoodie/jacket holes. Draw footwear from behind (heel/counter), never front shoe faces. Propose a professional Back view on the rear croquis — do not leave Back blank; never invent an unrelated bodysuit.'
        const dualBackNotes =
          'polish concept (BACK AI image): TRUE rear view only — figure faces away; show full dorsal outfit (back of hood/head, center-back, rear of pants/shorts/skirt when Front has bottoms, rear hem) — never drop bottoms leaving bare legs. Same garment as Front per SHARED GARMENT SPEC and pair Front sketch. Continuous opaque back panels — do not invent holes/cut-outs in hoodie/jacket backs unless clearly drawn. Rear footwear perspective (heel/counter), never paste front-of-shoe onto a back-facing figure. Never invent an unrelated bodysuit or different outfit; Ready is per-side success, not a perfect-match promise'
        const enqueued = await enqueueDualPolish({
          design_id: designId,
          magic_operation_id: operationId,
          reference_model_id: modelId,
          notes: garmentNotes,
          shared_garment_spec: garmentSpec,
          source_revision: sourceRevision,
          content_fingerprint: contentFingerprint,
          front: {
            image_base64: frontCap.dataUrl,
            ...(frontSwatch ? { fabric_swatch_base64: frontSwatch.dataUrl } : {}),
            notes: smartBack
              ? 'polish concept (front); Back will be inventively completed from this design'
              : 'polish concept (front)',
            idempotency_key: frontIdempotencyKey,
          },
          back: {
            // Empty-back capture is rear croquis only — AI invents matching rear artwork.
            image_base64: smartBack ? frontCap.dataUrl : backCap.dataUrl,
            ...(backSwatch
              ? { fabric_swatch_base64: backSwatch.dataUrl }
              : frontSwatch && smartBack
                ? { fabric_swatch_base64: frontSwatch.dataUrl }
                : {}),
            // V2-0017: when both sides are inked, attach Front sketch as pair reference
            // (used as Image 2 unless a fabric swatch already occupies that slot).
            ...(!smartBack ? { pair_reference_base64: frontCap.dataUrl } : {}),
            ...(smartBack ? { smart_back: true } : {}),
            notes: smartBack ? smartBackNotes : dualBackNotes,
            idempotency_key: backIdempotencyKey,
          },
          signal: controller.signal,
        })
        persistMagicOperation(user.id, {
          operationId: enqueued.magic_operation_id,
          frontJobId: enqueued.front_job_id,
          backJobId: enqueued.back_job_id,
          frontIdempotencyKey,
          backIdempotencyKey,
          designId,
          sourceRevision,
          contentFingerprint,
          referenceModelId: modelId,
          sharedGarmentSpec: garmentSpec,
          updatedAt: new Date().toISOString(),
        })
        setMagicJobId(enqueued.front_job_id)
        persistMagicJobId(user.id, enqueued.front_job_id)

        setMagicPhase('polling')
        const [frontSettled, backSettled] = await Promise.all([
          settleMagicJobWithImage(enqueued.front_job_id, controller.signal),
          settleMagicJobWithImage(enqueued.back_job_id, controller.signal),
        ])

        const applySide = (
          side: StudioPaperSide,
          settled: Awaited<ReturnType<typeof settleMagicJobWithImage>>,
        ): MagicSidePanelState => {
          const failed = settled.look.status === 'failed'
          const safety = failed && isMagicSafetyRefusal(settled.look.summary)
          if (settled.lookObjectUrl) {
            magicSideLookUrlsRef.current[side] = settled.lookObjectUrl
          }
          return {
            phase: failed ? 'failed' : 'ready',
            result: settled.look,
            lookObjectUrl: settled.lookObjectUrl,
            sketchObjectUrl: magicSideSketchUrlsRef.current[side],
            error: failed ? settled.look.summary : null,
            // Safety refusals must not auto-offer identical paid retries.
            canRetry: failed && !safety,
          }
        }
        const nextFront = applySide('front', frontSettled)
        const nextBack = applySide('back', backSettled)
        setMagicFront(nextFront)
        setMagicBack(nextBack)

        const primary = activeSide === 'back' ? nextBack : nextFront
        setMagicResult(primary.result)
        if (primary.lookObjectUrl) {
          magicLookUrlRef.current = primary.lookObjectUrl
          setMagicLookUrl(primary.lookObjectUrl)
        }

        const bothFailed = nextFront.phase === 'failed' && nextBack.phase === 'failed'
        const safetyFail =
          isMagicSafetyRefusal(nextFront.error) || isMagicSafetyRefusal(nextBack.error)
        if (bothFailed) {
          setMagicPhase('failed')
          setMagicError(
            safetyFail
              ? 'Magic could not finish under content safety rules. Edit the sketch, then start a new Front/Back Magic.'
              : 'Front and Back Magic did not finish. Retry the failed side.',
          )
          return
        }
        if (nextFront.phase === 'failed' || nextBack.phase === 'failed') {
          setMagicError(
            safetyFail
              ? 'One side was refused by content safety rules. Edit that side, then start a new Magic operation.'
              : 'One side needs a retry — use Retry front/back below.',
          )
        }
        setMagicPhase('ready')
        // At least one side completed — server debit is committed; refresh Create header Stars.
        refreshStarsAfterBillableMagicSuccess()
        return
      }

      const frontOnly = sideHasInk(frontBag) && !sideHasInk(backBag)
      const backOnly = sideHasInk(backBag) && !sideHasInk(frontBag)
      let magicSide: StudioPaperSide = activeSide
      if (backOnly) magicSide = 'back'
      else if (frontOnly) magicSide = 'front'
      else if (!sideHasInk(frontBag) && !sideHasInk(backBag)) {
        setMagicPhase('failed')
        setMagicError('Add ink to your sketch before running Magic.')
        return
      }

      const bagForSide = magicSide === 'back' ? backBag : frontBag
      const [captured, fabricSwatch] = await Promise.all([
        captureSide(magicSide),
        captureFabricSwatchForMagic(bagForSide.fills),
      ])
      if (controller.signal.aborted) return
      const sketchUrl = URL.createObjectURL(captured.blob)
      magicSketchUrlRef.current = sketchUrl
      setMagicSketchUrl(sketchUrl)

      setMagicPhase('submitting')
      // Front-only / single-side: same garment material identity as Dual Magic.
      const garmentSpec = buildSharedGarmentSpec(doc, 'polish concept')
      const job = await enqueueSketchPolish({
        imageBase64: captured.dataUrl,
        ...(fabricSwatch ? { fabricSwatchBase64: fabricSwatch.dataUrl } : {}),
        notes: 'polish concept',
        designId,
        studio_side: magicSide,
        reference_model_id: modelId,
        shared_garment_spec: garmentSpec,
        source_revision: doc.clientRevision,
        content_fingerprint: draftContentFingerprint(doc),
        signal: controller.signal,
      })
      setMagicJobId(job.id)
      persistMagicJobId(user.id, job.id)
      // Do not refresh Stars here — debit commits when the job completes, not at enqueue.

      setMagicPhase('polling')
      const settled = await settleMagicJobWithImage(job.id, controller.signal)
      const look = settled.look
      setMagicResult(look)
      if (look.status === 'failed') {
        setMagicPhase('failed')
        setMagicError(look.summary)
        return
      }
      if (settled.lookObjectUrl) {
        magicLookUrlRef.current = settled.lookObjectUrl
        setMagicLookUrl(settled.lookObjectUrl)
      }
      setMagicPhase('ready')
      refreshStarsAfterBillableMagicSuccess()
    } catch (err) {
      if (controller.signal.aborted) {
        setMagicPhase('failed')
        setMagicError('Magic wait cancelled. Your sketch is unchanged — recover if the job already finished.')
        return
      }
      if (err instanceof DualPolishUnavailableError) {
        setMagicPhase('failed')
        setMagicError(err.message)
        setMagicDualActive(false)
        return
      }
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Magic could not complete.'
      setMagicPhase('failed')
      setMagicError(message)
      if (err instanceof ApiError && /stars/i.test(err.message)) {
        void refreshUser()
      }
    } finally {
      magicInFlightRef.current = false
    }
  }, [
    activeSide,
    dualMagicEnabled,
    frontBackEnabled,
    refreshStarsAfterBillableMagicSuccess,
    refreshUser,
    publishStudioNotice,
    referenceOpacity,
    referenceUrl,
    referenceUrlForDocument,
    revokeMagicUrls,
    user?.id,
  ])

  const runTryOnPipeline = useCallback(
    async (provider: 'openai' | 'fashn' = 'openai') => {
      if (!user?.id) {
        setMagicNotice('Sign in to use Try On Person.')
        return
      }
      if (magicInFlightRef.current) {
        setMagicOpen(true)
        return
      }

      // Freeze personal croquis binding + garment ink at click — refuse mid-flight model drift.
      const docAtStart = authoritativeDocRef.current
      const croquisId = docAtStart.personalCroquisId
      const croquisVersion = docAtStart.personalCroquisVersion
      if (
        docAtStart.model !== 'personal' ||
        !croquisId ||
        croquisVersion == null ||
        !Number.isInteger(croquisVersion) ||
        croquisVersion < 1
      ) {
        setMagicNotice(
          'Try On Person needs an accepted personal croquis with its original photo. Fashion Magic still works on built-in models.',
        )
        return
      }

      const frontBag = { strokes: docAtStart.strokes, fills: docAtStart.fills ?? [] }
      if (!sideHasInk(frontBag)) {
        setMagicNotice('Draw a garment on the front before using Try On Person.')
        return
      }

      magicInFlightRef.current = true
      setStudioNotice(null)
      setComingSoon(null)
      setMagicNotice(null)
      setMagicError(null)
      setMagicResult(null)
      setMagicResultMode('try_on')
      setMagicDualActive(false)
      setMagicDestinationOpen(false)
      setMagicDestinationBusy(false)
      setFashnPrepOpen(false)
      setFashnPrepBusy(false)
      revokeMagicUrls()
      setMagicOpen(true)
      setMagicPhase('capturing')

      magicAbortRef.current?.abort()
      const controller = new AbortController()
      magicAbortRef.current = controller

      try {
        // Capture garment-only transparent layer immediately (immutable for this job).
        const garment = await captureGarmentArtworkForTryOn({
          strokes: frontBag.strokes,
          fills: frontBag.fills,
        })
        if (controller.signal.aborted) return

        // Re-check pins after async capture — refuse if mannequin switched mid-flight (#148).
        const live = authoritativeDocRef.current
        if (
          live.model !== 'personal' ||
          live.personalCroquisId !== croquisId ||
          live.personalCroquisVersion !== croquisVersion
        ) {
          setMagicPhase('failed')
          setMagicError(
            'The personal croquis changed while Try On Person was starting. Your sketch is unchanged — pick Magic again after the mannequin is stable.',
          )
          return
        }

        const sketchUrl = URL.createObjectURL(garment.blob)
        magicSketchUrlRef.current = sketchUrl
        setMagicSketchUrl(sketchUrl)

        // Load original source photo for before/after compare (owner-auth private bytes).
        try {
          const croquisRow = await getPersonalCroquis(croquisId, controller.signal)
          const sourceId = croquisRow.source_asset_id
          if (sourceId) {
            const photoBlob = await fetchCroquisAssetBlob(sourceId, controller.signal)
            const photoUrl = URL.createObjectURL(photoBlob)
            if (magicOriginalPhotoUrlRef.current) URL.revokeObjectURL(magicOriginalPhotoUrlRef.current)
            magicOriginalPhotoUrlRef.current = photoUrl
            setMagicOriginalPhotoUrl(photoUrl)
          }
        } catch {
          // Compare falls back to garment-only if photo cannot load; try-on itself still proceeds.
        }
        if (controller.signal.aborted) return

        // #177 — always refresh preflight for this run (do not keep stale owner/Max gates).
        const preflight = await fetchPersonalTryOnPreflight(controller.signal)
        tryOnPreflightRef.current = preflight
        if (!preflight.enabled) {
          setMagicPhase('failed')
          setMagicError('Try On Person is not available right now.')
          return
        }

        // FASHN one-click: prep → realism → fidelity → FASHN (no intermediate accept dialogs).
        if (provider === 'fashn') {
          if (!preflight.fashn_enabled || !preflight.fashn_configured) {
            setMagicPhase('failed')
            setMagicError('Try On is not available on this server yet.')
            return
          }
          if (!preflight.fashn_live_http) {
            setMagicPhase('failed')
            setMagicError(
              'Try On is not available yet. Please try again later.',
            )
            return
          }
          const ownerExperiment = Boolean(
            preflight.fashn_owner_experiment_allowed ?? preflight.fashn_max_owner_allowed,
          )
          const maxSelectable = Boolean(preflight.fashn_max_owner_allowed)
          setFashnOwnerExperimentAllowed(ownerExperiment)
          setFashnMaxOwnerAllowed(maxSelectable)
          setFashnMaxUnavailableReason(
            ownerExperiment && !maxSelectable
              ? !preflight.fashn_max_enabled
                ? 'Enhanced Try On is disabled on this server.'
                : !preflight.fashn_max_configured
                  ? 'Enhanced Try On is not fully configured yet.'
                  : !preflight.fashn_max_live_http
                    ? 'Enhanced Try On is not available yet.'
                    : 'Enhanced Try On is not available for this session.'
              : null,
          )
          setFashnMaxSoftBudgetCredits(preflight.fashn_max_soft_budget_credits ?? null)
          setFashnMaxCreditsBalanced(preflight.fashn_max_credits_balanced_1k ?? null)
          setFashnMaxCreditsQuality(preflight.fashn_max_credits_quality_1k ?? null)
          setFashnMaxEstimateBalancedCents(preflight.fashn_max_estimate_cents_balanced_1k ?? null)
          setFashnMaxEstimateQualityCents(preflight.fashn_max_estimate_cents_quality_1k ?? null)
          setFashnMaxPrompt(preflight.fashn_max_default_prompt || '')
          setFashnExperimentProvider('fashn')
          setFashnMaxMode('balanced')
          setFashnMaxResolution('1k')
          setFashnMaxPromptOpen(false)
          setFashnPrepOpen(false)
          setMagicPhase('submitting')
          setMagicStatusHint('Preparing your garment plate…')
          const prep = await prepareFashnGarmentReference(garment.dataUrl, controller.signal)
          if (controller.signal.aborted) return
          if (prep.quality_ok === false) {
            setMagicPhase('failed')
            setMagicError(
              prep.quality_notes ||
                'Prepared plates do not look like a filled garment. Adjust fills, then retry.',
            )
            setMagicStatusHint(null)
            return
          }
          // OpenAI realism is always required before FASHN (#166 — local plate skip looked sketchy).
          if (prep.openai_live_http === false) {
            setMagicPhase('failed')
            setMagicError('Realistic garment generation is not available on this server yet.')
            setMagicStatusHint(null)
            return
          }

          const contentFingerprint = draftContentFingerprint(docAtStart)
          setFashnPrep(prep)
          setFashnPrepGarmentDataUrl(garment.dataUrl)
          setFashnPrepCroquis({
            croquisId,
            croquisVersion,
            sourceRevision: docAtStart.clientRevision,
            contentFingerprint,
          })
          setFashnRealismError(null)
          setFashnDetailsOpen(false)
          setFashnSelectedAcceptedJobId(null)

          // #176/#177 — owner comparison lane: open review immediately so accepted garments
          // can be reused without another OpenAI realism charge. Ordinary customers keep
          // the #169 auto-realism → Accept path. Gate on allowlist (not Max live).
          if (ownerExperiment) {
            setFashnRealisticPieces(null)
            setFashnRealismJobId(null)
            setFashnPrepOpen(true)
            setMagicStatusHint(null)
            setMagicPhase('idle')
            setMagicOpen(false)
            void listAcceptedGarmentRealismJobs(controller.signal)
              .then((rows) => {
                const fp = prep.garment_fingerprint
                const matching = rows.filter(
                  (r) =>
                    (!fp || !r.garment_fingerprint || r.garment_fingerprint === fp) &&
                    (!r.croquis_id || r.croquis_id === croquisId),
                )
                setFashnAcceptedOptions(matching.length ? matching : rows)
              })
              .catch(() => {
                setFashnAcceptedOptions([])
              })
            return
          }

          const pipelineId =
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
              ? crypto.randomUUID()
              : String(Date.now())

          setMagicStatusHint('Generating realistic garment…')
          setMagicPhase('polling')
          const realismJob = await enqueueFashnGarmentRealism({
            croquisId,
            croquisVersion,
            garmentImageBase64: garment.dataUrl,
            platePieces: prep.pieces.map((p) => ({
              category: p.category,
              image_base64: p.image_base64,
            })),
            garmentFingerprint: prep.garment_fingerprint,
            idempotencyKey: `try_on:garment_realism:${pipelineId}`,
            designId: designIdRef.current,
            consentAcknowledged: true,
            consentVersion: prep.consent_version,
            signal: controller.signal,
          })
          setFashnRealismJobId(realismJob.id)
          let realismSettled = realismJob
          const realismStarted = Date.now()
          while (realismSettled.status === 'queued' || realismSettled.status === 'running') {
            if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError')
            if (Date.now() - realismStarted > 240_000) {
              throw new Error('Realistic garment generation timed out. No automatic retry.')
            }
            await new Promise((r) => setTimeout(r, 1500))
            realismSettled = await fetchAiJob(realismJob.id, controller.signal)
          }
          if (controller.signal.aborted) return
          const realismData = (realismSettled.result_data || {}) as {
            summary?: string
            pieces?: FashnRealisticPiece[]
            fidelity_ok?: boolean
            block_fashn?: boolean
            error_code?: string
          }
          const pieces = Array.isArray(realismData.pieces) ? realismData.pieces : []
          if (realismSettled.status !== 'completed' || pieces.length === 0) {
            setMagicPhase('failed')
            setMagicError(
              realismData.summary ||
                realismSettled.error_message ||
                'Realistic garment generation failed. Try On was not started.',
            )
            setMagicStatusHint(null)
            return
          }

          const fidelityBlocked =
            realismData.block_fashn === true ||
            realismData.fidelity_ok === false ||
            pieces.some((p) => p.fidelity && p.fidelity.ok === false)

          // #169 — stop for owner review. FASHN only after explicit Accept.
          setFashnRealisticPieces(pieces)
          setFashnRealismJobId(realismJob.id)
          setFashnRealismError(
            fidelityBlocked
              ? realismData.summary ||
                  'Fidelity checks failed. Accept is disabled — regenerate or edit the sketch.'
              : null,
          )
          setFashnAcceptedOptions([])
          setFashnPrepOpen(true)
          setMagicStatusHint(null)
          setMagicPhase('idle')
          setMagicOpen(false)
          return
        }

        // #178/#179 — smart public Try On: OpenAI first; Max only on eligible technical failure.
        // Model B path: Fashion Magic plate first (stars-exempt prep), then Fitting Room
        // Model B dress on the Create Model photo — same renderer as Fitting Room.
        const smartOpId = newSmartOperationId()
        const maxFallbackReady = Boolean(preflight.smart_try_on_max_fallback_available)
        const useModelBLook = preflight.model_b_look_available !== false
        setMagicPhase('submitting')
        setMagicStatusHint(SMART_TRY_ON_STATUS)
        // Adults-beta is account-level for the current notice version (not time-bound).
        // Refresh only when preflight says no valid attestation yet (missing / notice changed).
        if (preflight.adults_attestation_valid !== true) {
          try {
            await ensureAdultsAttestationForTryOn(controller.signal)
          } catch (attestErr) {
            setMagicPhase('failed')
            setMagicError(
              attestErr instanceof ApiError && isAdultsAttestationError(attestErr.message)
                ? attestErr.message
                : ADULTS_ATTESTATION_REQUIRED,
            )
            setMagicStatusHint(null)
            return
          }
        }
        const contentFingerprint = draftContentFingerprint(docAtStart)
        const designId = designIdRef.current
        const sourceRevision = docAtStart.clientRevision

        if (useModelBLook) {
          setMagicStatusHint('Preparing your look…')
          const magicOpId =
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
              ? crypto.randomUUID()
              : `try_on_prep_${Date.now()}`
          const [magicCap, fabricSwatch] = await Promise.all([
            captureSketchForMagic({
              strokes: frontBag.strokes,
              fills: frontBag.fills,
              referenceUrl: referenceUrlForDocument(docAtStart, 'front'),
              referenceOpacity: docAtStart.dimmed ? 0.4 : 1,
            }),
            captureFabricSwatchForMagic(frontBag.fills),
          ])
          if (controller.signal.aborted) return
          const apiFp =
            (await toApiContentFingerprint(contentFingerprint)) || contentFingerprint.slice(0, 64)
          const prepIdem = `try_on_prep:${String(designId ?? 'none').slice(0, 36)}:${sourceRevision}:${apiFp}:f`.slice(
            0,
            128,
          )
          const prepJob = await enqueueSketchPolish({
            imageBase64: magicCap.dataUrl,
            ...(fabricSwatch ? { fabricSwatchBase64: fabricSwatch.dataUrl } : {}),
            notes: 'polish concept',
            designId,
            magic_operation_id: magicOpId,
            studio_side: 'front',
            reference_model_id: docAtStart.model,
            idempotency_key: prepIdem,
            shared_garment_spec: buildSharedGarmentSpec(docAtStart, 'polish concept'),
            source_revision: sourceRevision,
            content_fingerprint: contentFingerprint,
            try_on_prep: true,
            signal: controller.signal,
          })
          setMagicPhase('polling')
          setMagicStatusHint('Preparing your look…')
          const prepSettled = await settleMagicJobWithImage(prepJob.id, controller.signal)
          if (controller.signal.aborted) return
          if (prepSettled.look.status !== 'completed') {
            setMagicPhase('failed')
            setMagicError(
              prepSettled.look.summary || 'Could not prepare the look for Try On Person.',
            )
            setMagicStatusHint(null)
            return
          }
        }

        setMagicPhase('submitting')
        setMagicStatusHint(SMART_TRY_ON_STATUS)
        const idempotencyKey =
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? `try_on:${crypto.randomUUID()}`
            : `try_on:${Date.now()}`
        const designHints = buildTryOnDesignHints({
          strokes: frontBag.strokes,
          fills: frontBag.fills,
        })
        const job = await enqueuePersonalTryOn({
          croquisId,
          croquisVersion,
          garmentImageBase64: garment.dataUrl,
          idempotencyKey,
          designId,
          sourceRevision,
          contentFingerprint,
          consentAcknowledged: true,
          consentVersion: preflight.consent_version,
          designHints,
          provider: 'openai',
          smartOperationId: smartOpId,
          signal: controller.signal,
        })
        setMagicJobId(job.id)
        persistMagicJobId(user.id, job.id)
        // Persist smart chain so Stop waiting / refresh can recover without re-pay.
        persistMagicOperation(user.id, {
          operationId: `smart:${smartOpId}`,
          kind: 'smart_try_on',
          smartStage: 'openai',
          frontJobId: job.id,
          openaiJobId: job.id,
          designId,
          sourceRevision,
          contentFingerprint,
          updatedAt: new Date().toISOString(),
        })

        setMagicPhase('polling')
        setMagicStatusHint(SMART_TRY_ON_STATUS)
        const settled = await settleMagicJobWithImage(job.id, controller.signal)
        const look = settled.look
        if (!isOpenAiTryOnTerminalFailure(look)) {
          setMagicResult(look)
          if (look.status === 'failed') {
            persistMagicOperation(user.id, {
              operationId: `smart:${smartOpId}`,
              kind: 'smart_try_on',
              smartStage: 'failed',
              frontJobId: job.id,
              openaiJobId: job.id,
              designId: designIdRef.current,
              sourceRevision: docAtStart.clientRevision,
              contentFingerprint,
              updatedAt: new Date().toISOString(),
            })
            setMagicPhase('failed')
            setMagicError(SMART_TRY_ON_FAILURE)
            setMagicStatusHint(null)
            return
          }
          if (settled.lookObjectUrl) {
            magicLookUrlRef.current = settled.lookObjectUrl
            setMagicLookUrl(settled.lookObjectUrl)
          }
          persistMagicOperation(user.id, {
            operationId: `smart:${smartOpId}`,
            kind: 'smart_try_on',
            smartStage: 'completed',
            frontJobId: job.id,
            openaiJobId: job.id,
            designId: designIdRef.current,
            sourceRevision: docAtStart.clientRevision,
            contentFingerprint,
            updatedAt: new Date().toISOString(),
          })
          setMagicStatusHint(null)
          setMagicPhase('ready')
          return
        }

        // Fetch primary failure details once — eligibility is server-authoritative on Max enqueue.
        let failedJob: Awaited<ReturnType<typeof fetchAiJob>> | null = null
        let fallbackReason = 'openai_technical_failure'
        try {
          failedJob = await fetchAiJob(job.id, controller.signal)
          if (typeof failedJob.result_data?.error_code === 'string') {
            fallbackReason = String(failedJob.result_data.error_code)
          }
        } catch {
          failedJob = null
        }

        // #180 — input moderation / unknown stay terminal; output moderation may Max.
        if (!isOpenAiTryOnEligibleForMaxFallback(look, failedJob)) {
          persistMagicOperation(user.id, {
            operationId: `smart:${smartOpId}`,
            kind: 'smart_try_on',
            smartStage: 'failed',
            frontJobId: job.id,
            openaiJobId: job.id,
            designId: designIdRef.current,
            sourceRevision: docAtStart.clientRevision,
            contentFingerprint,
            updatedAt: new Date().toISOString(),
          })
          setMagicResult(look)
          setMagicPhase('failed')
          setMagicError(smartTryOnTerminalFailureMessage(failedJob))
          setMagicStatusHint(null)
          return
        }
        if (!maxFallbackReady) {
          setMagicResult(look)
          setMagicPhase('failed')
          setMagicError(SMART_TRY_ON_FAILURE)
          setMagicStatusHint(null)
          return
        }
        if (
          !preflight.fashn_enabled ||
          !preflight.fashn_configured ||
          !preflight.fashn_live_http ||
          !preflight.fashn_consent_version
        ) {
          setMagicResult(look)
          setMagicPhase('failed')
          setMagicError(SMART_TRY_ON_FAILURE)
          setMagicStatusHint(null)
          return
        }

        setMagicStatusHint(SMART_TRY_ON_STATUS)
        setMagicPhase('submitting')
        const prep = await prepareFashnGarmentReference(garment.dataUrl, controller.signal)
        if (controller.signal.aborted) return
        if (prep.quality_ok === false || prep.openai_live_http === false) {
          setMagicPhase('failed')
          const prepNote =
            typeof prep.quality_notes === 'string' ? prep.quality_notes.trim() : ''
          setMagicError(
            prepNote ||
              smartTryOnTerminalFailureMessage(failedJob) ||
              SMART_TRY_ON_FAILURE,
          )
          setMagicStatusHint(null)
          return
        }

        const realismJob = await enqueueFashnGarmentRealism({
          croquisId,
          croquisVersion,
          garmentImageBase64: garment.dataUrl,
          platePieces: prep.pieces.map((p) => ({
            category: p.category,
            image_base64: p.image_base64,
          })),
          garmentFingerprint: prep.garment_fingerprint,
          idempotencyKey: `try_on:garment_realism:smart:${smartOpId}`,
          designId: designIdRef.current,
          consentAcknowledged: true,
          consentVersion: prep.consent_version,
          signal: controller.signal,
        })
        persistMagicOperation(user.id, {
          operationId: `smart:${smartOpId}`,
          kind: 'smart_try_on',
          smartStage: 'realism',
          frontJobId: job.id,
          openaiJobId: job.id,
          realismJobId: realismJob.id,
          designId: designIdRef.current,
          sourceRevision: docAtStart.clientRevision,
          contentFingerprint,
          updatedAt: new Date().toISOString(),
        })
        setMagicPhase('polling')
        setMagicStatusHint(SMART_TRY_ON_STATUS)
        let realismSettled = realismJob
        const realismStarted = Date.now()
        while (realismSettled.status === 'queued' || realismSettled.status === 'running') {
          if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError')
          if (Date.now() - realismStarted > 240_000) {
            throw new Error(SMART_TRY_ON_FAILURE)
          }
          await new Promise((r) => setTimeout(r, 1500))
          realismSettled = await fetchAiJob(realismJob.id, controller.signal)
        }
        if (controller.signal.aborted) return
        const realismData = (realismSettled.result_data || {}) as {
          summary?: string
          pieces?: FashnRealisticPiece[]
          fidelity_ok?: boolean
          block_fashn?: boolean
          structure_preserving_local?: boolean
        }
        const pieces = Array.isArray(realismData.pieces) ? realismData.pieces : []
        // #184 — trust job-level fidelity_ok / block_fashn. Structure-locked recoveries
        // may still carry diagnostic piece.fidelity.ok=false; that must not stop Max.
        const fidelityBlocked =
          realismData.block_fashn === true ||
          realismData.fidelity_ok === false ||
          (realismData.fidelity_ok !== true &&
            realismData.structure_preserving_local !== true &&
            pieces.some((p) => p.fidelity && p.fidelity.ok === false))
        if (realismSettled.status !== 'completed' || pieces.length === 0 || fidelityBlocked) {
          setMagicPhase('failed')
          setMagicError(SMART_TRY_ON_FAILURE)
          setMagicStatusHint(null)
          return
        }

        // Server auto-stamps accept for smart_fallback Max enqueue; no review dialog.
        // Pass Studio footwear/one-piece hints so Max does not keep photo boots.
        const maxJob = await enqueuePersonalTryOn({
          croquisId,
          croquisVersion,
          garmentImageBase64: garment.dataUrl,
          idempotencyKey: `try_on:fashn_max:smart:${smartOpId}`,
          designId: designIdRef.current,
          sourceRevision: docAtStart.clientRevision,
          contentFingerprint,
          consentAcknowledged: true,
          consentVersion: prep.consent_version,
          designHints,
          provider: 'fashn_max',
          approvedGarmentPieces: pieces.map((p) => ({
            category: p.category,
            image_base64: p.image_base64,
          })),
          garmentRealismJobId: realismJob.id,
          fashnMaxGenerationMode: 'balanced',
          fashnMaxResolution: '1k',
          fashnMaxSeed: 42,
          smartFallback: true,
          smartOperationId: smartOpId,
          smartFallbackReason: fallbackReason,
          primaryTryOnJobId: job.id,
          signal: controller.signal,
        })
        setMagicJobId(maxJob.id)
        persistMagicJobId(user.id, maxJob.id)
        persistMagicOperation(user.id, {
          operationId: `smart:${smartOpId}`,
          kind: 'smart_try_on',
          smartStage: 'max',
          frontJobId: job.id,
          openaiJobId: job.id,
          realismJobId: realismJob.id,
          backJobId: maxJob.id,
          maxJobId: maxJob.id,
          designId: designIdRef.current,
          sourceRevision: docAtStart.clientRevision,
          contentFingerprint,
          updatedAt: new Date().toISOString(),
        })
        setMagicPhase('polling')
        setMagicStatusHint(SMART_TRY_ON_STATUS)
        const maxSettled = await settleMagicJobWithImage(maxJob.id, controller.signal)
        const maxLook = maxSettled.look
        setMagicResult(maxLook)
        if (maxLook.status === 'failed') {
          persistMagicOperation(user.id, {
            operationId: `smart:${smartOpId}`,
            kind: 'smart_try_on',
            smartStage: 'failed',
            frontJobId: job.id,
            openaiJobId: job.id,
            realismJobId: realismJob.id,
            backJobId: maxJob.id,
            maxJobId: maxJob.id,
            designId: designIdRef.current,
            sourceRevision: docAtStart.clientRevision,
            contentFingerprint,
            updatedAt: new Date().toISOString(),
          })
          setMagicPhase('failed')
          setMagicError(SMART_TRY_ON_FAILURE)
          setMagicStatusHint(null)
          return
        }
        if (maxSettled.lookObjectUrl) {
          magicLookUrlRef.current = maxSettled.lookObjectUrl
          setMagicLookUrl(maxSettled.lookObjectUrl)
        }
        persistMagicOperation(user.id, {
          operationId: `smart:${smartOpId}`,
          kind: 'smart_try_on',
          smartStage: 'completed',
          frontJobId: job.id,
          openaiJobId: job.id,
          realismJobId: realismJob.id,
          backJobId: maxJob.id,
          maxJobId: maxJob.id,
          designId: designIdRef.current,
          sourceRevision: docAtStart.clientRevision,
          contentFingerprint,
          updatedAt: new Date().toISOString(),
        })
        setMagicStatusHint(null)
        setMagicPhase('ready')
      } catch (err) {
        if (controller.signal.aborted) {
          setMagicPhase('failed')
          setMagicError(SMART_TRY_ON_STOP_WAITING)
          setMagicStatusHint(null)
          return
        }
        setMagicPhase('failed')
        const apiMsg = err instanceof ApiError ? err.message : ''
        if (isAdultsAttestationError(apiMsg)) {
          setMagicError(apiMsg || ADULTS_ATTESTATION_REQUIRED)
        } else if (!(err instanceof ApiError) && err instanceof Error && err.message.trim()) {
          // Capture / client gates (bounds, empty garment, fabric load) are already
          // written for humans — do not bury them under generic SMART_TRY_ON_FAILURE.
          setMagicError(err.message)
        } else {
          setMagicError(SMART_TRY_ON_FAILURE)
        }
        setMagicStatusHint(null)
        setMagicOpen(true)
      } finally {
        magicInFlightRef.current = false
      }
    },
    [referenceUrlForDocument, revokeMagicUrls, user?.id],
  )

  const cancelMagicDestination = useCallback(() => {
    if (magicDestinationBusy) return
    setMagicDestinationOpen(false)
    setMagicTryOnNotice(null)
    setMagicTryOnEstimateCents(null)
    setMagicFashnAvailable(false)
    setMagicOwnerExperimentAvailable(false)
    setMagicFashnEstimatePerCall(null)
  }, [magicDestinationBusy])

  const loadAcceptedFashnGarment = useCallback(
    async (jobId: string) => {
      if (!jobId || fashnAcceptedLoadBusy || fashnPrepBusy || fashnRealismBusy) return
      setFashnAcceptedLoadBusy(true)
      setFashnRealismError(null)
      try {
        const job = await fetchAiJob(jobId)
        const data = (job.result_data || {}) as {
          pieces?: FashnRealisticPiece[]
          owner_accepted?: boolean
          fidelity_ok?: boolean
          block_fashn?: boolean
          summary?: string
        }
        const inp = (job.input_data || {}) as {
          garment_fingerprint?: string
          croquis_id?: string
          croquis_version?: number
        }
        const pieces = Array.isArray(data.pieces) ? data.pieces : []
        if (job.status !== 'completed' || !data.owner_accepted || pieces.length === 0) {
          setFashnRealismError(
            'That accepted garment is incomplete or no longer reusable. Pick another or regenerate.',
          )
          return
        }
        if (data.fidelity_ok === false || data.block_fashn) {
          setFashnRealismError(
            data.summary || 'That accepted garment failed fidelity checks and cannot start Try On.',
          )
          return
        }
        if (
          fashnPrep?.garment_fingerprint &&
          inp.garment_fingerprint &&
          inp.garment_fingerprint !== fashnPrep.garment_fingerprint
        ) {
          setFashnRealismError(
            'That accepted garment belongs to a different Studio sketch fingerprint. Regenerate for this design.',
          )
          return
        }
        if (
          fashnPrepCroquis?.croquisId &&
          inp.croquis_id &&
          inp.croquis_id !== fashnPrepCroquis.croquisId
        ) {
          setFashnRealismError(
            'That accepted garment is bound to a different My Model photo. Switch model or regenerate.',
          )
          return
        }
        // Bind to stored product bytes only — no OpenAI regen.
        setFashnRealisticPieces(pieces)
        setFashnRealismJobId(job.id)
        setFashnSelectedAcceptedJobId(job.id)
        setFashnRealismError(null)
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Could not load the accepted garment.'
        setFashnRealismError(message)
      } finally {
        setFashnAcceptedLoadBusy(false)
      }
    },
    [fashnAcceptedLoadBusy, fashnPrep, fashnPrepBusy, fashnPrepCroquis, fashnRealismBusy],
  )

  const setExperimentVerdict = useCallback(
    async (verdict: TryOnExperimentVerdict) => {
      if (!magicResult?.jobId || experimentVerdictBusy) return
      if (!magicResult.experimentMeta) return
      setExperimentVerdictBusy(true)
      try {
        const job = await setTryOnExperimentVerdict(magicResult.jobId, verdict)
        const look = toMagicLookResult(job)
        setMagicResult(look)
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Could not save experiment verdict.'
        setMagicError(message)
      } finally {
        setExperimentVerdictBusy(false)
      }
    },
    [experimentVerdictBusy, magicResult],
  )

  const cancelFashnPrep = useCallback(() => {
    if (fashnPrepBusy || fashnRealismBusy) return
    setFashnPrepOpen(false)
    setFashnPrep(null)
    setFashnPrepGarmentDataUrl(null)
    setFashnPrepCroquis(null)
    setFashnRealisticPieces(null)
    setFashnRealismJobId(null)
    setFashnRealismError(null)
    setFashnDetailsOpen(false)
    setFashnSelectedAcceptedJobId(null)
    setFashnAcceptedLoadBusy(false)
  }, [fashnPrepBusy, fashnRealismBusy])

  // Editing the design or swapping croquis invalidates pending FASHN approval (#169).
  useEffect(() => {
    if (!fashnPrepOpen || !fashnPrepCroquis) return
    if (fashnPrepBusy || fashnRealismBusy) return
    const live = authoritativeDocRef.current
    const liveFp = draftContentFingerprint(live)
    const croquisChanged =
      live.model !== 'personal' ||
      live.personalCroquisId !== fashnPrepCroquis.croquisId ||
      live.personalCroquisVersion !== fashnPrepCroquis.croquisVersion
    const designChanged = liveFp !== fashnPrepCroquis.contentFingerprint
    if (!croquisChanged && !designChanged) return
    setFashnPrepOpen(false)
    setFashnPrep(null)
    setFashnPrepGarmentDataUrl(null)
    setFashnPrepCroquis(null)
    setFashnRealisticPieces(null)
    setFashnRealismJobId(null)
    setFashnRealismError(null)
    setFashnDetailsOpen(false)
    setMagicNotice(
      croquisChanged
        ? 'Personal model changed — garment approval was cleared. Start Try On again.'
        : 'Studio design changed — garment approval was cleared. Start Try On again.',
    )
  }, [
    fashnPrepOpen,
    fashnPrepCroquis,
    fashnPrepBusy,
    fashnRealismBusy,
    frontStrokes,
    frontFills,
    backStrokes,
    backFills,
    personalCroquisId,
    personalCroquisVersion,
    model,
  ])

  const toggleFashnDetails = useCallback(() => {
    setFashnDetailsOpen((open) => !open)
  }, [])

  const generateFashnRealisticGarment = useCallback(async () => {
    if (!user?.id || !fashnPrep || !fashnPrepGarmentDataUrl || !fashnPrepCroquis) return
    if (fashnPrepBusy || fashnRealismBusy || magicInFlightRef.current) return
    if (fashnPrep.quality_ok === false) {
      setFashnRealismError(
        fashnPrep.quality_notes ||
          'Sketch plates are not a recognizable filled garment. Fix the sketch before generating.',
      )
      return
    }
    if (fashnPrep.openai_live_http === false) {
      setFashnRealismError('Realistic garment generation is not available yet.')
      return
    }

    // Regenerate replaces pending approval — never reuse stale product images.
    setFashnRealisticPieces(null)
    setFashnRealismJobId(null)
    setFashnRealismBusy(true)
    setFashnRealismError(null)
    magicAbortRef.current?.abort()
    const controller = new AbortController()
    magicAbortRef.current = controller

    try {
      const live = authoritativeDocRef.current
      const liveFp = draftContentFingerprint(live)
      if (liveFp !== fashnPrepCroquis.contentFingerprint) {
        setFashnRealismError(
          'The Studio design changed. Cancel and start Try On again from Magic.',
        )
        return
      }
      const idempotencyKey =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? `try_on:garment_realism:${crypto.randomUUID()}`
          : `try_on:garment_realism:${Date.now()}`
      const job = await enqueueFashnGarmentRealism({
        croquisId: fashnPrepCroquis.croquisId,
        croquisVersion: fashnPrepCroquis.croquisVersion,
        garmentImageBase64: fashnPrepGarmentDataUrl,
        platePieces: fashnPrep.pieces.map((p) => ({
          category: p.category,
          image_base64: p.image_base64,
        })),
        garmentFingerprint: fashnPrep.garment_fingerprint,
        idempotencyKey,
        designId: designIdRef.current,
        consentAcknowledged: true,
        consentVersion: fashnPrep.consent_version,
        signal: controller.signal,
      })
      setFashnRealismJobId(job.id)

      let settled = job
      const started = Date.now()
      while (settled.status === 'queued' || settled.status === 'running') {
        if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError')
        if (Date.now() - started > 240_000) {
          throw new Error('Realistic garment generation timed out. No automatic retry.')
        }
        await new Promise((r) => setTimeout(r, 1500))
        settled = await fetchAiJob(job.id, controller.signal)
      }
      const realismData = (settled.result_data || {}) as {
        summary?: string
        pieces?: FashnRealisticPiece[]
        fidelity_ok?: boolean
        block_fashn?: boolean
      }
      const pieces = Array.isArray(realismData.pieces) ? realismData.pieces : []
      if (settled.status !== 'completed' || pieces.length === 0) {
        setFashnRealisticPieces(null)
        setFashnRealismError(
          realismData.summary ||
            settled.error_message ||
            'Realistic garment generation failed. Try On stays blocked.',
        )
        return
      }
      const fidelityBlocked =
        realismData.block_fashn === true ||
        realismData.fidelity_ok === false ||
        pieces.some((p) => p.fidelity && p.fidelity.ok === false)
      setFashnRealisticPieces(pieces)
      setFashnRealismError(
        fidelityBlocked
          ? realismData.summary ||
              'Fidelity checks failed. Accept is disabled — regenerate or edit the sketch.'
          : null,
      )
    } catch (err) {
      if (controller.signal.aborted) {
        setFashnRealismError('Realistic garment generation cancelled.')
        return
      }
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Realistic garment generation could not complete.'
      setFashnRealismError(message)
    } finally {
      setFashnRealismBusy(false)
    }
  }, [
    fashnPrep,
    fashnPrepBusy,
    fashnPrepCroquis,
    fashnPrepGarmentDataUrl,
    fashnRealismBusy,
    user?.id,
  ])

  const confirmFashnTryOn = useCallback(async () => {
    if (!user?.id || !fashnPrep || !fashnPrepGarmentDataUrl || !fashnPrepCroquis) return
    if (magicInFlightRef.current || fashnPrepBusy || fashnRealismBusy) return
    if (!fashnPrep.configured || !fashnPrep.live_http) {
      setMagicNotice('Try On is not available yet. Please try again later.')
      return
    }
    if (!fashnRealisticPieces?.length || !fashnRealismJobId) {
      setFashnRealismError('Generate and accept a realistic garment before starting Try On.')
      return
    }
    if (fashnPrep.quality_ok === false) {
      setFashnRealismError(
        fashnPrep.quality_notes || 'Sketch plates are not acceptable for Try On.',
      )
      return
    }
    // Hard fidelity failures cannot be manually overridden.
    if (fashnRealisticPieces.some((p) => p.fidelity && p.fidelity.ok === false)) {
      setFashnRealismError(
        'Fidelity checks failed on a product piece. Regenerate or edit the sketch — Accept cannot override.',
      )
      return
    }
    const useMax = fashnExperimentProvider === 'fashn_max'
    if (useMax && !fashnMaxOwnerAllowed) {
      setFashnRealismError(
        fashnMaxUnavailableReason ||
          'Enhanced Try On is not available yet. Use Standard mode, or try again later.',
      )
      return
    }
    if (!useMax && fashnOwnerExperimentAllowed === false && fashnMaxOwnerAllowed === false) {
      // Ordinary customers never send v1.6 experiment knobs; keep defaults server-side.
    }

    magicInFlightRef.current = true
    setFashnPrepBusy(true)
    setFashnPrepOpen(false)
    setMagicError(null)
    setMagicResult(null)
    setMagicResultMode('try_on')
    setMagicOpen(true)
    setMagicPhase('submitting')
    setMagicStatusHint(
      useMax
        ? `Running Enhanced Try On (${fashnMaxMode} · ${fashnMaxResolution}) — reusing accepted garment…`
        : `Running Standard Try On (${fashnV16Mode}) — reusing accepted garment…`,
    )

    magicAbortRef.current?.abort()
    const controller = new AbortController()
    magicAbortRef.current = controller

    try {
      const live = authoritativeDocRef.current
      const liveFp = draftContentFingerprint(live)
      if (
        live.model !== 'personal' ||
        live.personalCroquisId !== fashnPrepCroquis.croquisId ||
        live.personalCroquisVersion !== fashnPrepCroquis.croquisVersion ||
        liveFp !== fashnPrepCroquis.contentFingerprint
      ) {
        setMagicPhase('failed')
        setMagicError(
          'The personal model or design changed before Try On was confirmed. Your sketch is unchanged.',
        )
        return
      }

      // Server-enforced acceptance stamp (no paid call). Reused for Max — no OpenAI regen.
      await acceptFashnGarmentRealism(fashnRealismJobId, controller.signal)

      const namespace = useMax ? 'fashn_max' : 'fashn'
      const idempotencyKey =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? `try_on:${namespace}:${crypto.randomUUID()}`
          : `try_on:${namespace}:${Date.now()}`
      const designHints = buildTryOnDesignHints({
        strokes: live.strokes,
        fills: live.fills ?? [],
      })
      const job = await enqueuePersonalTryOn({
        croquisId: fashnPrepCroquis.croquisId,
        croquisVersion: fashnPrepCroquis.croquisVersion,
        garmentImageBase64: fashnPrepGarmentDataUrl,
        idempotencyKey,
        designId: designIdRef.current,
        sourceRevision: fashnPrepCroquis.sourceRevision,
        contentFingerprint: fashnPrepCroquis.contentFingerprint,
        consentAcknowledged: true,
        consentVersion: fashnPrep.consent_version,
        designHints,
        provider: useMax ? 'fashn_max' : 'fashn',
        approvedGarmentPieces: fashnRealisticPieces.map((p) => ({
          category: p.category,
          image_base64: p.image_base64,
        })),
        garmentRealismJobId: fashnRealismJobId,
        ...(useMax
          ? {
              fashnMaxGenerationMode: fashnMaxMode,
              fashnMaxResolution,
              fashnMaxPrompt: fashnMaxPrompt || null,
              fashnMaxSeed: 42,
            }
          : fashnOwnerExperimentAllowed
            ? {
                fashnV16Category,
                fashnV16SegmentationFree,
                fashnV16Mode,
                fashnV16Seed,
              }
            : {}),
        signal: controller.signal,
      })
      setMagicJobId(job.id)
      persistMagicJobId(user.id, job.id)
      setFashnPrep(null)
      setFashnPrepGarmentDataUrl(null)
      setFashnPrepCroquis(null)
      setFashnRealisticPieces(null)
      setFashnRealismJobId(null)
      setFashnSelectedAcceptedJobId(null)

      setMagicPhase('polling')
      const settled = await settleMagicJobWithImage(job.id, controller.signal)
      const look = settled.look
      setMagicResult(look)
      if (look.status === 'failed') {
        setMagicPhase('failed')
        setMagicError(look.summary)
        return
      }
      if (settled.lookObjectUrl) {
        magicLookUrlRef.current = settled.lookObjectUrl
        setMagicLookUrl(settled.lookObjectUrl)
      }
      setMagicPhase('ready')
    } catch (err) {
      if (controller.signal.aborted) {
        setMagicPhase('failed')
        setMagicError(
          'Try On wait cancelled. Your sketch and photo are unchanged — recover if the job already finished.',
        )
        return
      }
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Try On could not complete.'
      setMagicPhase('failed')
      setMagicError(message)
    } finally {
      setFashnPrepBusy(false)
      magicInFlightRef.current = false
    }
  }, [
    fashnPrep,
    fashnPrepBusy,
    fashnPrepCroquis,
    fashnPrepGarmentDataUrl,
    fashnRealismBusy,
    fashnRealismJobId,
    fashnRealisticPieces,
    fashnExperimentProvider,
    fashnOwnerExperimentAllowed,
    fashnMaxOwnerAllowed,
    fashnMaxUnavailableReason,
    fashnMaxMode,
    fashnMaxResolution,
    fashnMaxPrompt,
    fashnV16Category,
    fashnV16SegmentationFree,
    fashnV16Mode,
    fashnV16Seed,
    user?.id,
  ])

  const chooseFashionMagic = useCallback(() => {
    setMagicDestinationOpen(false)
    void runMagicPipeline()
  }, [runMagicPipeline])

  const ensureTryOnSexThenRun = useCallback(
    async (provider: 'openai' | 'fashn') => {
      const doc = authoritativeDocRef.current
      const croquisId = doc.personalCroquisId
      if (!croquisId) {
        void runTryOnPipeline(provider)
        return
      }
      try {
        const row = await getPersonalCroquis(croquisId)
        if (row.sex === 'male' || row.sex === 'female') {
          void runTryOnPipeline(provider)
          return
        }
      } catch {
        // If croquis fetch fails, still open the sex prompt so Try On can continue after save.
      }
      setTryOnSexPendingProvider(provider)
      setTryOnSexPromptError(null)
      setTryOnSexPromptBusy(false)
      setMagicDestinationOpen(false)
      setTryOnSexPromptOpen(true)
    },
    [runTryOnPipeline],
  )

  const chooseTryOnPerson = useCallback(() => {
    void ensureTryOnSexThenRun('openai')
  }, [ensureTryOnSexThenRun])

  const chooseFashnTryOn = useCallback(() => {
    void ensureTryOnSexThenRun('fashn')
  }, [ensureTryOnSexThenRun])

  const cancelTryOnSexPrompt = useCallback(() => {
    if (tryOnSexPromptBusy) return
    setTryOnSexPromptOpen(false)
    setTryOnSexPromptError(null)
  }, [tryOnSexPromptBusy])

  const confirmTryOnSex = useCallback(
    async (sex: CroquisSex) => {
      const doc = authoritativeDocRef.current
      const croquisId = doc.personalCroquisId
      if (!croquisId) {
        setTryOnSexPromptError('No Create Model is pinned in Studio.')
        return
      }
      setTryOnSexPromptBusy(true)
      setTryOnSexPromptError(null)
      try {
        await updatePersonalCroquisSex(croquisId, sex)
        setTryOnSexPromptOpen(false)
        void runTryOnPipeline(tryOnSexPendingProvider)
      } catch (err) {
        setTryOnSexPromptError(
          err instanceof ApiError ? err.message : 'Could not save male/female for this model.',
        )
      } finally {
        setTryOnSexPromptBusy(false)
      }
    },
    [runTryOnPipeline, tryOnSexPendingProvider],
  )

  const onMagic = useCallback(() => {
    if (!magicEnabled) {
      setStudioNotice(null)
      setComingSoon(null)
      setMagicNotice(MAGIC_NOTICE)
      return
    }
    if (magicInFlightRef.current || magicBusy) {
      setMagicOpen(true)
      return
    }

    const doc = authoritativeDocRef.current
    const personalEligible =
      doc.model === 'personal' &&
      Boolean(doc.personalCroquisId) &&
      doc.personalCroquisVersion != null &&
      Number.isInteger(doc.personalCroquisVersion) &&
      (doc.personalCroquisVersion as number) >= 1

    if (!personalEligible) {
      // Built-in / no linked original photo: existing Magic only.
      void runMagicPipeline()
      return
    }

    // Personal croquis → destination choice (Fashion Magic vs Try On Person / FASHN).
    setMagicDestinationBusy(true)
    setMagicDestinationOpen(true)
    setMagicTryOnNotice(null)
    setMagicTryOnEstimateCents(null)
    setMagicFashnAvailable(false)
    setMagicOwnerExperimentAvailable(false)
    setMagicFashnEstimatePerCall(null)
    setMagicFashnCombinedEstimateCents(null)
    void (async () => {
      try {
        const preflight = await fetchPersonalTryOnPreflight()
        tryOnPreflightRef.current = preflight
        // Destination dialog already explains Try On Person — no duplicate notice.
        setMagicTryOnNotice(null)
        setMagicTryOnEstimateCents(null)
        const ownerExperiment = Boolean(
          preflight.fashn_owner_experiment_allowed ?? preflight.fashn_max_owner_allowed,
        )
        const fashnOk = Boolean(preflight.fashn_enabled && preflight.fashn_configured)
        // Manual FASHN entry is owner-experiment only; ordinary users use one-button Try On Person.
        setMagicOwnerExperimentAvailable(ownerExperiment && fashnOk)
        setMagicFashnAvailable(ownerExperiment && fashnOk)
        setMagicFashnEstimatePerCall(null)
        setMagicFashnCombinedEstimateCents(null)
      } catch {
        setMagicTryOnNotice(null)
        setMagicTryOnEstimateCents(null)
        setMagicFashnAvailable(false)
        setMagicOwnerExperimentAvailable(false)
        setMagicFashnCombinedEstimateCents(null)
      } finally {
        setMagicDestinationBusy(false)
      }
    })()
  }, [magicBusy, magicEnabled, runMagicPipeline])

  const recoverDualMagicOperation = useCallback(
    async (frontJobId: string, backJobId: string, signal: AbortSignal) => {
      setMagicDualActive(true)
      setMagicFront({ ...emptyMagicSide(), phase: 'polling' })
      setMagicBack({ ...emptyMagicSide(), phase: 'polling' })
      const [frontSettled, backSettled] = await Promise.all([
        settleMagicJobWithImage(frontJobId, signal),
        settleMagicJobWithImage(backJobId, signal),
      ])
      const applySide = (
        side: StudioPaperSide,
        settled: Awaited<ReturnType<typeof settleMagicJobWithImage>>,
      ): MagicSidePanelState => {
        const failed = settled.look.status === 'failed'
        if (settled.lookObjectUrl) {
          magicSideLookUrlsRef.current[side] = settled.lookObjectUrl
        }
        return {
          phase: failed ? 'failed' : 'ready',
          result: settled.look,
          lookObjectUrl: settled.lookObjectUrl,
          sketchObjectUrl: magicSideSketchUrlsRef.current[side],
          error: failed ? settled.look.summary : null,
          canRetry: failed,
        }
      }
      const nextFront = applySide('front', frontSettled)
      const nextBack = applySide('back', backSettled)
      setMagicFront(nextFront)
      setMagicBack(nextBack)
      const primary = activeSide === 'back' ? nextBack : nextFront
      setMagicResult(primary.result)
      if (primary.lookObjectUrl) {
        magicLookUrlRef.current = primary.lookObjectUrl
        setMagicLookUrl(primary.lookObjectUrl)
      }
      setMagicPhase('ready')
      if (nextFront.phase === 'ready' || nextBack.phase === 'ready') {
        refreshStarsAfterBillableMagicSuccess()
      }
    },
    [activeSide, refreshStarsAfterBillableMagicSuccess],
  )

  const recoverLastMagic = useCallback(() => {
    if (!user?.id) return
    if (magicInFlightRef.current) {
      setMagicOpen(true)
      return
    }
    const storedOp = readMagicOperation(user.id)
    const legacyJobId = magicJobId || readMagicJobId(user.id)
    // Dual ops persist operationId before enqueue; job ids may be missing if the
    // POST response was lost — still open recovery and resolve via operations API.
    if (!storedOp?.operationId && !legacyJobId) {
      setMagicError('No previous Magic job to recover.')
      setMagicPhase('failed')
      setMagicOpen(true)
      return
    }
    magicInFlightRef.current = true
    setMagicOpen(true)
    setMagicPhase('polling')
    setMagicError(null)
    setStudioNotice(null)
    setComingSoon(null)
    setMagicNotice(null)
    magicAbortRef.current?.abort()
    const controller = new AbortController()
    magicAbortRef.current = controller
    if (storedOp && !isSmartTryOnOperationId(storedOp.operationId)) {
      setMagicOperationId(storedOp.operationId)
    }

    const run = (async () => {
      // #180 — Smart Try-On ops must NOT go through dual Front/Back recovery.
      if (storedOp && isSmartTryOnOperationId(storedOp.operationId)) {
        setMagicResultMode('try_on')
        setMagicDualActive(false)
        const recoverId =
          resolveSmartTryOnRecoverJobId(storedOp) || legacyJobId || null
        if (!recoverId) {
          throw new Error(
            'Smart Try-On is still starting. Wait briefly and recover again — no new generation was started.',
          )
        }
        setMagicJobId(recoverId)
        persistMagicJobId(user.id, recoverId)
        await applySettledMagicJob(recoverId, controller.signal)
        return
      }
      if (storedOp?.operationId) {
        const dual = await resolveDualMagicJobIds(user.id, controller.signal)
        if (dual) {
          setMagicOperationId(dual.operationId)
          setMagicJobId(dual.frontJobId)
          await recoverDualMagicOperation(dual.frontJobId, dual.backJobId, controller.signal)
          return
        }
        // Operation known but jobs not listed yet (delayed) or incomplete — do not
        // fall through to a misleading single-job recover or re-enqueue.
        throw new Error(
          'Magic jobs for this operation are not ready yet. Wait briefly and recover again — no new render was started.',
        )
      }
      await applySettledMagicJob(legacyJobId!, controller.signal)
    })()

    void run
      .catch((err) => {
        if (controller.signal.aborted) return
        setMagicPhase('failed')
        setMagicError(err instanceof Error ? err.message : 'Unable to recover Magic result.')
      })
      .finally(() => {
        magicInFlightRef.current = false
      })
  }, [applySettledMagicJob, magicJobId, recoverDualMagicOperation, user?.id])

  // After refresh, restore the stored job id for "See last result" without enqueue.
  useEffect(() => {
    if (!user?.id) return
    const stored = readMagicJobId(user.id)
    if (stored && !magicJobId) setMagicJobId(stored)
  }, [magicJobId, user?.id])

  const cancelMagicWait = useCallback(() => {
    // Abort local poll AND tell the server to skip Stars for this attempt.
    magicAbortRef.current?.abort()
    void requestCancelInFlightAiJobs()
  }, [requestCancelInFlightAiJobs])

  /**
   * #179 — Verify the try-on job is My Looks–eligible before navigating.
   * Looks are derived from completed jobs (no separate POST). Do not navigate on miss.
   */
  const saveTryOnInMyLooks = useCallback(async (): Promise<string | null> => {
    const lookId =
      magicDualActive && magicOperationId
        ? magicOperationId
        : magicResult?.jobId ?? null
    if (!lookId) {
      setMagicError('Nothing to save yet — wait for a completed preview.')
      return null
    }
    if (magicResult?.experimentMeta?.experiment) {
      setMagicError('These comparison results stay private and are not saved to My Looks.')
      return null
    }
    if (magicResult?.structureRejected) {
      setMagicError('This preview was flagged as unfaithful and cannot be saved to My Looks.')
      return null
    }
    try {
      const record = await getLook(lookId)
      if (!record?.id) {
        setMagicError('Could not confirm this look in My Looks. Try Recover result, then save again.')
        return null
      }
      return record.id
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not save this look. Your preview is still here — try again.'
      setMagicError(message)
      return null
    }
  }, [magicDualActive, magicOperationId, magicResult])

  const downloadMagicLook = useCallback(async (): Promise<'web' | 'gallery' | 'share'> => {
    if (magicDualActive) {
      const side = magicDualViewSide
      const url = magicSideLookUrlsRef.current[side]
      if (!url) throw new Error('Could not download the look image.')
      try {
        const blob = await (await fetch(url)).blob()
        return await saveOrDownloadBlob(blob, exportFilename(`look-${side}`))
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Could not download the look image.'
        setMagicError(message)
        throw err instanceof Error ? err : new Error(message)
      }
    }
    if (!magicLookUrlRef.current) throw new Error('Could not download the look image.')
    try {
      const blob = await (await fetch(magicLookUrlRef.current)).blob()
      return await saveOrDownloadBlob(blob, exportFilename('look'))
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not download the look image.'
      setMagicError(message)
      throw err instanceof Error ? err : new Error(message)
    }
  }, [magicDualActive, magicDualViewSide])

  const downloadMagicSide = useCallback(async (side: StudioPaperSide): Promise<'web' | 'gallery' | 'share'> => {
    const url = magicSideLookUrlsRef.current[side]
    if (!url) throw new Error(`Could not download the ${side} look.`)
    try {
      const blob = await (await fetch(url)).blob()
      return await saveOrDownloadBlob(blob, exportFilename(`look-${side}`))
    } catch (err) {
      const message =
        err instanceof Error ? err.message : `Could not download the ${side} look.`
      setMagicError(message)
      throw err instanceof Error ? err : new Error(message)
    }
  }, [])

  const retryMagicSide = useCallback(
    (side: StudioPaperSide) => {
      if (!user?.id || magicInFlightRef.current) return
      if (!dualMagicEnabled) {
        setComingSoon(FRONT_BACK_MAGIC_COMING_SOON)
        return
      }
      const stored = readMagicOperation(user.id)
      const operationId = magicOperationId ?? stored?.operationId
      if (!operationId || !stored) {
        setMagicError('No Magic operation to retry.')
        return
      }
      const doc = authoritativeDocRef.current
      const liveFingerprint = draftContentFingerprint(doc)
      if (
        typeof stored.contentFingerprint === 'string' &&
        stored.contentFingerprint &&
        liveFingerprint !== stored.contentFingerprint
      ) {
        setMagicError('Sketch changed since Magic started — start a new Front/Back Magic instead of retrying.')
        return
      }
      if (
        typeof stored.sourceRevision === 'number' &&
        doc.clientRevision !== stored.sourceRevision
      ) {
        setMagicError('Sketch changed since Magic started — start a new Front/Back Magic instead of retrying.')
        return
      }
      if (!stored.sharedGarmentSpec) {
        setMagicError('Missing garment identity for retry. Recover the last result or run Magic again.')
        return
      }

      magicInFlightRef.current = true
      setMagicError(null)
      setMagicOpen(true)
      setMagicPhase('polling')
      const setter = side === 'front' ? setMagicFront : setMagicBack
      setter((prev) => ({ ...prev, phase: 'polling', error: null, canRetry: false }))

      magicAbortRef.current?.abort()
      const controller = new AbortController()
      magicAbortRef.current = controller

      void (async () => {
        try {
          const bag =
            side === 'front'
              ? { strokes: doc.strokes, fills: doc.fills ?? [] }
              : doc.back ?? { strokes: [], fills: [] }
          const frontBag = { strokes: doc.strokes, fills: doc.fills ?? [] }
          const [cap, fabricSwatch, frontPairCap] = await Promise.all([
            captureSketchForMagic({
              strokes: bag.strokes,
              fills: bag.fills,
              referenceUrl: referenceUrlForDocument(doc, side),
              referenceOpacity: doc.dimmed ? 0.4 : 1,
            }),
            captureFabricSwatchForMagic(bag.fills),
            // V2-0017: Back retry re-captures Front as pair reference; Front retry skips.
            side === 'back'
              ? captureSketchForMagic({
                  strokes: frontBag.strokes,
                  fills: frontBag.fills,
                  referenceUrl: referenceUrlForDocument(doc, 'front'),
                  referenceOpacity: doc.dimmed ? 0.4 : 1,
                })
              : Promise.resolve(null),
          ])

          // Persist a new per-attempt key before POST so lost responses can replay.
          const idempotencyKey = allocateMagicRetryIdempotencyKey(user.id, side)
          if (!idempotencyKey) {
            throw new Error('Could not allocate a retry idempotency key.')
          }

          let jobId: string
          try {
            const job = await enqueueSketchPolish({
              imageBase64: cap.dataUrl,
              ...(fabricSwatch ? { fabricSwatchBase64: fabricSwatch.dataUrl } : {}),
              ...(side === 'back' && frontPairCap
                ? { pairReferenceBase64: frontPairCap.dataUrl }
                : {}),
              notes:
                side === 'back'
                  ? 'polish concept (BACK AI image) retry — TRUE rear view (figure faces away); match Front garment identity including bottoms when Front has pants/shorts/skirt (no bare legs under a top); continuous back panels (no invented hoodie holes); rear footwear only; preserve sibling Front result; never invent an unrelated bodysuit'
                  : `polish concept (${side}) retry`,
              designId: stored.designId ?? designIdRef.current,
              magic_operation_id: operationId,
              studio_side: side,
              reference_model_id: stored.referenceModelId ?? doc.model,
              idempotency_key: idempotencyKey,
              shared_garment_spec: stored.sharedGarmentSpec,
              source_revision: stored.sourceRevision,
              content_fingerprint: stored.contentFingerprint,
              signal: controller.signal,
            })
            jobId = job.id
            patchMagicOperationJob(user.id, side, job.id, idempotencyKey)
          } catch (err) {
            // Uncertain / lost response: recover latest job for this side — never mint a new key.
            if (
              err instanceof ApiError &&
              (err.status === 0 || err.status >= 500 || err.status === 409)
            ) {
              const listed = await fetchMagicOperationJobs(operationId, controller.signal)
              const mapped = mapMagicOperationJobsBySide(listed.jobs ?? [])
              const recoveredId = side === 'front' ? mapped.frontJobId : mapped.backJobId
              if (!recoveredId) throw err
              jobId = recoveredId
              patchMagicOperationJob(user.id, side, recoveredId, idempotencyKey)
            } else {
              throw err
            }
          }

          const settled = await settleMagicJobWithImage(jobId, controller.signal)
          const failed = settled.look.status === 'failed'
          if (magicSideLookUrlsRef.current[side]) {
            URL.revokeObjectURL(magicSideLookUrlsRef.current[side]!)
          }
          if (settled.lookObjectUrl) magicSideLookUrlsRef.current[side] = settled.lookObjectUrl
          const next: MagicSidePanelState = {
            phase: failed ? 'failed' : 'ready',
            result: settled.look,
            lookObjectUrl: settled.lookObjectUrl,
            sketchObjectUrl: magicSideSketchUrlsRef.current[side],
            error: failed ? settled.look.summary : null,
            canRetry: failed,
          }
          setter(next)
          if (magicDualViewSide === side) {
            setMagicResult(settled.look)
            if (settled.lookObjectUrl) {
              magicLookUrlRef.current = settled.lookObjectUrl
              setMagicLookUrl(settled.lookObjectUrl)
            }
          }
          setMagicPhase('ready')
          if (!failed) refreshStarsAfterBillableMagicSuccess()
        } catch (err) {
          if (controller.signal.aborted) return
          const message = err instanceof Error ? err.message : 'Retry failed.'
          setter((prev) => ({
            ...prev,
            phase: 'failed',
            error: message,
            canRetry: true,
          }))
          setMagicError(message)
          setMagicPhase('ready')
        } finally {
          magicInFlightRef.current = false
        }
      })()
    },
    [
      dualMagicEnabled,
      magicDualViewSide,
      magicOperationId,
      referenceUrlForDocument,
      refreshStarsAfterBillableMagicSuccess,
      user?.id,
    ],
  )

  const backToSketchFromMagic = useCallback(() => {
    closeMagicPanel()
    // Keep job id for recovery; never clear strokes — original sketch remains.
  }, [closeMagicPanel])

  useEffect(() => {
    return () => {
      magicAbortRef.current?.abort()
      if (magicLookUrlRef.current) URL.revokeObjectURL(magicLookUrlRef.current)
      if (magicSketchUrlRef.current) URL.revokeObjectURL(magicSketchUrlRef.current)
    }
  }, [])

  const onLogout = useCallback(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
    if (cloudDirtyRef.current || saveStatus === 'pending' || saveStatus === 'local-only') {
      void flushCloudSave()
    }
    logout()
    navigate('/login', { replace: true })
  }, [flushCloudSave, logout, navigate, saveStatus])

  const setBrushSizePx = useCallback((px: number) => {
    const next = snapBrushSizePx(px)
    setBrushSizePxState(next)
    setSizeByKind((prev) => ({
      ...prev,
      [brushEngine.brushKind]: next,
    }))
  }, [brushEngine.brushKind])

  const setSizeId = useCallback((id: BrushSizeId) => {
    const next = BRUSH_SIZES[id]
    setBrushSizePxState(next)
    setSizeByKind((prev) => ({
      ...prev,
      [brushEngine.brushKind]: next,
    }))
  }, [brushEngine.brushKind])

  const nudgeBrushSizePx = useCallback((deltaSteps: number) => {
    setBrushSizePxState((prev) => {
      const next = snapBrushSizePx(prev + deltaSteps * 0.25)
      setSizeByKind((sizes) => ({
        ...sizes,
        [brushEngine.brushKind]: next,
      }))
      return next
    })
  }, [brushEngine.brushKind])

  const setBrushOpacity = useCallback((value: number) => {
    const clamped = Math.min(1, Math.max(0.05, value))
    setOpacity(clamped)
  }, [])

  const setBrushKind = useCallback((kind: BrushKind) => {
    setBrushEngine((prev) => ({ ...prev, ...defaultsForBrushKind(kind) }))
    setSizeByKind((prev) => {
      const remembered = prev[kind]
      const nextSize =
        typeof remembered === 'number' && Number.isFinite(remembered)
          ? snapBrushSizePx(remembered)
          : snapBrushSizePx(defaultSizeForBrushKind(kind))
      setBrushSizePxState(nextSize)
      return { ...prev, [kind]: nextSize }
    })
  }, [])

  const patchBrushEngine = useCallback((patch: Partial<BrushEngineState>) => {
    setBrushEngine((prev) => ({ ...prev, ...patch }))
  }, [])

  const selectColor = useCallback((next: string) => {
    const hex = next.toUpperCase()
    setColor(hex)
    setFillStyle(solidStyle(hex))
  }, [])

  const setColorHex = useCallback((raw: string) => {
    const hex = raw.trim()
    if (!/^#([0-9a-fA-F]{6})$/.test(hex)) return false
    selectColor(hex)
    return true
  }, [selectColor])

  const selectFillStyle = useCallback((style: FillStyle) => {
    setFillStyle(style)
    if (style.kind === 'solid') {
      setColor(style.color)
      return
    }
    // Fabric / uploaded fabric / gradient selections imply Fill for the next tap.
    setTool('fill')
  }, [])

  const showComingSoon = useCallback((label: string) => {
    setMagicNotice(null)
    setStudioNotice(null)
    setComingSoon(`${label} — coming later`)
  }, [])

  const resumePendingOpenAfterConflict = useCallback(() => {
    const pending = pendingOpenAfterConflictRef.current
    if (!pending) return
    pendingOpenAfterConflictRef.current = null
    // Let conflict UI clear and synced refs settle before replacing the draft.
    queueMicrotask(() => performOpenRef.current(pending))
  }, [])

  const resolveConflictKeepLocal = useCallback(() => {
    if (!draftConflict || !user?.id || conflictResolveInFlightRef.current) return
    const prompt = draftConflict
    conflictOpenRef.current = true
    conflictResolveInFlightRef.current = true
    void (async () => {
      setSaveStatus('saving')
      setSaveError(null)
      // Keep the live canvas (authoritative), not a possibly stale in-flight
      // snapshot captured when the conflict opened — preserves the selected
      // model / strokes / Front-Back after a model-switch race.
      const live = authoritativeDocRef.current
      const localToKeep =
        live.clientRevision >= prompt.local.clientRevision ? live : prompt.local
      try {
        const result = await commitKeepDeviceChoice({
          userId: user.id,
          designId: prompt.designId,
          local: localToKeep,
          server: prompt.server,
          serverRevision: prompt.server.clientRevision,
        })
        if (result.ok) {
          const kept =
            result.keptLocal ??
            prepareKeepDeviceDocument(localToKeep, prompt.server, prompt.server.clientRevision)
          // persistStudioDraft already verified the cloud ACK fingerprint. Do not
          // re-prepare + re-compare here — a second prepare can diverge after OCC
          // retries (serverBack merge) and falsely surface Save failed while the
          // PUT already succeeded (Android Create Keep stuck loop).
          conflictOpenRef.current = false
          authoritativeDocRef.current = kept
          designIdRef.current = result.designId
          syncedRevisionRef.current = result.syncedRevision
          syncedFingerprintRef.current = result.fingerprint
          applyDocument(kept, result.designId)
          setDraftConflict(null)
          setSaveStatus('saved')
          resumePendingOpenAfterConflict()
          return
        }
        conflictOpenRef.current = true
        if (result.conflict) {
          // Genuine concurrent cloud advance — renew choice; never blind-overwrite.
          pendingOpenAfterConflictRef.current = null
          setDraftConflict(result.conflict)
          setSaveError(result.error)
          setSaveStatus('error')
          return
        }
        setSaveError(result.error)
        setSaveStatus('error')
      } finally {
        conflictResolveInFlightRef.current = false
      }
    })()
  }, [applyDocument, draftConflict, resumePendingOpenAfterConflict, user?.id])

  const resolveConflictUseServer = useCallback(() => {
    if (!draftConflict || !user?.id || conflictResolveInFlightRef.current) return
    const prompt = draftConflict
    conflictOpenRef.current = true
    conflictResolveInFlightRef.current = true
    void (async () => {
      setSaveStatus('saving')
      setSaveError(null)
      try {
        const replaced = await commitUseCloudChoice({
          userId: user.id,
          designId: prompt.designId,
          server: prompt.server,
        })
        if (!replaced.ok) {
          conflictOpenRef.current = true
          setSaveError(replaced.error)
          setSaveStatus('error')
          return
        }
        conflictOpenRef.current = false
        authoritativeDocRef.current = prompt.server
        designIdRef.current = prompt.designId
        syncedRevisionRef.current = prompt.server.clientRevision
        syncedFingerprintRef.current = draftContentFingerprint(documentForCloud(prompt.server))
        applyDocument(prompt.server, prompt.designId)
        setDraftConflict(null)
        setSaveStatus('saved')
        resumePendingOpenAfterConflict()
      } finally {
        conflictResolveInFlightRef.current = false
      }
    })()
  }, [applyDocument, draftConflict, resumePendingOpenAfterConflict, user?.id])

  const resolveDamagedCloudContinueLocal = useCallback(() => {
    if (!damagedCloud) return
    damagedCloudBlockRef.current = true
    setDamagedCloudDialogOpen(false)
    setSaveStatus(damagedCloud.hasLocalRecovery ? 'local-only' : 'idle')
    publishStudioNotice(
      'Automatic cloud sync remains paused. The damaged private draft was not changed. Open recovery again when you are ready to replace it deliberately.',
    )
  }, [damagedCloud, publishStudioNotice])

  const reopenDamagedCloudRecovery = useCallback(() => {
    if (!damagedCloud) return
    setDamagedCloudDialogOpen(true)
  }, [damagedCloud])

  const resolveDamagedCloudReplaceCloud = useCallback(() => {
    if (!damagedCloud || !user?.id) return
    const localDoc = authoritativeDocRef.current
    if (!documentHasAnyInk(localDoc) && !damagedCloud.hasLocalRecovery) {
      setSaveError('Add or restore a sketch on this device before replacing the damaged cloud draft.')
      return
    }
    const expectedRevision = damagedCloud.expectedRevision
    if (expectedRevision == null) {
      setSaveError(
        'Could not determine the cloud draft revision for a safe replace. The damaged cloud copy was left unchanged.',
      )
      return
    }
    damagedCloudBlockRef.current = true
    void (async () => {
      setSaveStatus('saving')
      setSaveError(null)
      const result = await commitReplaceDamagedCloudDraft({
        userId: user.id,
        designId: damagedCloud.designId,
        local: localDoc,
        expectedRevision,
      })
      if (result.ok) {
        damagedCloudBlockRef.current = false
        setDamagedCloud(null)
        setDamagedCloudDialogOpen(false)
        authoritativeDocRef.current = result.document
        designIdRef.current = result.designId
        syncedRevisionRef.current = result.syncedRevision
        syncedFingerprintRef.current = result.fingerprint
        applyDocument(result.document, result.designId)
        setSaveStatus('saved')
        publishStudioNotice('Damaged cloud draft was replaced with this device’s copy after your confirmation.')
        return
      }
      damagedCloudBlockRef.current = true
      setSaveError(result.error)
      setSaveStatus(result.localPersisted ? 'local-only' : 'error')
      if (result.conflict) {
        conflictOpenRef.current = true
        setDraftConflict(result.conflict)
      }
    })()
  }, [applyDocument, damagedCloud, publishStudioNotice, user?.id])

  /** Export the authoritative document (plus any session-only custom reference) as PNG. */
  const exportSidePng = useCallback(
    async (side: StudioPaperSide | 'visible' | 'sheet') => {
      if (exportingRef.current) return
      exportingRef.current = true
      setExporting(true)
      const doc = authoritativeDocRef.current
      const visibleSide = normalizeActiveSide(doc)
      const targetSide = side === 'visible' ? visibleSide : side
      try {
        if (side === ('sheet' as const) && frontBackEnabled && documentHasAnyInk(doc)) {
          const backBag = doc.back ?? { strokes: [], fills: [] }
          const { blob, referenceIncluded } = await exportFrontBackSheetPng({
            front: {
              strokes: doc.strokes,
              fills: doc.fills ?? [],
              referenceUrl: referenceUrlForDocument(doc, 'front'),
              referenceOpacity: doc.dimmed ? 0.4 : 1,
            },
            back: {
              strokes: backBag.strokes,
              fills: backBag.fills ?? [],
              referenceUrl: referenceUrlForDocument(doc, 'back'),
              referenceOpacity: doc.dimmed ? 0.4 : 1,
            },
          })
          await saveOrDownloadBlob(
            blob,
            exportFilename(null).replace('.png', '-front-back.png'),
          )
          publishStudioNotice(
            referenceIncluded
              ? 'Front + back sheet exported. Check your downloads.'
              : EXPORT_NO_REFERENCE,
          )
          return
        }
        const bag =
          targetSide === 'back'
            ? doc.back ?? { strokes: [], fills: [] }
            : { strokes: doc.strokes, fills: doc.fills ?? [] }
        const refSide: StudioPaperSide = targetSide === 'back' ? 'back' : 'front'
        const pinPending =
          doc.model === 'personal' &&
          Boolean(doc.personalCroquisId) &&
          doc.personalCroquisVersion != null &&
          refSide === 'front' &&
          !personalUnderlayMatchesPin
        const { blob, referenceIncluded } = await exportSketchPng({
          strokes: bag.strokes,
          fills: bag.fills,
          referenceUrl: referenceUrlForDocument(doc, refSide),
          referenceOpacity: doc.dimmed ? 0.4 : 1,
        })
        const suffix =
          side === 'back' ? '-back' : side === 'front' ? '-front' : ''
        await saveOrDownloadBlob(
          blob,
          exportFilename(null).replace('.png', `${suffix}.png`),
        )
        const wantedReference = referenceUrlForDocument(doc, refSide) !== null
        publishStudioNotice(
          pinPending
            ? 'PNG exported without My Model underlay — the pinned version is still loading or unavailable. Ink was not altered.'
            : wantedReference && !referenceIncluded
              ? EXPORT_NO_REFERENCE
              : 'PNG exported. Check your downloads.',
        )
      } catch (err) {
        if (err instanceof FabricAssetLoadError) {
          publishStudioNotice(
            'A custom fabric in this sketch could not be loaded. Check your connection or re-upload the fabric, then export again.',
          )
        } else {
          publishStudioNotice(EXPORT_FAILED)
        }
      } finally {
        exportingRef.current = false
        setExporting(false)
      }
    },
    [frontBackEnabled, personalUnderlayMatchesPin, publishStudioNotice, referenceUrlForDocument],
  )

  const exportPng = useCallback(async () => {
    await exportSidePng('visible')
  }, [exportSidePng])

  const beginSaveDesign = useCallback(() => {
    if (!ready || saveInFlightRef.current) return
    const doc = authoritativeDocRef.current
    if (!documentHasAnyInk(doc)) {
      publishStudioNotice('Draw something before saving a design.')
      return
    }
    pendingSaveRef.current = {
      saveRequestId: createSaveRequestId(),
      snapshot: snapshotFromDocument(doc),
      sourceRevision: syncedRevisionRef.current,
      uncertain: false,
    }
    setSaveDesignDialog({
      defaultTitle: defaultDesignTitle(),
      saving: false,
      error: null,
      customReferenceOmitted: doc.model === 'custom',
    })
  }, [publishStudioNotice, ready])

  const cancelSaveDesign = useCallback(() => {
    if (saveInFlightRef.current) return
    pendingSaveRef.current = null
    setSaveDesignDialog(null)
  }, [])

  const confirmSaveDesign = useCallback(
    async (rawTitle: string) => {
      const pending = pendingSaveRef.current
      if (!pending || !user?.id || saveInFlightRef.current) return
      const validated = validateDesignTitle(rawTitle)
      if (!validated.ok) {
        setSaveDesignDialog((prev) => (prev ? { ...prev, error: validated.message } : prev))
        return
      }
      saveInFlightRef.current = true
      setSaveDesignDialog((prev) => (prev ? { ...prev, saving: true, error: null } : prev))
      try {
        const result = await saveDesignSnapshot({
          ownerId: user.id,
          title: validated.title,
          snapshot: pending.snapshot,
          saveRequestId: pending.saveRequestId,
          sourceRevision: pending.sourceRevision,
          previousAttemptUncertain: pending.uncertain,
        })
        if (result.ok) {
          pendingSaveRef.current = null
          setSaveDesignDialog(null)
          setLibraryVersion((v) => v + 1)
          publishStudioNotice(
            `Saved “${result.record.title}” to My Designs. Your Studio sketch is unchanged.`,
          )
          return
        }
        pending.uncertain = pending.uncertain || result.outcomeUncertain
        setSaveDesignDialog((prev) =>
          prev ? { ...prev, saving: false, error: result.error } : prev,
        )
      } finally {
        saveInFlightRef.current = false
      }
    },
    [publishStudioNotice, user?.id],
  )

  /** The working copy matches the last server-acknowledged revision, with nothing queued. */
  const workingCopyState = useCallback((): 'clean' | 'clean-empty' | 'unsynced' | 'conflict' => {
    if (conflictOpenRef.current || damagedCloudBlockRef.current) return 'conflict'
    if (!bootedRef.current) return 'unsynced'
    if (cloudDirtyRef.current || cloudInFlightRef.current > 0) return 'unsynced'
    const doc = authoritativeDocRef.current
    if (designIdRef.current === null) {
      return documentHasAnyInk(doc) ? 'unsynced' : 'clean-empty'
    }
    if (syncedRevisionRef.current === null) return 'unsynced'
    return syncedFingerprintRef.current === draftContentFingerprint(documentForCloud(doc))
      ? 'clean'
      : 'unsynced'
  }, [])

  const finishOpen = useCallback(
    (record: SavedDesignRecord, doc: StudioDraftDocument, designId: string, syncedRevision: number) => {
      applyDocument(doc, designId)
      syncedRevisionRef.current = syncedRevision
      syncedFingerprintRef.current = draftContentFingerprint(documentForCloud(doc))
      localPersistedFpRef.current = draftContentFingerprint(doc)
      cloudDirtyRef.current = false
      setSaveStatus('saved')
      setSaveError(null)
      setOpenDesign(null)
      publishStudioNotice(
        `Opened “${record.title}” in Studio. The saved design stays unchanged.${
          record.snapshot.model === 'custom' ? OPEN_CUSTOM_REFERENCE_NOTE : ''
        }`,
      )
      navigate('/studio')
    },
    [applyDocument, navigate, publishStudioNotice],
  )

  /**
   * Replace the singleton working draft's content with a saved snapshot.
   * Runs on the serialized save chain, writes the server first with the last acknowledged
   * revision as the OCC token, and only then updates the editor and IndexedDB.
   * Any failure leaves the editor, IndexedDB and the server draft as they were.
   */
  const performOpen = useCallback(
    (record: SavedDesignRecord) => {
      if (!user?.id || openingRef.current) return
      const userId = user.id
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      setOpenDesign({ phase: 'opening', record })

      const op = async () => {
        const state = workingCopyState()
        if (state === 'conflict') {
          setOpenDesign({ phase: 'conflict', record })
          return
        }
        if (state === 'unsynced') {
          setOpenDesign({
            phase: 'unsynced',
            record,
            message: 'Your Studio sketch changed before the design could be opened.',
          })
          if (cloudDirtyRef.current) scheduleCloudSaveRef.current()
          return
        }
        openingRef.current = true
        // No known draft id: createOnly creates, recovers identical content, or conflicts —
        // never overwrites another device's draft. No separate list preflight: that blocked
        // same-content recovery after a committed create whose response was lost.
        const createOnly = designIdRef.current === null
        try {
          const current = authoritativeDocRef.current
          const next = workingDocumentFromSnapshot({
            current,
            serverRevision: syncedRevisionRef.current,
            snapshot: record.snapshot,
          })
          const nextCloudFp = draftContentFingerprint(documentForCloud(next))
          const result = await persistStudioDraft({
            userId,
            designId: designIdRef.current,
            document: next,
            fingerprint: nextCloudFp,
            lastSyncedFingerprint: null,
            expectedRevision: syncedRevisionRef.current,
            skipLocalWrite: true,
            createOnly,
          })
          if (result.ok) {
            finishOpen(record, next, result.designId, result.syncedRevision)
            return
          }
          if (result.conflict) {
            const server = result.conflict.server
            if (draftContentFingerprint(documentForCloud(server)) === nextCloudFp) {
              // An earlier attempt reached the server but its response was lost.
              const local = await persistLocalRecovery({
                userId,
                designId: result.conflict.designId,
                document: server,
                syncedRevision: server.clientRevision,
              })
              if (!local.ok) {
                setOpenDesign({
                  phase: 'error',
                  designId: record.id,
                  record,
                  canRetry: true,
                  message: local.error,
                })
                return
              }
              finishOpen(record, server, result.conflict.designId, server.clientRevision)
              return
            }
            // Replace-and-open already confirmed — rebase the opened design above the
            // divergent cloud draft. Never open the Keep/Use-cloud loop here (that left
            // the old sketch and could resume forever on sticky OCC races).
            pendingOpenAfterConflictRef.current = null
            const openedAboveServer = workingDocumentFromSnapshot({
              current: server,
              serverRevision: server.clientRevision,
              snapshot: record.snapshot,
            })
            const forced = await commitKeepDeviceChoice({
              userId,
              designId: result.conflict.designId,
              local: openedAboveServer,
              server,
              serverRevision: server.clientRevision,
            })
            if (forced.ok) {
              // Prefer the exact OCC-winning payload; never re-prepare against a
              // stale pre-retry server snapshot (same Keep Save-failed footgun).
              const useDoc =
                forced.keptLocal ??
                prepareKeepDeviceDocument(
                  openedAboveServer,
                  server,
                  server.clientRevision,
                )
              const local = await persistLocalRecovery({
                userId,
                designId: forced.designId,
                document: useDoc,
                syncedRevision: forced.syncedRevision,
              })
              if (!local.ok) {
                setOpenDesign({
                  phase: 'error',
                  designId: record.id,
                  record,
                  canRetry: true,
                  message: local.error,
                })
                return
              }
              conflictOpenRef.current = false
              setDraftConflict(null)
              finishOpen(record, useDoc, forced.designId, forced.syncedRevision)
              return
            }
            setOpenDesign({
              phase: 'error',
              designId: record.id,
              record,
              canRetry: true,
              message:
                forced.error ||
                'Could not open this design over your working draft. Resolve any draft conflict in Studio, then try again.',
            })
            return
          }
          // Network / 5xx: the server write may have committed before the response was lost.
          setOpenDesign({
            phase: 'error',
            designId: record.id,
            record,
            canRetry: true,
            message: `${result.error} Whether the server draft changed could not be confirmed. Studio on this device was left unchanged. Try again — FashionRise will reconcile safely.`,
          })
        } catch {
          setOpenDesign({
            phase: 'error',
            designId: record.id,
            record,
            canRetry: true,
            message:
              'Could not reach FashionRise. Whether the server draft changed could not be confirmed. Studio on this device was left unchanged. Try again — FashionRise will reconcile safely.',
          })
        } finally {
          openingRef.current = false
        }
      }

      saveChainRef.current = saveChainRef.current.then(op, op)
    },
    [finishOpen, navigate, publishStudioNotice, user?.id, workingCopyState],
  )

  const evaluateOpen = useCallback(
    (record: SavedDesignRecord) => {
      const state = workingCopyState()
      if (state === 'conflict') {
        pendingOpenAfterConflictRef.current = record
        setOpenDesign({ phase: 'conflict', record })
      } else if (state === 'unsynced') {
        setOpenDesign({
          phase: 'unsynced',
          record,
          message: !bootedRef.current
            ? 'Studio is still restoring your working draft.'
            : 'Your Studio sketch has changes that are not saved to your account yet.',
        })
      } else if (
        !documentHasAnyInk(authoritativeDocRef.current)
      ) {
        performOpen(record)
      } else {
        setOpenDesign({ phase: 'confirm', record })
      }
    },
    [performOpen, workingCopyState],
  )

  performOpenRef.current = performOpen

  const requestOpenDesign = useCallback(
    async (designId: string) => {
      if (!user?.id || openingRef.current) return
      const token = ++openRequestRef.current
      setOpenDesign({ phase: 'loading', designId })
      const fetched = await fetchSavedDesign(user.id, designId)
      if (token !== openRequestRef.current) return
      if (!fetched.ok) {
        setOpenDesign({
          phase: 'error',
          designId,
          record: null,
          canRetry: fetched.reason === 'network',
          message: fetched.error,
        })
        return
      }
      evaluateOpen(fetched.record)
    },
    [evaluateOpen, user?.id],
  )

  const retryOpenDesign = useCallback(async () => {
    const current = openDesign
    if (!current) return
    if (current.phase === 'unsynced') {
      const token = ++openRequestRef.current
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
      if (bootedRef.current && !conflictOpenRef.current) await flushCloudSave()
      else await saveChainRef.current
      if (token !== openRequestRef.current) return
      evaluateOpen(current.record)
      return
    }
    if (current.phase === 'error' && current.canRetry) {
      if (current.record) evaluateOpen(current.record)
      else await requestOpenDesign(current.designId)
    }
  }, [evaluateOpen, flushCloudSave, openDesign, requestOpenDesign])

  const confirmOpenDesign = useCallback(() => {
    if (openDesign?.phase === 'confirm') performOpen(openDesign.record)
  }, [openDesign, performOpen])

  const cancelOpenDesign = useCallback(() => {
    if (openDesign?.phase === 'opening') return
    openRequestRef.current += 1
    pendingOpenAfterConflictRef.current = null
    setOpenDesign(null)
  }, [openDesign])

  /** Close the open prompt but keep the pending design for after conflict resolve. */
  const continueOpenAfterConflictInStudio = useCallback(() => {
    if (openDesign?.phase === 'opening') return
    openRequestRef.current += 1
    setOpenDesign(null)
  }, [openDesign])

  const saveStatusLabel = useMemo(() => {
    switch (saveStatus) {
      case 'restoring':
        return 'Restoring draft…'
      case 'pending':
        return 'Saving on this device…'
      case 'saving':
        return 'Saving…'
      case 'saved':
        return 'Saved'
      case 'error':
        return 'Save failed'
      case 'local-only':
        return 'Saved on this device'
      case 'idle':
        return 'Ready'
      default:
        return 'Ready'
    }
  }, [saveStatus])

  const openCroquisWizard = useCallback(() => {
    setCroquisWizardOpen(true)
  }, [])

  const closeCroquisWizard = useCallback(() => {
    setCroquisWizardOpen(false)
  }, [])

  /**
   * Pin an accepted personal croquis version as the Studio underlay (exact id+version).
   * One atomic document commit — skip the React mirror echo so A→B is a single revision.
   */
  const applyPersonalCroquisPin = useCallback(
    (croquisId: string, version: number, clearStrokes: boolean) => {
      setPersonalPinPrompt(null)
      setCroquisWizardOpen(false)
      // Already on this exact accepted pin — still coerce Front + ensure underlay (V2-0034).
      if (
        model === 'personal' &&
        personalCroquisId === croquisId &&
        personalCroquisVersion === version &&
        !(clearStrokes && designHasInk())
      ) {
        if (activeSide !== 'front') {
          skipNextAutosaveRef.current = true
          setActiveSide('front')
          commitFromEditor({ activeSide: 'front' })
          publishStudioNotice('Switched to Front — My Model is front-only.')
        }
        // Re-fetch underlay if it never painted (e.g. stuck after create → Use in Studio).
        if (!personalObjectUrl || personalUnavailable) {
          setPersonalUnavailable(false)
          personalLoadGenRef.current += 1
          setPersonalUnderlayReloadToken((n) => n + 1)
        }
        return
      }
      // Invalidate any prior underlay synchronously so A→B never paints A's PNG as B.
      personalLoadGenRef.current += 1
      skipNextAutosaveRef.current = true
      setPersonalObjectUrl(null)
      setPersonalUnderlayIdentity(null)
      setPersonalUnavailable(false)
      setPersonalCroquisId(croquisId)
      setPersonalCroquisVersion(version)
      // V2-0034: personal is FRONT-only — always land on Front (Back bags preserved unless clearing).
      setActiveSide('front')
      setPersonalUnderlayReloadToken((n) => n + 1)
      if (clearStrokes && designHasInk()) {
        historyFront.current.push(artwork())
        historyBack.current.push(artwork())
        setFrontStrokes([])
        setFrontFills([])
        setBackStrokes([])
        setBackFills([])
        syncHistoryFlags()
        setModelState('personal')
        commitFromEditor({
          model: 'personal',
          personalCroquisId: croquisId,
          personalCroquisVersion: version,
          frontStrokes: [],
          frontFills: [],
          backStrokes: [],
          backFills: [],
          activeSide: 'front',
        })
      } else {
        setModelState('personal')
        commitFromEditor({
          model: 'personal',
          personalCroquisId: croquisId,
          personalCroquisVersion: version,
          activeSide: 'front',
        })
      }
      publishStudioNotice('My Model loaded on Front.')
    },
    [
      activeSide,
      artwork,
      commitFromEditor,
      designHasInk,
      model,
      personalCroquisId,
      personalCroquisVersion,
      personalObjectUrl,
      personalUnavailable,
      publishStudioNotice,
      syncHistoryFlags,
    ],
  )

  /** Select a personal croquis pin — prompt Keep/Clear when the canvas already has ink. */
  const requestPersonalCroquisPin = useCallback(
    (croquisId: string, version: number) => {
      // Same pin: still coerce Front + refresh underlay (V2-0034) — no Keep/Clear prompt.
      if (
        model === 'personal' &&
        personalCroquisId === croquisId &&
        personalCroquisVersion === version
      ) {
        applyPersonalCroquisPin(croquisId, version, false)
        return
      }
      if (designHasInk()) {
        setPersonalPinPrompt({ croquisId, version })
        setCroquisWizardOpen(false)
        return
      }
      applyPersonalCroquisPin(croquisId, version, false)
    },
    [applyPersonalCroquisPin, designHasInk, model, personalCroquisId, personalCroquisVersion],
  )

  return {
    user,
    ready,
    frontBackEnabled,
    activeSide,
    rearAvailable,
    changeActiveSide,
    strokes,
    fills,
    tool,
    setTool: selectTool,
    sizeId,
    setSizeId,
    brushSize,
    setBrushSizePx,
    nudgeBrushSizePx,
    opacity,
    setBrushOpacity,
    brushEngine,
    setBrushKind,
    patchBrushEngine,
    color,
    setColor: selectColor,
    setColorHex,
    fillStyle,
    setFillStyle: selectFillStyle,
    model,
    setModel: requestModelChange,
    customUrl: blobUrl ?? customUrl,
    onCustomFile,
    personalCroquisId,
    personalCroquisVersion,
    personalUnavailable,
    reloadPersonalCroquisUnderlay: () => {
      setPersonalUnavailable(false)
      setPersonalObjectUrl(null)
      setPersonalUnderlayIdentity(null)
      personalLoadGenRef.current += 1
      setPersonalUnderlayReloadToken((n) => n + 1)
    },
    personalUnderlayReady: personalUnderlayMatchesPin,
    croquisWizardOpen,
    openCroquisWizard,
    closeCroquisWizard,
    applyPersonalCroquisPin,
    requestPersonalCroquisPin,
    personalPinPrompt,
    confirmPersonalPinKeepStrokes: () =>
      personalPinPrompt
        ? applyPersonalCroquisPin(personalPinPrompt.croquisId, personalPinPrompt.version, false)
        : undefined,
    confirmPersonalPinClearStrokes: () =>
      personalPinPrompt
        ? applyPersonalCroquisPin(personalPinPrompt.croquisId, personalPinPrompt.version, true)
        : undefined,
    cancelPersonalPinSwitch: () => setPersonalPinPrompt(null),
    dimmed,
    setDimmed,
    referenceUrl,
    referenceOpacity,
    onStrokeComplete,
    onRectEraseComplete,
    onFillComplete,
    onFillError,
    fillCloseSmallGaps,
    fillGapHint,
    showCloseSmallGaps,
    armCloseSmallGaps,
    onFillCloseSmallGapsConsumed,
    onEyedropperSample,
    undo,
    redo,
    clear,
    canUndo,
    canRedo,
    onMagic,
    onLogout,
    magicNotice,
    setMagicNotice,
    magicEnabled,
    magicOpen,
    magicPhase,
    magicBusy,
    magicResult,
    magicError,
    magicLookUrl,
    magicSketchUrl,
    magicOriginalPhotoUrl,
    magicResultMode,
    magicDestinationOpen,
    magicDestinationBusy,
    tryOnSexPromptOpen,
    tryOnSexPromptBusy,
    tryOnSexPromptError,
    magicTryOnNotice,
    magicTryOnEstimateCents,
    magicFashnAvailable,
    magicOwnerExperimentAvailable,
    magicFashnEstimatePerCall,
    magicFashnCombinedEstimateCents,
    magicStatusHint,
    fashnPrepOpen,
    fashnPrepBusy,
    fashnPrep,
    fashnRealisticPieces,
    fashnRealismBusy,
    fashnRealismError,
    fashnDetailsOpen,
    toggleFashnDetails,
    fashnOwnerExperimentAllowed,
    fashnMaxOwnerAllowed,
    fashnMaxUnavailableReason,
    fashnExperimentProvider,
    setFashnExperimentProvider,
    fashnMaxMode,
    setFashnMaxMode,
    fashnMaxResolution,
    setFashnMaxResolution,
    fashnMaxPrompt,
    setFashnMaxPrompt,
    fashnMaxPromptOpen,
    setFashnMaxPromptOpen,
    fashnMaxSoftBudgetCredits,
    fashnMaxCreditsBalanced,
    fashnMaxCreditsQuality,
    fashnMaxEstimateBalancedCents,
    fashnMaxEstimateQualityCents,
    fashnV16Category,
    setFashnV16Category,
    fashnV16SegmentationFree,
    setFashnV16SegmentationFree,
    fashnV16Mode,
    setFashnV16Mode,
    fashnV16Seed,
    setFashnV16Seed,
    fashnAcceptedOptions,
    fashnSelectedAcceptedJobId,
    setFashnSelectedAcceptedJobId,
    fashnAcceptedLoadBusy,
    loadAcceptedFashnGarment,
    experimentVerdictBusy,
    setExperimentVerdict,
    generateFashnRealisticGarment,
    cancelFashnPrep,
    confirmFashnTryOn,
    cancelMagicDestination,
    chooseFashionMagic,
    chooseTryOnPerson,
    chooseFashnTryOn,
    cancelTryOnSexPrompt,
    confirmTryOnSex,
    magicCanRecover: Boolean(
      magicJobId ||
        (user?.id &&
          (readMagicJobId(user.id) || Boolean(readMagicOperation(user.id)?.operationId))),
    ),
    closeMagicPanel,
    cancelMagicWait,
    saveTryOnInMyLooks,
    recoverLastMagic,
    downloadMagicLook,
    downloadMagicSide,
    magicDualActive,
    magicOperationId,
    magicDualViewSide,
    setMagicDualViewSide,
    magicFront,
    magicBack,
    retryMagicSide,
    backToSketchFromMagic,
    studioNotice,
    setStudioNotice,
    publishStudioNotice,
    comingSoon,
    setComingSoon,
    showComingSoon,
    magicNoticeText: MAGIC_NOTICE,
    saveStatus,
    saveStatusLabel,
    saveError,
    // Conflict open: Retry means Keep this device (flushCloudSave no-ops while conflictOpenRef).
    retrySave: draftConflict ? resolveConflictKeepLocal : flushCloudSave,
    modelSwitchPrompt,
    confirmModelKeepStrokes: () =>
      modelSwitchPrompt ? commitModelChange(modelSwitchPrompt.next, false) : undefined,
    confirmModelClearStrokes: () =>
      modelSwitchPrompt ? commitModelChange(modelSwitchPrompt.next, true) : undefined,
    cancelModelSwitch: () => setModelSwitchPrompt(null),
    draftConflict,
    resolveConflictKeepLocal,
    resolveConflictUseServer,
    damagedCloud,
    damagedCloudDialogOpen,
    resolveDamagedCloudContinueLocal,
    resolveDamagedCloudReplaceCloud,
    reopenDamagedCloudRecovery,
    exporting,
    exportPng,
    exportSidePng,
    hasBackInk: sideHasInk({ strokes: backStrokes, fills: backFills }),
    saveDesignDialog,
    beginSaveDesign,
    confirmSaveDesign,
    cancelSaveDesign,
    libraryVersion,
    openDesign,
    requestOpenDesign,
    confirmOpenDesign,
    retryOpenDesign,
    cancelOpenDesign,
    continueOpenAfterConflictInStudio,
  }
}

export type StudioEditor = ReturnType<typeof useStudioEditor>
