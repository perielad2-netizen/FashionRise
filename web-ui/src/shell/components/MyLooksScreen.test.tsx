import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MyLooksScreen } from '@/shell/components/MyLooksScreen'
import type { LookRecord } from '@/services/looksApi'

const {
  listLooks,
  updateLook,
  deleteLook,
  fetchJobImageBlob,
  openOrCreateTechpackForLook,
  saveOrDownloadBlob,
  unpublishLookFromRunway,
} = vi.hoisted(() => ({
  listLooks: vi.fn(),
  updateLook: vi.fn(),
  deleteLook: vi.fn(),
  fetchJobImageBlob: vi.fn(),
  openOrCreateTechpackForLook: vi.fn(),
  saveOrDownloadBlob: vi.fn(),
  unpublishLookFromRunway: vi.fn(),
}))

vi.mock('@/services/looksApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/looksApi')>()
  return {
    ...actual,
    listLooks: (...args: unknown[]) => listLooks(...args),
    updateLook: (...args: unknown[]) => updateLook(...args),
    deleteLook: (...args: unknown[]) => deleteLook(...args),
    unpublishLookFromRunway: (...args: unknown[]) => unpublishLookFromRunway(...args),
  }
})

vi.mock('@/services/ai/magicApi', () => ({
  fetchJobImageBlob: (...args: unknown[]) => fetchJobImageBlob(...args),
}))

vi.mock('@/services/techpacksApi', () => ({
  openOrCreateTechpackForLook: (...args: unknown[]) => openOrCreateTechpackForLook(...args),
}))

vi.mock('@/lib/exportCanvas', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/exportCanvas')>()
  return {
    ...actual,
    saveOrDownloadBlob,
  }
})

const LOOK_A: LookRecord = {
  id: 'look-a',
  title: 'Blush gown',
  is_favorite: false,
  is_archived: false,
  kind: 'single',
  created_at: '2026-10-26T12:00:00Z',
  updated_at: '2026-10-26T12:00:00Z',
  front: {
    job_id: 'job-a',
    studio_side: 'front',
    has_image: true,
    summary: 'A soft blush evening look',
    created_at: '2026-10-26T12:00:00Z',
  },
  back: null,
  design_id: null,
  magic_operation_id: null,
}

const LOOK_DUAL: LookRecord = {
  id: 'op-dual',
  title: 'Dual runway',
  is_favorite: true,
  is_archived: false,
  kind: 'dual',
  created_at: '2026-10-26T13:00:00Z',
  updated_at: '2026-10-26T13:00:00Z',
  front: {
    job_id: 'jf',
    studio_side: 'front',
    has_image: true,
    summary: 'Front notes',
    created_at: '2026-10-26T13:00:00Z',
  },
  back: {
    job_id: 'jb',
    studio_side: 'back',
    has_image: true,
    summary: 'Back notes',
    created_at: '2026-10-26T13:01:00Z',
  },
  design_id: null,
  magic_operation_id: 'op-dual',
}

describe('MyLooksScreen', () => {
  beforeEach(() => {
    listLooks.mockReset()
    updateLook.mockReset()
    deleteLook.mockReset()
    unpublishLookFromRunway.mockReset()
    fetchJobImageBlob.mockReset()
    openOrCreateTechpackForLook.mockReset()
    saveOrDownloadBlob.mockReset()
    fetchJobImageBlob.mockResolvedValue(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }))
    saveOrDownloadBlob.mockResolvedValue('gallery')
    openOrCreateTechpackForLook.mockResolvedValue({ id: 'draft-99' })
    // IntersectionObserver may be missing / inert in jsdom — treat as immediately visible.
    // @ts-expect-error test polyfill
    window.IntersectionObserver = class {
      private cb: IntersectionObserverCallback
      constructor(cb: IntersectionObserverCallback) {
        this.cb = cb
      }
      observe(target: Element) {
        this.cb(
          [{ isIntersecting: true, target } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        )
      }
      disconnect() {
        /* noop */
      }
      unobserve() {
        /* noop */
      }
    }
  })

  it('renders gallery cards with Front/Back badges and opens details', async () => {
    listLooks.mockResolvedValue({ items: [LOOK_DUAL, LOOK_A], total: 2, limit: 24, offset: 0 })
    render(<MyLooksScreen onBackToStudio={() => undefined} />)

    expect(screen.getByRole('heading', { level: 1, name: 'My Looks' })).toBeInTheDocument()
    const gallery = await screen.findByRole('list', { name: 'My Looks gallery' })
    const dualCard = within(gallery).getByText('Dual runway').closest('li')
    expect(dualCard).toBeTruthy()
    expect(within(dualCard as HTMLElement).getByText('Front')).toBeInTheDocument()
    expect(within(dualCard as HTMLElement).getByText('Back')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'View details for Dual runway' }))
    const dialog = await screen.findByRole('dialog', { name: 'Dual runway' })
    const overlay = screen.getByTestId('look-detail-overlay')
    expect(overlay.getAttribute('data-portal')).toBe('document-body')
    expect(overlay.parentElement).toBe(document.body)
    expect(within(dialog).getByRole('button', { name: 'Download' })).toBeInTheDocument()
    expect(within(dialog).getByTestId('look-download')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Share' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Publish' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Favorited' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Archive' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Delete Dual runway' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Done' })).toBeNull()
    expect(within(dialog).getByTestId('look-detail-back')).toHaveTextContent(/My Looks/i)
    expect(within(dialog).getByRole('button', { name: 'Back to My Looks' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Close look details' })).toBeInTheDocument()
  })

  it('downloads the active look side and shows Saved to your gallery ✓', async () => {
    saveOrDownloadBlob.mockResolvedValue('gallery')
    listLooks.mockResolvedValue({ items: [LOOK_A], total: 1, limit: 24, offset: 0 })
    render(<MyLooksScreen onBackToStudio={() => undefined} />)
    await screen.findByText('Blush gown')
    fireEvent.click(screen.getByRole('button', { name: 'View details for Blush gown' }))
    const dialog = await screen.findByRole('dialog', { name: 'Blush gown' })
    const downloadBtn = within(dialog).getByTestId('look-download')
    await waitFor(() => expect(downloadBtn).not.toBeDisabled())
    fireEvent.click(downloadBtn)
    await waitFor(() => expect(fetchJobImageBlob).toHaveBeenCalledWith('job-a'))
    await waitFor(() => expect(saveOrDownloadBlob).toHaveBeenCalled())
    await waitFor(() =>
      expect(within(dialog).getByTestId('look-download-notice')).toHaveTextContent(
        'Saved to your gallery ✓',
      ),
    )
  })

  it('does not claim gallery success when only the share sheet opened', async () => {
    saveOrDownloadBlob.mockResolvedValue('share')
    listLooks.mockResolvedValue({ items: [LOOK_A], total: 1, limit: 24, offset: 0 })
    render(<MyLooksScreen onBackToStudio={() => undefined} />)
    await screen.findByText('Blush gown')
    fireEvent.click(screen.getByRole('button', { name: 'View details for Blush gown' }))
    const dialog = await screen.findByRole('dialog', { name: 'Blush gown' })
    const downloadBtn = within(dialog).getByTestId('look-download')
    await waitFor(() => expect(downloadBtn).not.toBeDisabled())
    fireEvent.click(downloadBtn)
    await waitFor(() =>
      expect(within(dialog).getByTestId('look-download-notice')).toHaveTextContent(
        /Opened the system share sheet/,
      ),
    )
    expect(within(dialog).queryByText('Saved to your gallery ✓')).toBeNull()
  })

  it('shows Saving…, blocks repeat taps, then surfaces gallery save errors', async () => {
    let rejectSave: ((err: Error) => void) | undefined
    saveOrDownloadBlob.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectSave = reject
        }),
    )
    listLooks.mockResolvedValue({ items: [LOOK_A], total: 1, limit: 24, offset: 0 })
    render(<MyLooksScreen onBackToStudio={() => undefined} />)
    await screen.findByText('Blush gown')
    fireEvent.click(screen.getByRole('button', { name: 'View details for Blush gown' }))
    const dialog = await screen.findByRole('dialog', { name: 'Blush gown' })
    const downloadBtn = within(dialog).getByTestId('look-download')
    await waitFor(() => expect(downloadBtn).not.toBeDisabled())
    fireEvent.click(downloadBtn)
    fireEvent.click(downloadBtn)
    expect(await within(dialog).findByTestId('look-download-notice')).toHaveTextContent(
      'Saving image…',
    )
    expect(downloadBtn).toBeDisabled()
    expect(within(dialog).getByTestId('look-share')).toBeDisabled()
    expect(saveOrDownloadBlob).toHaveBeenCalledTimes(1)

    rejectSave?.(new Error('Gallery permission denied'))
    await waitFor(() =>
      expect(within(dialog).getByTestId('look-download-notice')).toHaveTextContent(
        'Gallery permission denied',
      ),
    )
  })

  it('favorites and archives from the detail dialog', async () => {
    listLooks.mockResolvedValue({ items: [LOOK_A], total: 1, limit: 24, offset: 0 })
    updateLook
      .mockResolvedValueOnce({ ...LOOK_A, is_favorite: true })
      .mockResolvedValueOnce({ ...LOOK_A, is_favorite: true, is_archived: true })

    render(<MyLooksScreen onBackToStudio={() => undefined} />)
    await screen.findByText('Blush gown')
    fireEvent.click(screen.getByRole('button', { name: 'View details for Blush gown' }))

    fireEvent.click(screen.getByRole('button', { name: 'Favorite' }))
    await waitFor(() => expect(updateLook).toHaveBeenCalledWith('look-a', { is_favorite: true }))

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    await waitFor(() => expect(updateLook).toHaveBeenCalledWith('look-a', { is_archived: true }))
  })

  it('shows empty and error states', async () => {
    listLooks.mockResolvedValueOnce({ items: [], total: 0, limit: 24, offset: 0 })
    const { rerender } = render(<MyLooksScreen onBackToStudio={() => undefined} />)
    expect(await screen.findByText(/No looks here yet/)).toBeInTheDocument()

    listLooks.mockRejectedValueOnce(new Error('offline'))
    rerender(<MyLooksScreen onBackToStudio={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('offline')
  })

  it('filters favorites via toolbar', async () => {
    listLooks.mockResolvedValue({ items: [LOOK_DUAL], total: 1, limit: 24, offset: 0 })
    render(<MyLooksScreen onBackToStudio={() => undefined} />)
    await screen.findByText('Dual runway')
    fireEvent.click(screen.getByRole('tab', { name: 'Favorites' }))
    await waitFor(() =>
      expect(listLooks).toHaveBeenCalledWith(
        expect.objectContaining({ filter: 'favorites' }),
      ),
    )
  })

  it('cancels delete confirmation without calling the API', async () => {
    listLooks.mockResolvedValue({ items: [LOOK_A], total: 1, limit: 24, offset: 0 })
    render(<MyLooksScreen onBackToStudio={() => undefined} />)
    await screen.findByText('Blush gown')
    fireEvent.click(screen.getByRole('button', { name: 'Delete Blush gown' }))
    expect(screen.getByRole('dialog', { name: /Delete “Blush gown”/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog', { name: /Delete “Blush gown”/ })).toBeNull()
    expect(deleteLook).not.toHaveBeenCalled()
    expect(screen.getByText('Blush gown')).toBeInTheDocument()
  })

  it('deletes a look after confirm and removes the card', async () => {
    listLooks.mockResolvedValue({ items: [LOOK_A, LOOK_DUAL], total: 2, limit: 24, offset: 0 })
    deleteLook.mockResolvedValue({ ok: true, alreadyGone: false })
    render(<MyLooksScreen onBackToStudio={() => undefined} />)
    await screen.findByText('Blush gown')
    fireEvent.click(screen.getByRole('button', { name: 'Delete Blush gown' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }))
    await waitFor(() => expect(deleteLook).toHaveBeenCalledWith('look-a'))
    expect(screen.queryByText('Blush gown')).toBeNull()
    expect(screen.getByText('Dual runway')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('permanently deleted')
  })

  it('opens Create Real Design from look details', async () => {
    listLooks.mockResolvedValue({ items: [LOOK_A], total: 1, limit: 24, offset: 0 })
    const onOpenTechpack = vi.fn()
    render(<MyLooksScreen onBackToStudio={() => undefined} onOpenTechpack={onOpenTechpack} />)
    await screen.findByText('Blush gown')
    fireEvent.click(screen.getByRole('button', { name: 'View details for Blush gown' }))
    fireEvent.click(screen.getByRole('button', { name: /Create Real Design/i }))
    await waitFor(() => {
      expect(openOrCreateTechpackForLook).toHaveBeenCalledWith('look-a', 'Blush gown')
      expect(onOpenTechpack).toHaveBeenCalledWith('draft-99')
    })
  })

  it('offers retry when delete fails without claiming success', async () => {
    listLooks.mockResolvedValue({ items: [LOOK_A], total: 1, limit: 24, offset: 0 })
    deleteLook.mockResolvedValue({
      ok: false,
      error: 'Still present',
      outcomeUncertain: false,
      canRetry: true,
    })
    render(<MyLooksScreen onBackToStudio={() => undefined} />)
    await screen.findByText('Blush gown')
    fireEvent.click(screen.getByRole('button', { name: 'Delete Blush gown' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Still present')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.getByText('Blush gown')).toBeInTheDocument()
  })

  it('opens a published look instead of unpublishing it, and removal needs confirmation', async () => {
    const published = { ...LOOK_A, runway_item_id: 'item-77' }
    listLooks.mockResolvedValue({ items: [published], total: 1, limit: 24, offset: 0 })
    unpublishLookFromRunway.mockResolvedValue({ ...published, runway_item_id: null })
    const onOpenFashionRise = vi.fn()
    render(<MyLooksScreen onBackToStudio={() => undefined} onOpenFashionRise={onOpenFashionRise} />)
    await screen.findByText('Blush gown')
    fireEvent.click(screen.getByRole('button', { name: 'View details for Blush gown' }))
    const dialog = await screen.findByRole('dialog', { name: 'Blush gown' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'View on FashionRise' }))
    expect(onOpenFashionRise).toHaveBeenCalledWith('item-77')
    expect(unpublishLookFromRunway).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByTestId('look-remove-fashionrise'))
    const confirm = await screen.findByRole('dialog', { name: 'Remove from FashionRise?' })
    expect(within(confirm).getByText('Your look will stay in My Looks.')).toBeInTheDocument()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(unpublishLookFromRunway).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByTestId('look-remove-fashionrise'))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(unpublishLookFromRunway).toHaveBeenCalledWith('look-a'))
  })

  it('shows real published look stats and opens the public look', async () => {
    const published = {
      ...LOOK_A,
      runway_item_id: 'item-77',
      likes_count: 6,
      rating_average: 8.4,
      rating_count: 3,
      comments_count: 2,
    }
    listLooks.mockResolvedValue({ items: [published, LOOK_DUAL], total: 2, limit: 24, offset: 0 })
    const onOpenFashionRise = vi.fn()
    render(<MyLooksScreen onBackToStudio={() => undefined} onOpenFashionRise={onOpenFashionRise} />)
    const stats = await screen.findByTestId('look-stats-look-a')
    expect(stats).toHaveTextContent('6')
    expect(stats).toHaveTextContent('8.4')
    expect(stats).toHaveTextContent('2')
    expect(screen.queryByTestId('look-stats-op-dual')).toBeNull()
    fireEvent.click(stats)
    expect(onOpenFashionRise).toHaveBeenCalledWith('item-77')
  })

  it('keeps a new published look positive with honest zeros', async () => {
    const published = {
      ...LOOK_A,
      runway_item_id: 'item-new',
      likes_count: 0,
      rating_average: null,
      rating_count: 0,
      comments_count: 0,
    }
    listLooks.mockResolvedValue({ items: [published], total: 1, limit: 24, offset: 0 })
    render(<MyLooksScreen onBackToStudio={() => undefined} />)
    const stats = await screen.findByTestId('look-stats-look-a')
    expect(stats).toHaveTextContent('0')
    expect(stats).toHaveTextContent('—')
    expect(stats).toHaveTextContent('✨ Get some love')
    expect(stats).not.toHaveTextContent('Just published')
  })
})
