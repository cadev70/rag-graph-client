import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { FilenamePromptDialog } from '../document-viewer/FilenamePromptDialog'

describe('FilenamePromptDialog', () => {
  const onConfirm = vi.fn()
  const onDismiss = vi.fn()

  beforeEach(() => {
    onConfirm.mockClear()
    onDismiss.mockClear()
  })

  // ── Task 2.1: Dialog UI ────────────────────────────────────────────────────

  it('renders nothing when closed', () => {
    render(<FilenamePromptDialog open={false} onConfirm={onConfirm} onDismiss={onDismiss} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders dialog with pre-filled "untitled.md" when open', () => {
    render(<FilenamePromptDialog open={true} onConfirm={onConfirm} onDismiss={onDismiss} />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    const input = screen.getByRole('textbox')
    expect(input).toBeInTheDocument()
    expect((input as HTMLInputElement).value).toBe('untitled.md')
  })

  it('calls onDismiss when Cancel is clicked', () => {
    render(<FilenamePromptDialog open={true} onConfirm={onConfirm} onDismiss={onDismiss} />)
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(onDismiss).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('resets filename to "untitled.md" when dialog reopens', () => {
    const { rerender } = render(
      <FilenamePromptDialog open={true} onConfirm={onConfirm} onDismiss={onDismiss} />
    )
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'myfile.md' } })
    expect((input as HTMLInputElement).value).toBe('myfile.md')

    // Close then reopen
    rerender(<FilenamePromptDialog open={false} onConfirm={onConfirm} onDismiss={onDismiss} />)
    rerender(<FilenamePromptDialog open={true} onConfirm={onConfirm} onDismiss={onDismiss} />)
    const freshInput = screen.getByRole('textbox')
    expect((freshInput as HTMLInputElement).value).toBe('untitled.md')
  })

  // ── Task 2.2: Filename normalization and validation ────────────────────────

  it('shows validation error and stays open when confirming empty input', () => {
    render(<FilenamePromptDialog open={true} onConfirm={onConfirm} onDismiss={onDismiss} />)
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText(/filename cannot be empty/i)).toBeInTheDocument()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('shows validation error and stays open when confirming whitespace-only input', () => {
    render(<FilenamePromptDialog open={true} onConfirm={onConfirm} onDismiss={onDismiss} />)
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(screen.getByText(/filename cannot be empty/i)).toBeInTheDocument()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('shows validation error and stays open when confirming ".md" with no base name', () => {
    render(<FilenamePromptDialog open={true} onConfirm={onConfirm} onDismiss={onDismiss} />)
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: '.md' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(screen.getByText(/filename cannot be empty/i)).toBeInTheDocument()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('trims leading and trailing whitespace before calling onConfirm', () => {
    render(<FilenamePromptDialog open={true} onConfirm={onConfirm} onDismiss={onDismiss} />)
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: '  my doc.md  ' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(onConfirm).toHaveBeenCalledWith('my doc.md')
  })

  it('appends .md extension when user omits it', () => {
    render(<FilenamePromptDialog open={true} onConfirm={onConfirm} onDismiss={onDismiss} />)
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'my-notes' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(onConfirm).toHaveBeenCalledWith('my-notes.md')
  })

  it('calls onConfirm with the filename as-is when .md extension is already present', () => {
    render(<FilenamePromptDialog open={true} onConfirm={onConfirm} onDismiss={onDismiss} />)
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(onConfirm).toHaveBeenCalledWith('untitled.md')
  })
})
