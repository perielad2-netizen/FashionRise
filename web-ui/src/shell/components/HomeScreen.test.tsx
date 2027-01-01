import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GalleryItem } from '@/services/galleryApi'
import type { AuthorizedHomeExample } from '@/shell/homeAuthorizedExamples'
import { clearHomeTrendingSession, writeHomeTrendingSession } from '@/shell/homeTrending'
import { HomeScreen } from './HomeScreen'

const { listGallery } = vi.hoisted(() => ({
  listGallery: vi.fn(),
}))

vi.mock('@/config/myCroquisUi', () => ({
  isMyCroquisUiEnabled: () => true,
}))

vi.mock('@/services/galleryApi', () => ({
  listGallery: (...args: unknown[]) => listGallery(...args),
}))

vi.mock('@/hooks/useAuthGalleryImage', () => ({
  useAuthGalleryImage: () => ({ url: 'blob:look', error: null, loading: false }),
}))

function galleryItem(id: string, userId: string, likes: number): GalleryItem {
  return {
    id,
    design_id: null,
    look_id: id,
    user_id: userId,
    title: 'Look',
    image_url: null,
    visibility: 'public',
    rating_average: 4.2,
    rating_count: 4,
    likes_count: likes,
    moderation_status: 'ok',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    username: userId,
  }
}

const fixturePair: AuthorizedHomeExample = {
  id: 'home-fixture',
  title: 'Authorized fixture',
  authorization: {
    source: 'PM unit-test fixture',
    licensedFor: 'home-marketing',
  },
  before: {
    src: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="60" height="80"/>',
    alt: 'Fixture sketch',
    width: 60,
    height: 80,
  },
  after: {
    src: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="60" height="80"/>',
    alt: 'Fixture Magic look',
    width: 60,
    height: 80,
  },
}

describe('HomeScreen', () => {
  beforeEach(() => {
    clearHomeTrendingSession()
    listGallery.mockReset()
    listGallery.mockResolvedValue([])
  })

  it('shows sketch→AI look hero and routes destinations without a logo plate', () => {
    const onNavigate = vi.fn()
    render(<HomeScreen username="Maya Designer" onNavigate={onNavigate} />)

    expect(screen.getByRole('heading', { level: 1, name: /Sketch it\. See it come to life\./i })).toBeInTheDocument()
    expect(screen.queryByText(/Welcome back/i)).not.toBeInTheDocument()
    expect(screen.getByText('Fashion')).toBeInTheDocument()
    expect(screen.getByText('Rise')).toBeInTheDocument()
    expect(
      screen.getByText('Turn your fashion ideas into stunning AI creations.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/jump back into saved/i)).not.toBeInTheDocument()
    expect(screen.getByTestId('home-before-after-gallery')).toBeInTheDocument()
    expect(
      screen.getByTestId('home-gallery-composite-pink-gown-sketch-to-look'),
    ).toBeInTheDocument()
    expect(screen.getByAltText(/One FashionRise hero/i)).toBeInTheDocument()
    expect(document.querySelector('img[src*="fashion_rise_login"]')).toBeNull()
    expect(document.querySelectorAll('[data-testid="home-before-after-gallery"] img')).toHaveLength(
      1,
    )

    const cta = screen.getByTestId('home-start-creating')
    expect(cta).toHaveAccessibleName(/Start creating/i)
    fireEvent.click(cta)
    expect(onNavigate).toHaveBeenCalledWith('create')

    const fashionRise = screen.getByTestId('home-open-fashionrise')
    expect(fashionRise).toHaveAccessibleName(/See Designers’ Magic/i)
    fireEvent.click(fashionRise)
    expect(onNavigate).toHaveBeenCalledWith('fashionrise')

    const destinations = screen.getByRole('navigation', { name: 'Studio destinations' })
    expect(within(destinations).queryByRole('button', { name: /^Create\b/i })).toBeNull()
    expect(within(destinations).queryByRole('button', { name: /FashionRise|Runway/i })).toBeNull()
    fireEvent.click(within(destinations).getByRole('button', { name: /My Designs/i }))
    expect(onNavigate).toHaveBeenCalledWith('designs')
    fireEvent.click(within(destinations).getByRole('button', { name: /My Looks/i }))
    expect(onNavigate).toHaveBeenCalledWith('looks')
    fireEvent.click(within(destinations).getByRole('button', { name: /My Models/i }))
    expect(onNavigate).toHaveBeenCalledWith('croquis')
  })

  it('keeps Start creating when authorized examples are overridden', () => {
    const onNavigate = vi.fn()
    render(
      <HomeScreen
        username="Maya Designer"
        onNavigate={onNavigate}
        homeExamples={[fixturePair]}
      />,
    )

    expect(screen.getByTestId('home-start-creating')).toBeInTheDocument()
    expect(screen.getByTestId('home-before-after-gallery')).toBeInTheDocument()
    expect(screen.getByAltText('Fixture sketch')).toBeInTheDocument()
    expect(screen.getByAltText('Fixture Magic look')).toBeInTheDocument()
  })

  it('shows trending looks with real counts and opens the exact post', async () => {
    listGallery.mockImplementation(async (opts?: { sort?: string }) => {
      const rows =
        opts?.sort === 'newest'
          ? [galleryItem('new-1', 'rio', 1)]
          : [
              galleryItem('hot-1', 'maya', 12),
              { ...galleryItem('hidden-1', 'lee', 99), visibility: 'private' },
            ]
      return rows
    })
    const onNavigate = vi.fn()
    const onOpenFashionRiseItem = vi.fn()
    render(
      <HomeScreen
        username="Maya Designer"
        onNavigate={onNavigate}
        onOpenFashionRiseItem={onOpenFashionRiseItem}
      />,
    )

    expect(await screen.findByTestId('home-trending')).toBeInTheDocument()
    expect(screen.getByTestId('home-trending-likes-hot-1')).toHaveTextContent('❤️ 12')
    expect(screen.getByTestId('home-trending-rating-hot-1')).toHaveTextContent('⭐ 4.2')
    expect(screen.queryByTestId('home-trending-card-hidden-1')).toBeNull()
    fireEvent.click(screen.getByTestId('home-trending-card-hot-1'))
    expect(onOpenFashionRiseItem).toHaveBeenCalledWith('hot-1')
    fireEvent.click(screen.getByTestId('home-trending-see-all'))
    expect(onNavigate).toHaveBeenCalledWith('fashionrise')
  })

  it('hides trending when the gallery is empty or fails', async () => {
    listGallery.mockRejectedValue(new Error('offline'))
    render(<HomeScreen username="Maya Designer" onNavigate={vi.fn()} />)
    await waitFor(() => expect(listGallery).toHaveBeenCalled())
    expect(screen.queryByTestId('home-trending')).toBeNull()
    expect(screen.getByTestId('home-start-creating')).toBeInTheDocument()
  })

  it('does not show stale session looks before the gallery refresh, and drops removed looks', async () => {
    writeHomeTrendingSession('viewer-1', [galleryItem('stale-1', 'maya', 40)])
    const pending: Array<(rows: GalleryItem[]) => void> = []
    listGallery.mockImplementation(
      () =>
        new Promise<GalleryItem[]>((resolve) => {
          pending.push(resolve)
        }),
    )
    render(<HomeScreen username="Maya Designer" viewerId="viewer-1" onNavigate={vi.fn()} />)
    expect(screen.getByTestId('home-start-creating')).toBeInTheDocument()
    expect(screen.queryByTestId('home-trending-card-stale-1')).toBeNull()
    await waitFor(() => expect(pending.length).toBe(2))
    for (const resolve of pending) resolve([galleryItem('fresh-1', 'lee', 3)])
    expect(await screen.findByTestId('home-trending-card-fresh-1')).toBeInTheDocument()
    expect(screen.queryByTestId('home-trending-card-stale-1')).toBeNull()
  })

  it('hides cached trending cards when the refresh fails', async () => {
    writeHomeTrendingSession('viewer-1', [galleryItem('stale-1', 'maya', 40)])
    listGallery.mockRejectedValue(new Error('offline'))
    render(<HomeScreen username="Maya Designer" viewerId="viewer-1" onNavigate={vi.fn()} />)
    await waitFor(() => expect(listGallery).toHaveBeenCalled())
    expect(screen.queryByTestId('home-trending')).toBeNull()
    expect(screen.getByTestId('home-start-creating')).toBeEnabled()
  })

  it('keeps Home usable when sessionStorage is unavailable', async () => {
    const blocked = {
      getItem() {
        throw new Error('sessionStorage unavailable')
      },
      setItem() {
        throw new Error('sessionStorage unavailable')
      },
      removeItem() {
        throw new Error('sessionStorage unavailable')
      },
      clear() {
        throw new Error('sessionStorage unavailable')
      },
      key() {
        throw new Error('sessionStorage unavailable')
      },
      length: 0,
    }
    vi.stubGlobal('sessionStorage', blocked)
    listGallery.mockResolvedValue([galleryItem('fresh-1', 'lee', 3)])
    try {
      render(<HomeScreen username="Maya Designer" viewerId="viewer-1" onNavigate={vi.fn()} />)
      expect(screen.getByTestId('home-start-creating')).toBeEnabled()
      expect(await screen.findByTestId('home-trending-card-fresh-1')).toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
