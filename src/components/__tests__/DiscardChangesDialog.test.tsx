import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DiscardChangesDialog } from '../document-viewer/DiscardChangesDialog'

describe('DiscardChangesDialog', () => {
  it('renders nothing when closed', () => {
    render(
      <DiscardChangesDialog open={false} onConfirm={vi.fn()} onDismiss={vi.fn()} />
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders dialog with title and description when open', () => {
    render(
      <DiscardChangesDialog open={true} onConfirm={vi.fn()} onDismiss={vi.fn()} />
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText(/discard changes\?/i)).toBeInTheDocument()
    expect(screen.getByText(/unsaved edits/i)).toBeInTheDocument()
  })

  it('calls onConfirm when "Discard Changes" is clicked', () => {
    const onConfirm = vi.fn()
    render(
      <DiscardChangesDialog open={true} onConfirm={onConfirm} onDismiss={vi.fn()} />
    )
    fireEvent.click(screen.getByRole('button', { name: /discard changes/i }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('calls onDismiss when "Keep Editing" is clicked', () => {
    const onDismiss = vi.fn()
    render(
      <DiscardChangesDialog open={true} onConfirm={vi.fn()} onDismiss={onDismiss} />
    )
    fireEvent.click(screen.getByRole('button', { name: /keep editing/i }))
    expect(onDismiss).toHaveBeenCalledOnce()
  })
})
