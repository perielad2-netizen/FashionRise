import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SaveDesignDialog } from './SaveDesignDialog'

describe('SaveDesignDialog', () => {
  it('keeps the Save design label when title validation fails', () => {
    render(
      <SaveDesignDialog
        defaultTitle=""
        saving={false}
        error="Title is required."
        customReferenceOmitted={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Title is required.')
    expect(screen.getByRole('button', { name: 'Save design' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('shows Saving… while a save is in flight', () => {
    render(
      <SaveDesignDialog
        defaultTitle="Look"
        saving
        error={null}
        customReferenceOmitted={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
  })

  it('submits the current title', () => {
    const onConfirm = vi.fn()
    render(
      <SaveDesignDialog
        defaultTitle="Draft"
        saving={false}
        error={null}
        customReferenceOmitted={false}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    )
    fireEvent.submit(screen.getByRole('dialog'))
    expect(onConfirm).toHaveBeenCalledWith('Draft')
  })
})
