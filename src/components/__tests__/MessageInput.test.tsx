import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MessageInput } from '../MessageInput'

vi.mock('@/hooks/useAvailableTags', () => ({
  useAvailableTags: () => ({ availableTags: [], loading: false, fetchError: false }),
}))

const baseProps = {
  value: '',
  onValueChange: vi.fn(),
  status: 'idle' as const,
  sessionExpired: false,
  onSend: vi.fn(),
  onStop: vi.fn(),
  selectionMode: false,
  onToggleSelectionMode: vi.fn(),
}

describe('MessageInput — controlled value', () => {
  it('renders the textarea with the provided value', () => {
    render(<MessageInput {...baseProps} value="hello" />)
    expect(screen.getByRole('textbox')).toHaveValue('hello')
  })

  it('calls onValueChange when the user types', async () => {
    const onValueChange = vi.fn()
    render(<MessageInput {...baseProps} onValueChange={onValueChange} />)
    await userEvent.type(screen.getByRole('textbox'), 'x')
    expect(onValueChange).toHaveBeenCalled()
  })

  it('calls onSend with the current value and empty options when Enter is pressed', async () => {
    const onSend = vi.fn()
    render(<MessageInput {...baseProps} value="send me" onSend={onSend} />)
    await userEvent.type(screen.getByRole('textbox'), '{Enter}')
    expect(onSend).toHaveBeenCalledWith('send me', { topK: 10 })
  })

  it('does not call onSend when value is empty', async () => {
    const onSend = vi.fn()
    render(<MessageInput {...baseProps} value="" onSend={onSend} />)
    await userEvent.type(screen.getByRole('textbox'), '{Enter}')
    expect(onSend).not.toHaveBeenCalled()
  })
})

describe('MessageInput — selection toggle button', () => {
  it('renders the selection toggle button', () => {
    render(<MessageInput {...baseProps} />)
    expect(screen.getByRole('button', { name: /selection mode/i })).toBeInTheDocument()
  })

  it('calls onToggleSelectionMode when toggle button is clicked', async () => {
    const onToggleSelectionMode = vi.fn()
    render(<MessageInput {...baseProps} onToggleSelectionMode={onToggleSelectionMode} />)
    await userEvent.click(screen.getByRole('button', { name: /selection mode/i }))
    expect(onToggleSelectionMode).toHaveBeenCalledOnce()
  })

  it('applies active styling to toggle button when selectionMode is true', () => {
    render(<MessageInput {...baseProps} selectionMode={true} />)
    const btn = screen.getByRole('button', { name: /selection mode/i })
    // The button should have a data-active or distinguishing class when active
    expect(btn).toHaveAttribute('data-active', 'true')
  })

  it('does not apply active styling when selectionMode is false', () => {
    render(<MessageInput {...baseProps} selectionMode={false} />)
    const btn = screen.getByRole('button', { name: /selection mode/i })
    expect(btn).not.toHaveAttribute('data-active', 'true')
  })
})
