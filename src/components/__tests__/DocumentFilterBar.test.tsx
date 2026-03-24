import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { DocumentFilter } from '@/types'
import { DEFAULT_FILTER } from '@/types'

// jsdom stubs for Radix
window.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.HTMLElement.prototype.scrollIntoView = vi.fn() as () => void
window.HTMLElement.prototype.hasPointerCapture = vi.fn() as () => boolean
window.HTMLElement.prototype.releasePointerCapture = vi.fn() as () => void

// Mock TagsCombobox to simplify tests
vi.mock('../TagsCombobox', () => ({
  TagsCombobox: ({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) => (
    <div data-testid="tags-combobox">
      <span data-testid="selected-tags">{value.join(',')}</span>
      <button onClick={() => onChange(['tag1'])}>Add Tag</button>
    </div>
  ),
}))

const defaultProps = {
  filter: { ...DEFAULT_FILTER } as DocumentFilter,
  availableTags: ['tag1', 'tag2'],
  tagsLoading: false,
  onChange: vi.fn(),
  onClear: vi.fn(),
}

async function renderFilter(filter: Partial<DocumentFilter> = {}) {
  const { DocumentFilterBar } = await import('../DocumentFilterBar')
  const props = {
    ...defaultProps,
    filter: { ...DEFAULT_FILTER, ...filter },
    onChange: vi.fn(),
    onClear: vi.fn(),
  }
  return { ...render(<DocumentFilterBar {...props} />), props }
}

describe('DocumentFilterBar — renders all controls', () => {
  it('renders filename input, format select, tags combobox, and date inputs', async () => {
    await renderFilter()
    expect(screen.getByPlaceholderText(/filename/i)).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /format/i })).toBeInTheDocument()
    expect(screen.getByTestId('tags-combobox')).toBeInTheDocument()
    expect(screen.getByLabelText(/after/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/before/i)).toBeInTheDocument()
  })

  it('does not render "Clear filters" button when filter equals default', async () => {
    await renderFilter()
    expect(screen.queryByRole('button', { name: /clear/i })).not.toBeInTheDocument()
  })

  it('renders "Clear filters" button when filename is set', async () => {
    await renderFilter({ filename: 'test' })
    expect(screen.getByRole('button', { name: /clear/i })).toBeInTheDocument()
  })

  it('renders "Clear filters" button when format is set', async () => {
    await renderFilter({ format: 'pdf' })
    expect(screen.getByRole('button', { name: /clear/i })).toBeInTheDocument()
  })

  it('renders "Clear filters" button when tags are set', async () => {
    await renderFilter({ tags: ['a'] })
    expect(screen.getByRole('button', { name: /clear/i })).toBeInTheDocument()
  })

  it('renders "Clear filters" button when ingestedAfter is set', async () => {
    await renderFilter({ ingestedAfter: '2026-01-01T00:00:00Z' })
    expect(screen.getByRole('button', { name: /clear/i })).toBeInTheDocument()
  })
})

describe('DocumentFilterBar — onChange called with correct patch', () => {
  it('calls onChange with filename patch when user types in filename input', async () => {
    const { props } = await renderFilter()
    const input = screen.getByPlaceholderText(/filename/i)
    fireEvent.change(input, { target: { value: 'report' } })
    expect(props.onChange).toHaveBeenCalledWith({ filename: 'report' })
  })

  it('calls onChange with format patch when format is selected', async () => {
    const { props } = await renderFilter()
    const select = screen.getByRole('combobox', { name: /format/i })
    await userEvent.selectOptions(select, 'pdf')
    expect(props.onChange).toHaveBeenCalledWith({ format: 'pdf' })
  })

  it('calls onChange with tags patch when tag is added via combobox', async () => {
    const { props } = await renderFilter()
    await userEvent.click(screen.getByText('Add Tag'))
    expect(props.onChange).toHaveBeenCalledWith({ tags: ['tag1'] })
  })

  it('calls onChange with ingestedAfter ISO string when date after is set', async () => {
    const { props } = await renderFilter()
    const input = screen.getByLabelText(/after/i)
    fireEvent.change(input, { target: { value: '2026-01-15' } })
    expect(props.onChange).toHaveBeenCalledWith({ ingestedAfter: '2026-01-15T00:00:00Z' })
  })

  it('calls onChange with ingestedBefore ISO string when date before is set', async () => {
    const { props } = await renderFilter()
    const input = screen.getByLabelText(/before/i)
    fireEvent.change(input, { target: { value: '2026-06-30' } })
    expect(props.onChange).toHaveBeenCalledWith({ ingestedBefore: '2026-06-30T23:59:59Z' })
  })
})

describe('DocumentFilterBar — tag mode toggle', () => {
  it('does not show tag-mode toggle when no tags are selected', async () => {
    await renderFilter({ tags: [] })
    expect(screen.queryByRole('group', { name: /tag mode/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/any/i)).not.toBeInTheDocument()
  })

  it('shows tag-mode toggle when tags are selected', async () => {
    await renderFilter({ tags: ['a'] })
    expect(screen.getByRole('button', { name: /^any$/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^all$/i })).toBeInTheDocument()
  })

  it('calls onChange with tagMode=all when "All" is clicked', async () => {
    const { props } = await renderFilter({ tags: ['a'], tagMode: 'any' })
    await userEvent.click(screen.getByRole('button', { name: /^all$/i }))
    expect(props.onChange).toHaveBeenCalledWith({ tagMode: 'all' })
  })

  it('calls onChange with tagMode=any when "Any" is clicked', async () => {
    const { props } = await renderFilter({ tags: ['a'], tagMode: 'all' })
    await userEvent.click(screen.getByRole('button', { name: /^any$/i }))
    expect(props.onChange).toHaveBeenCalledWith({ tagMode: 'any' })
  })
})

describe('DocumentFilterBar — clear filters', () => {
  it('calls onClear when "Clear filters" button is clicked', async () => {
    const { props } = await renderFilter({ format: 'pdf' })
    await userEvent.click(screen.getByRole('button', { name: /clear/i }))
    expect(props.onClear).toHaveBeenCalledTimes(1)
  })
})
