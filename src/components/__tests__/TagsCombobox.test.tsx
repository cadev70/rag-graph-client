import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TagsCombobox } from '../TagsCombobox'

// jsdom stubs for Radix + cmdk
window.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.HTMLElement.prototype.scrollIntoView = vi.fn()
window.HTMLElement.prototype.hasPointerCapture = vi.fn()
window.HTMLElement.prototype.releasePointerCapture = vi.fn()

const baseProps = {
  value: [],
  onChange: vi.fn(),
  availableTags: ['legal', 'hr', 'finance'],
  loading: false,
  fetchError: false,
}

async function openDropdown() {
  await userEvent.click(screen.getByRole('combobox'))
}

describe('TagsCombobox — trigger display', () => {
  it('shows placeholder when no tags selected', () => {
    render(<TagsCombobox {...baseProps} />)
    expect(screen.getByText(/search for one or more tags/i)).toBeInTheDocument()
  })

  it('shows selected tags as badges', () => {
    render(<TagsCombobox {...baseProps} value={['legal', 'hr']} />)
    expect(screen.getByText('legal')).toBeInTheDocument()
    expect(screen.getByText('hr')).toBeInTheDocument()
  })

  it('removes a tag when its X button is clicked', async () => {
    const onChange = vi.fn()
    render(<TagsCombobox {...baseProps} value={['legal', 'hr']} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: /remove tag legal/i }))
    expect(onChange).toHaveBeenCalledWith(['hr'])
  })
})

describe('TagsCombobox — dropdown filtering', () => {
  it('shows available tags in the dropdown', async () => {
    render(<TagsCombobox {...baseProps} />)
    await openDropdown()
    expect(screen.getByText('legal')).toBeInTheDocument()
    expect(screen.getByText('hr')).toBeInTheDocument()
    expect(screen.getByText('finance')).toBeInTheDocument()
  })

  it('excludes already-selected tags from the dropdown', async () => {
    render(<TagsCombobox {...baseProps} value={['legal']} />)
    await openDropdown()
    // The dropdown content is inside a PopoverContent portal
    // 'hr' and 'finance' should appear, 'legal' badge should only be in the trigger
    const allLegal = screen.getAllByText('legal')
    // One in trigger badge, none in the command list items
    expect(allLegal.length).toBe(1)
    expect(screen.getByText('hr')).toBeInTheDocument()
  })

  it('filters list by substring match (case-insensitive)', async () => {
    render(<TagsCombobox {...baseProps} />)
    await openDropdown()
    await userEvent.type(screen.getByPlaceholderText(/search tags/i), 'LE')
    expect(screen.getByText('legal')).toBeInTheDocument()
    // 'hr' and 'finance' don't match 'LE'
    expect(screen.queryByText('hr')).toBeNull()
  })

  it('adds a tag when clicked in the dropdown', async () => {
    const onChange = vi.fn()
    render(<TagsCombobox {...baseProps} onChange={onChange} />)
    await openDropdown()
    await userEvent.click(screen.getByText('hr'))
    expect(onChange).toHaveBeenCalledWith(['hr'])
  })
})

describe('TagsCombobox — create new tag', () => {
  it('shows Create option when input has no exact match', async () => {
    render(<TagsCombobox {...baseProps} />)
    await openDropdown()
    await userEvent.type(screen.getByPlaceholderText(/search tags/i), 'custom')
    expect(screen.getByText(/create "custom"/i)).toBeInTheDocument()
  })

  it('does NOT show Create option when input exactly matches an available tag', async () => {
    render(<TagsCombobox {...baseProps} />)
    await openDropdown()
    await userEvent.type(screen.getByPlaceholderText(/search tags/i), 'legal')
    expect(screen.queryByText(/create "legal"/i)).toBeNull()
  })

  it('adds created tag when Create option is selected', async () => {
    const onChange = vi.fn()
    render(<TagsCombobox {...baseProps} onChange={onChange} />)
    await openDropdown()
    await userEvent.type(screen.getByPlaceholderText(/search tags/i), 'custom')
    await userEvent.click(screen.getByText(/create "custom"/i))
    expect(onChange).toHaveBeenCalledWith(['custom'])
  })
})

describe('TagsCombobox — keyboard', () => {
  it('removes last tag on Backspace when input is empty', async () => {
    const onChange = vi.fn()
    render(<TagsCombobox {...baseProps} value={['legal', 'hr']} onChange={onChange} />)
    await openDropdown()
    const input = screen.getByPlaceholderText(/search tags/i)
    await userEvent.click(input)
    await userEvent.keyboard('{Backspace}')
    expect(onChange).toHaveBeenCalledWith(['legal'])
  })
})

describe('TagsCombobox — loading and error states', () => {
  it('shows loading indicator while loading is true', async () => {
    render(<TagsCombobox {...baseProps} loading={true} />)
    await openDropdown()
    expect(screen.getByText(/loading tags/i)).toBeInTheDocument()
  })

  it('shows error message when fetchError is true', async () => {
    render(<TagsCombobox {...baseProps} fetchError={true} />)
    await openDropdown()
    expect(screen.getByText(/failed to load tags/i)).toBeInTheDocument()
  })

  it('shows empty state when availableTags is empty and no error', async () => {
    render(<TagsCombobox {...baseProps} availableTags={[]} />)
    await openDropdown()
    expect(screen.getByText(/no tags available/i)).toBeInTheDocument()
  })
})
