import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

async function waitForPublish(onPublish: ReturnType<typeof vi.fn>) {
  await waitFor(() => expect(onPublish).toHaveBeenCalledTimes(2))
}
import { MagicLookPanel } from '@/shell/components/MagicLookPanel'

describe('MagicLookPanel', () => {
  it('shows the full look image with contain sizing and keeps final look download', async () => {
    const onDownload = vi.fn()
    render(
      <MagicLookPanel
        open
        phase="ready"
        result={{
          jobId: 'job-1',
          status: 'completed',
          summary: 'A couture look',
          bullets: ['Hat', 'Shoes'],
          hasImage: true,
        }}
        lookObjectUrl="blob:look"
        sketchObjectUrl="blob:sketch"
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={onDownload}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
      />,
    )

    const img = screen.getByAltText('Magic fashion look') as HTMLImageElement
    expect(img.src).toContain('blob:look')
    expect(img.className).toMatch(/image/)

    expect(screen.getByRole('button', { name: 'Compare sketch' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Publish to FashionRise/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'View in My Looks' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Back to sketch' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Close Magic' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    expect(onDownload).toHaveBeenCalledTimes(1)
    expect(await screen.findByTestId('magic-download-notice')).toHaveTextContent('Saved ✓')

    expect(screen.queryByRole('button', { name: 'Show look notes' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hide look notes' })).toBeNull()
    expect(screen.queryByText('A couture look')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Compare sketch' }))
    expect(await screen.findByAltText('Original sketch')).toBeTruthy()
  })

  it('labels Try On Person results without changing Fashion Magic copy', () => {
    render(
      <MagicLookPanel
        open
        phase="ready"
        resultMode="try_on"
        result={{
          jobId: 'job-try',
          status: 'completed',
          summary: 'Try On Person preview ready',
          bullets: ['Original photo preserved'],
          hasImage: true,
        }}
        lookObjectUrl="blob:tryon"
        sketchObjectUrl="blob:garment"
        originalPhotoUrl="blob:photo"
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
        onViewInMyLooks={() => undefined}
      />,
    )
    expect(screen.getByText('Try On Person')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Your preview' })).toBeTruthy()
    expect(screen.getByAltText('Try On Person preview')).toBeTruthy()
    expect(screen.queryByText('Not a faithful try-on')).toBeNull()
    expect(screen.getByRole('button', { name: 'Compare original' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Save in My Looks' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Compare original' }))
    expect(screen.getByAltText('Original model photo')).toBeTruthy()
    expect(screen.getByAltText('Try On Person preview')).toBeTruthy()
    expect(screen.getByLabelText('Original versus try-on')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show original only' }))
    expect(screen.getByAltText('Original model photo')).toBeTruthy()
    expect(screen.queryByLabelText('Original versus try-on')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show garment sketch' }))
    expect(screen.getByAltText('Garment artwork')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show try-on preview' }))
    expect(screen.getByAltText('Try On Person preview')).toBeTruthy()
  })

  it('shows a visible fidelity banner and hides Save in My Looks for rejected try-ons', () => {
    render(
      <MagicLookPanel
        open
        phase="ready"
        resultMode="try_on"
        result={{
          jobId: 'job-bad',
          status: 'completed_unverified',
          summary: 'Separate trouser legs are missing or merged.',
          bullets: ['Not production-ready'],
          hasImage: true,
          fidelityOk: false,
          structureReviewState: 'failed',
          structureReviewMessage: 'Separate trouser legs are missing or merged.',
          structureRejected: true,
        }}
        lookObjectUrl="blob:tryon-bad"
        sketchObjectUrl="blob:garment"
        originalPhotoUrl="blob:photo"
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
        onViewInMyLooks={() => undefined}
      />,
    )
    expect(screen.getByText('Not a faithful try-on')).toBeTruthy()
    expect(screen.getByText(/Separate trouser legs are missing or merged/i)).toBeTruthy()
    expect(screen.getByAltText(/structural mismatch flagged/i)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Publish to FashionRise/ })).toBeNull()
    expect(screen.queryByText('Automatically saved to My Looks')).toBeNull()
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy()
  })

  it('keeps dual Front/Back Magic look downloads with success notice', async () => {
    const onDownloadSide = vi.fn(async () => 'gallery' as const)
    const onViewSide = vi.fn()
    render(
      <MagicLookPanel
        open
        phase="ready"
        result={null}
        lookObjectUrl={null}
        sketchObjectUrl={null}
        error={null}
        canRecover={false}
        dual={{
          operationId: 'op-1',
          viewSide: 'front',
          onViewSide,
          front: {
            phase: 'ready',
            result: {
              jobId: 'jf',
              status: 'completed',
              summary: 'Front look',
              bullets: [],
              hasImage: true,
            },
            lookObjectUrl: 'blob:front',
            sketchObjectUrl: 'blob:sk-front',
            error: null,
            canRetry: false,
          },
          back: {
            phase: 'ready',
            result: {
              jobId: 'jb',
              status: 'completed',
              summary: 'Back look',
              bullets: [],
              hasImage: true,
            },
            lookObjectUrl: 'blob:back',
            sketchObjectUrl: 'blob:sk-back',
            error: null,
            canRetry: false,
          },
          onRetrySide: () => undefined,
          onDownloadSide,
        }}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
      />,
    )
    expect(screen.getByTestId('magic-dual-hero')).toBeTruthy()
    expect(screen.getAllByAltText('Magic fashion look (front)').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    expect(onDownloadSide).toHaveBeenCalledWith('front')
    expect(await screen.findByTestId('magic-download-notice')).toHaveTextContent(
      'Saved to your gallery ✓',
    )
    fireEvent.click(screen.getByRole('tab', { name: /Back/i }))
    expect(onViewSide).toHaveBeenCalledWith('back')
  })

  it('offers Publish to FashionRise for an eligible dual Front/Back Magic result', () => {
    render(
      <MagicLookPanel
        open
        phase="ready"
        result={null}
        lookObjectUrl={null}
        sketchObjectUrl={null}
        error={null}
        canRecover={false}
        dual={{
          operationId: 'op-1',
          viewSide: 'back',
          onViewSide: () => undefined,
          front: {
            phase: 'ready',
            result: {
              jobId: 'jf',
              status: 'completed',
              summary: 'Front look',
              bullets: [],
              hasImage: true,
            },
            lookObjectUrl: 'blob:front',
            sketchObjectUrl: 'blob:sk-front',
            error: null,
            canRetry: false,
          },
          back: {
            phase: 'ready',
            result: {
              jobId: 'jb',
              status: 'completed',
              summary: 'Back look',
              bullets: [],
              hasImage: true,
            },
            lookObjectUrl: 'blob:back',
            sketchObjectUrl: 'blob:sk-back',
            error: null,
            canRetry: false,
          },
          onRetrySide: () => undefined,
          onDownloadSide: () => undefined,
        }}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
        savedToMyLooks
        onPublish={() => undefined}
      />,
    )
    expect(screen.getByTestId('magic-saved-look')).toHaveTextContent('Saved to My Looks')
    expect(screen.getByTestId('magic-get-some-love')).toHaveTextContent('Get some love')
    expect(screen.getByRole('button', { name: /Publish to FashionRise/ }).className).toMatch(/primary/)
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Compare sketch' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Publish to FashionRise/ }))
    expect(screen.getByTestId('magic-publish-preview')).toHaveAttribute('src', 'blob:front')
    expect(screen.getByTestId('magic-publish-intro')).toHaveTextContent(
      'Your look will be public on FashionRise. FashionRise shows the front look. Your original sketches stay private.',
    )
  })

  it('asks for the existing publish consent and does not publish until it is confirmed', async () => {
    const onPublish = vi.fn(async () => undefined)
    render(
      <MagicLookPanel
        open
        phase="ready"
        result={{
          jobId: 'job-1',
          status: 'completed',
          summary: 'A couture look',
          bullets: [],
          hasImage: true,
        }}
        lookObjectUrl="blob:look"
        sketchObjectUrl="blob:sketch"
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
        savedToMyLooks
        onPublish={onPublish}
      />,
    )
    expect(screen.getByTestId('magic-saved-look')).toHaveTextContent('Saved to My Looks')
    const publish = screen.getByRole('button', { name: /Publish to FashionRise/ })
    expect(publish.className).toMatch(/primary/)
    fireEvent.click(publish)
    expect(onPublish).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Publish to FashionRise' })).toBeTruthy()
    expect(screen.getByTestId('magic-publish-preview')).toBeTruthy()
    expect(screen.getByTestId('magic-publish-intro')).toHaveTextContent(
      'Your look will be public on FashionRise. Your original sketch stays private.',
    )
    expect(screen.getByTestId('runway-share-consent')).not.toBeChecked()
    expect(screen.getByText(/Publish & Earn/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Publish$/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onPublish).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Publish to FashionRise/ }))
    fireEvent.click(screen.getByTestId('runway-share-consent'))
    fireEvent.click(screen.getByRole('button', { name: /^Publish$/ }))
    expect(await screen.findByRole('button', { name: /Publish to FashionRise/ })).toBeTruthy()
    expect(onPublish).toHaveBeenCalledTimes(1)
  })

  it('changes the published result action to View on FashionRise', () => {
    const onViewOnFashionRise = vi.fn()
    render(
      <MagicLookPanel
        open
        phase="ready"
        result={{
          jobId: 'job-1',
          status: 'completed',
          summary: 'A couture look',
          bullets: [],
          hasImage: true,
        }}
        lookObjectUrl="blob:look"
        sketchObjectUrl="blob:sketch"
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
        savedToMyLooks
        publishedItemId="item-1"
        onPublish={() => undefined}
        onViewOnFashionRise={onViewOnFashionRise}
      />,
    )
    expect(screen.queryByRole('button', { name: /Publish to FashionRise/ })).toBeNull()
    expect(screen.queryByText(/Get some love/)).toBeNull()
    expect(screen.queryByTestId('magic-publish-celebrate')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /View on FashionRise/ }))
    expect(onViewOnFashionRise).toHaveBeenCalledTimes(1)
  })

  it('celebrates a fresh publication and can retry a failed publish', async () => {
    const onPublish = vi
      .fn()
      .mockRejectedValueOnce(new Error('Could not publish this look.'))
      .mockResolvedValueOnce(undefined)
    const onViewOnFashionRise = vi.fn()
    const onExploreFashionRise = vi.fn()
    const { rerender } = render(
      <MagicLookPanel
        open
        phase="ready"
        result={{
          jobId: 'job-1',
          status: 'completed',
          summary: 'A couture look',
          bullets: [],
          hasImage: true,
        }}
        lookObjectUrl="blob:look"
        sketchObjectUrl="blob:sketch"
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
        savedToMyLooks
        onPublish={onPublish}
        onViewOnFashionRise={onViewOnFashionRise}
        onExploreFashionRise={onExploreFashionRise}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Publish to FashionRise/ }))
    fireEvent.click(screen.getByTestId('runway-share-consent'))
    fireEvent.click(screen.getByRole('button', { name: /^Publish$/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not publish this look.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitForPublish(onPublish)
    rerender(
      <MagicLookPanel
        open
        phase="ready"
        result={{
          jobId: 'job-1',
          status: 'completed',
          summary: 'A couture look',
          bullets: [],
          hasImage: true,
        }}
        lookObjectUrl="blob:look"
        sketchObjectUrl="blob:sketch"
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
        savedToMyLooks
        publishedItemId="item-9"
        justPublished
        onPublish={onPublish}
        onViewOnFashionRise={onViewOnFashionRise}
        onExploreFashionRise={onExploreFashionRise}
      />,
    )
    expect(screen.getByTestId('magic-publish-celebrate')).toHaveTextContent("You're live!")
    fireEvent.click(screen.getByRole('button', { name: 'View my look' }))
    expect(onViewOnFashionRise).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: /Explore more/ }))
    expect(onExploreFashionRise).toHaveBeenCalledTimes(1)
  })

  it('offers the same publish action for an eligible Try On Person result', () => {
    render(
      <MagicLookPanel
        open
        phase="ready"
        resultMode="try_on"
        result={{
          jobId: 'job-try',
          status: 'completed',
          summary: 'Try On Person preview ready',
          bullets: [],
          hasImage: true,
        }}
        lookObjectUrl="blob:tryon"
        sketchObjectUrl="blob:garment"
        originalPhotoUrl="blob:photo"
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
        savedToMyLooks
        onPublish={() => undefined}
      />,
    )
    expect(screen.getByRole('button', { name: /Publish to FashionRise/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Compare original' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Publish to FashionRise/ }))
    expect(screen.getByTestId('magic-publish-intro')).toHaveTextContent(
      'Your look will be public on FashionRise. Your original photo and sketch stay private.',
    )
    expect(screen.getByTestId('runway-share-consent')).not.toBeChecked()
  })

  it('does not render when closed', () => {
    const { container } = render(
      <MagicLookPanel
        open={false}
        phase="idle"
        result={null}
        lookObjectUrl={null}
        sketchObjectUrl={null}
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
      />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('shows generic try-on spinner copy and strips provider/cost hints (#178)', () => {
    render(
      <MagicLookPanel
        open
        phase="polling"
        resultMode="try_on"
        result={null}
        lookObjectUrl={null}
        sketchObjectUrl={null}
        statusHint="Running FASHN Max — 2 credits"
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
      />,
    )
    expect(screen.getByTestId('magic-generating')).toBeTruthy()
    expect(screen.getByText('Generating your try-on preview…')).toBeTruthy()
    expect(screen.getByTestId('magic-status-pill')).toBeTruthy()
    expect(screen.queryByText(/FASHN/i)).toBeNull()
    expect(screen.queryByText(/credit/i)).toBeNull()
    // Busy/start: no Stop waiting / Back to sketch — Close dismisses only.
    expect(screen.queryByRole('button', { name: 'Stop waiting' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Back to sketch' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancel wait' })).toBeNull()
  })

  it('hides Stop waiting and Back to sketch while Fashion Magic is creating', () => {
    render(
      <MagicLookPanel
        open
        phase="polling"
        result={null}
        lookObjectUrl={null}
        sketchObjectUrl={null}
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Creating your look' })).toBeTruthy()
    expect(screen.getByText('Creating your look…')).toBeTruthy()
    expect(screen.getByText('FashionRise Magic')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Stop waiting' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Back to sketch' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Close Magic' })).toBeTruthy()
  })

  it('hides experiment metadata on normal smart try-on results (#179)', () => {
    render(
      <MagicLookPanel
        open
        phase="ready"
        resultMode="try_on"
        result={{
          jobId: 'job-smart',
          status: 'completed',
          summary: 'Try On Person preview ready',
          bullets: [],
          hasImage: true,
          // Smart public Max must not populate experimentMeta / verdicts.
          experimentMeta: null,
        }}
        lookObjectUrl="blob:smart"
        sketchObjectUrl="blob:garment"
        error={null}
        canRecover={false}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
        onViewInMyLooks={() => undefined}
      />,
    )
    expect(screen.queryByTestId('try-on-experiment-meta')).toBeNull()
    expect(screen.queryByText(/Accepted/i)).toBeNull()
    expect(screen.queryByText(/Experiment ·/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /Publish to FashionRise/ })).toBeNull()
  })

  it('keeps owner experiment verdict controls when experiment provenance is true (#179)', () => {
    const onVerdict = vi.fn()
    render(
      <MagicLookPanel
        open
        phase="ready"
        resultMode="try_on"
        result={{
          jobId: 'job-exp',
          status: 'completed',
          summary: 'experiment',
          bullets: [],
          hasImage: true,
          experimentMeta: {
            experiment: true,
            verdict: 'unreviewed',
            provider: 'fashn_tryon_max',
            promptVersion: 'max-v1',
            costCents: 12,
            predictionIds: ['pred-12345678'],
            garmentRealismJobId: null,
            approvedGarmentShas: ['abc123456789'],
            croquisId: 'croq-1',
            croquisVersion: 1,
            v16Settings: null,
            fashnMaxExperiment: { generation_mode: 'quality', resolution: '1k', seed: 1 },
          },
        }}
        lookObjectUrl="blob:exp"
        sketchObjectUrl="blob:garment"
        error={null}
        canRecover={false}
        experimentVerdictBusy={false}
        onExperimentVerdict={onVerdict}
        onClose={() => undefined}
        onCancel={() => undefined}
        onDownload={() => undefined}
        onRecover={() => undefined}
        onBackToSketch={() => undefined}
      />,
    )
    expect(screen.getByTestId('try-on-experiment-meta')).toBeTruthy()
    expect(screen.getByTestId('try-on-experiment-verdict')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Accepted' })).toBeTruthy()
    // Experiment results stay private.
    expect(screen.queryByRole('button', { name: /Publish to FashionRise/ })).toBeNull()
    expect(screen.queryByText('Automatically saved to My Looks')).toBeNull()
  })
})
