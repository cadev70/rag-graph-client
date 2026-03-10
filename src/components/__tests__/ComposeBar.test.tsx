import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ComposeBar } from '../ComposeBar'

describe('ComposeBar', () => {
  it('renders nothing when selectedCount is 0', () => {
    const { container } = render(
      <ComposeBar selectedCount={0} onCompose={vi.fn()} onClear={vi.fn()} />,
    )
    expect(container.firstChild).toBeNull()
  })

  it('renders the selected count label when selectedCount > 0', () => {
    render(<ComposeBar selectedCount={2} onCompose={vi.fn()} onClear={vi.fn()} />)
    expect(screen.getByText(/2/)).toBeInTheDocument()
  })

  it('renders a compose button when selectedCount > 0', () => {
    render(<ComposeBar selectedCount={1} onCompose={vi.fn()} onClear={vi.fn()} />)
    expect(screen.getByRole('button', { name: /compose/i })).toBeInTheDocument()
  })

  it('renders a clear button when selectedCount > 0', () => {
    render(<ComposeBar selectedCount={1} onCompose={vi.fn()} onClear={vi.fn()} />)
    expect(screen.getByRole('button', { name: /clear/i })).toBeInTheDocument()
  })

  it('calls onCompose when the compose button is clicked', async () => {
    const onCompose = vi.fn()
    render(<ComposeBar selectedCount={1} onCompose={onCompose} onClear={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: /compose/i }))
    expect(onCompose).toHaveBeenCalledOnce()
  })

  it('calls onClear when the clear button is clicked', async () => {
    const onClear = vi.fn()
    render(<ComposeBar selectedCount={1} onCompose={vi.fn()} onClear={onClear} />)
    await userEvent.click(screen.getByRole('button', { name: /clear/i }))
    expect(onClear).toHaveBeenCalledOnce()
  })

  it('updates the count label when selectedCount changes', () => {
    const { rerender } = render(
      <ComposeBar selectedCount={1} onCompose={vi.fn()} onClear={vi.fn()} />,
    )
    expect(screen.getByText(/1/)).toBeInTheDocument()
    rerender(<ComposeBar selectedCount={3} onCompose={vi.fn()} onClear={vi.fn()} />)
    expect(screen.getByText(/3/)).toBeInTheDocument()
  })

  it('disappears when selectedCount drops back to 0', () => {
    const { rerender, container } = render(
      <ComposeBar selectedCount={2} onCompose={vi.fn()} onClear={vi.fn()} />,
    )
    rerender(<ComposeBar selectedCount={0} onCompose={vi.fn()} onClear={vi.fn()} />)
    expect(container.firstChild).toBeNull()
  })
})
