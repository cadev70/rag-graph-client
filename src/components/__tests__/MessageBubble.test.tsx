import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MessageBubble } from '../MessageBubble'
import type { Message } from '@/types'

const userMsg: Message = { id: 'u1', role: 'user', content: 'Hello user' }
const assistantMsg: Message = { id: 'a1', role: 'assistant', content: 'Hello assistant' }

describe('MessageBubble — selection UI', () => {
  it('does not call onSelect when selection mode is off and bubble is clicked', async () => {
    const onSelect = vi.fn()
    render(<MessageBubble message={userMsg} selectionMode={false} onSelect={onSelect} />)
    await userEvent.click(screen.getByText('Hello user'))
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('calls onSelect with message id when selection mode is on and user bubble is clicked', async () => {
    const onSelect = vi.fn()
    render(<MessageBubble message={userMsg} selectionMode={true} onSelect={onSelect} />)
    await userEvent.click(screen.getByText('Hello user'))
    expect(onSelect).toHaveBeenCalledWith('u1')
  })

  it('calls onSelect with message id when selection mode is on and assistant bubble is clicked', async () => {
    const onSelect = vi.fn()
    render(<MessageBubble message={assistantMsg} selectionMode={true} onSelect={onSelect} />)
    await userEvent.click(screen.getByText('Hello assistant'))
    expect(onSelect).toHaveBeenCalledWith('a1')
  })

  it('displays selection order badge when selectionIndex is defined', () => {
    render(<MessageBubble message={userMsg} selectionMode={true} selectionIndex={2} />)
    expect(screen.getByText('2')).toBeInTheDocument()
  })

  it('does not display a badge when selectionIndex is undefined', () => {
    render(<MessageBubble message={userMsg} selectionMode={true} selectionIndex={undefined} />)
    // No numeric badge — check no "1" or "2" badge elements are present
    expect(screen.queryByTestId('selection-badge')).toBeNull()
  })

  it('applies cursor-pointer when selection mode is active', () => {
    const { container } = render(
      <MessageBubble message={userMsg} selectionMode={true} onSelect={vi.fn()} />,
    )
    expect(container.firstChild).toHaveClass('cursor-pointer')
  })

  it('does not apply cursor-pointer when selection mode is off', () => {
    const { container } = render(
      <MessageBubble message={userMsg} selectionMode={false} />,
    )
    expect(container.firstChild).not.toHaveClass('cursor-pointer')
  })

  it('renders correctly with no selection props (backward-compatible defaults)', () => {
    render(<MessageBubble message={userMsg} />)
    expect(screen.getByText('Hello user')).toBeInTheDocument()
  })
})
