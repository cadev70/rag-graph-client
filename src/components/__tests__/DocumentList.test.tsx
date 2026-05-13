import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { DocumentRecord } from '@/types'

const mockDelete = vi.fn()
vi.mock('@/api/documentsAPI', () => ({
  documentsAPI: { delete: mockDelete },
}))
vi.mock('@/hooks/useRole', () => ({
  useRole: () => ({ isAdmin: true }),
}))

const makeDoc = (overrides: Partial<DocumentRecord> = {}): DocumentRecord => ({
  doc_id: 'd1',
  filename: 'report.pdf',
  format: 'pdf',
  storage_path: '/files/d1',
  ingested_at: '2026-01-15T00:00:00Z',
  chunk_count: 5,
  tags: ['legal', 'hr'],
  ...overrides,
})

const defaultProps = {
  docs: [makeDoc()],
  total: 1,
  page: 1,
  pageSize: 50,
  loading: false,
  error: null,
  onPageChange: vi.fn(),
  onRetry: vi.fn(),
  onDeleted: vi.fn(),
}

async function renderList(props = {}) {
  const { DocumentList } = await import('../DocumentList')
  const merged = { ...defaultProps, ...props, onPageChange: vi.fn(), onRetry: vi.fn(), onDeleted: vi.fn() }
  return { ...render(<DocumentList {...merged} />), props: merged }
}

describe('DocumentList — loading and empty states', () => {
  it('shows spinner when loading=true and docs is empty', async () => {
    await renderList({ docs: [], loading: true })
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('shows empty-state message when loading=false and docs is empty', async () => {
    await renderList({ docs: [], loading: false })
    expect(screen.getByText(/no documents/i)).toBeInTheDocument()
  })

  it('does not show spinner when docs are present even if loading=true', async () => {
    await renderList({ loading: true })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('DocumentList — error state', () => {
  it('shows error banner when error is set', async () => {
    await renderList({ docs: [], error: 'Server error' })
    expect(screen.getByText('Server error')).toBeInTheDocument()
  })

  it('calls onRetry when Retry button is clicked', async () => {
    const { props } = await renderList({ docs: [], error: 'Server error' })
    await userEvent.click(screen.getByRole('button', { name: /retry/i }))
    expect(props.onRetry).toHaveBeenCalledTimes(1)
  })

  it('does not show error banner when error is null', async () => {
    await renderList({ error: null })
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument()
  })
})

describe('DocumentList — document rows', () => {
  it('renders filename, format badge, ingested date, chunk count', async () => {
    await renderList()
    expect(screen.getByText('report.pdf')).toBeInTheDocument()
    expect(screen.getByText('pdf')).toBeInTheDocument()
    expect(screen.getByText('15 Jan 2026')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
  })

  it('renders tags as badges', async () => {
    await renderList()
    expect(screen.getByText('legal')).toBeInTheDocument()
    expect(screen.getByText('hr')).toBeInTheDocument()
  })

  it('renders delete button for admin', async () => {
    await renderList()
    expect(screen.getByRole('button', { name: /delete document/i })).toBeInTheDocument()
  })
})

describe('DocumentList — pagination', () => {
  it('disables Previous when page=1', async () => {
    await renderList({ total: 100, page: 1 })
    expect(screen.getByRole('button', { name: /previous/i })).toBeDisabled()
  })

  it('enables Previous when page > 1', async () => {
    await renderList({ total: 100, page: 2 })
    expect(screen.getByRole('button', { name: /previous/i })).not.toBeDisabled()
  })

  it('disables Next when page * pageSize >= total', async () => {
    await renderList({ total: 50, page: 1, pageSize: 50 })
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled()
  })

  it('enables Next when more pages exist', async () => {
    await renderList({ total: 100, page: 1, pageSize: 50 })
    expect(screen.getByRole('button', { name: /next/i })).not.toBeDisabled()
  })

  it('calls onPageChange with page+1 when Next is clicked', async () => {
    const { props } = await renderList({ total: 100, page: 1, pageSize: 50 })
    await userEvent.click(screen.getByRole('button', { name: /next/i }))
    expect(props.onPageChange).toHaveBeenCalledWith(2)
  })

  it('calls onPageChange with page-1 when Previous is clicked', async () => {
    const { props } = await renderList({ total: 100, page: 2, pageSize: 50 })
    await userEvent.click(screen.getByRole('button', { name: /previous/i }))
    expect(props.onPageChange).toHaveBeenCalledWith(1)
  })

  it('displays total count line', async () => {
    await renderList({ docs: [makeDoc()], total: 42 })
    expect(screen.getByText(/showing 1 of 42/i)).toBeInTheDocument()
  })
})

describe('DocumentList — delete flow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('calls onDeleted after successful delete', async () => {
    mockDelete.mockResolvedValue(undefined)
    const { props } = await renderList()

    // Open confirm dialog
    await userEvent.click(screen.getByRole('button', { name: /delete document/i }))
    // Confirm
    await userEvent.click(screen.getByRole('button', { name: /^delete$/i }))

    expect(mockDelete).toHaveBeenCalledWith('d1')
    await vi.waitFor(() => expect(props.onDeleted).toHaveBeenCalledTimes(1))
  })
})
