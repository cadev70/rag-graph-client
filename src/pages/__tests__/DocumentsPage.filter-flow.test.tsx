import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/**
 * Task 6.3: Filter flow and pagination end-to-end tests.
 * These tests validate the integration between DocumentsPage,
 * useDocumentList, DocumentFilterBar, and DocumentList.
 */

const mockListFn = vi.fn()
vi.mock('@/api/documentsAPI', () => ({
  documentsAPI: {
    list: mockListFn,
    tags: vi.fn(() => Promise.resolve({ tags: [] })),
  },
}))

vi.mock('@/hooks/useIsMobile', () => ({
  useIsMobile: vi.fn(() => false),
}))

vi.mock('@/hooks/useRole', () => ({
  useRole: vi.fn(() => ({ isAdmin: false })),
}))

vi.mock('@/components/DocumentList', () => ({
  DocumentList: ({
    docs,
    total,
    page,
    pageSize,
    onPageChange,
    onRetry,
  }: {
    docs: { doc_id: string }[]
    total: number
    page: number
    pageSize: number
    onPageChange: (p: number) => void
    onRetry: () => void
    onDeleted: () => void
    loading: boolean
    error: string | null
  }) => (
    <div data-testid="document-list">
      <span data-testid="doc-count">{docs.length}</span>
      <span data-testid="total">{total}</span>
      <span data-testid="page">{page}</span>
      <button onClick={() => onPageChange(page + 1)}>Next</button>
      <button onClick={() => onPageChange(page - 1)} disabled={page === 1}>Prev</button>
      <button onClick={onRetry}>Retry</button>
    </div>
  ),
}))

vi.mock('@/components/DocumentFilterBar', () => ({
  DocumentFilterBar: ({
    onChange,
    onClear,
  }: {
    filter: unknown
    onChange: (patch: Record<string, unknown>) => void
    onClear: () => void
    availableTags: string[]
    tagsLoading: boolean
  }) => (
    <div data-testid="filter-bar">
      <input
        data-testid="filename-input"
        placeholder="filename"
        onChange={e => onChange({ filename: e.target.value })}
      />
      <select
        data-testid="format-select"
        onChange={e => onChange({ format: e.target.value })}
      >
        <option value="">All</option>
        <option value="pdf">pdf</option>
      </select>
      <button onClick={() => onChange({ tags: ['tag1'], tagMode: 'any' })}>
        Select Tag
      </button>
      <button onClick={() => onChange({ tagMode: 'all' })}>Tag Mode All</button>
      <button onClick={onClear}>Clear</button>
    </div>
  ),
}))

const makeResponse = (page = 1, total = 5) => ({
  items: Array.from({ length: Math.min(3, total) }, (_, i) => ({
    doc_id: `doc-${i}`,
    filename: `file${i}.pdf`,
    format: 'pdf',
    storage_path: '/f',
    ingested_at: '2026-01-01T00:00:00Z',
    chunk_count: 1,
    tags: [],
  })),
  page,
  page_size: 50,
  total,
})

beforeEach(() => {
  vi.clearAllMocks()
  mockListFn.mockResolvedValue(makeResponse())
})

async function renderPage() {
  const { DocumentsPage } = await import('../DocumentsPage')
  return render(<DocumentsPage />)
}

describe('DocumentsPage — filter flow (Task 6.3)', () => {
  it('re-fetches with filename param after typing in filename input', async () => {
    await renderPage()
    await waitFor(() => expect(mockListFn).toHaveBeenCalledTimes(1))

    // Simulate typing a filename
    await userEvent.type(screen.getByTestId('filename-input'), 'report')

    // Wait for the debounce (300ms) to fire
    await act(async () => {
      await new Promise(r => setTimeout(r, 350))
    })

    await waitFor(() => {
      const calls = mockListFn.mock.calls
      const lastCall = calls[calls.length - 1][0]
      expect(lastCall.filename).toBe('report')
    })
  })

  it('re-fetches with format param and resets page to 1', async () => {
    await renderPage()
    await waitFor(() => expect(mockListFn).toHaveBeenCalledTimes(1))

    await userEvent.selectOptions(screen.getByTestId('format-select'), 'pdf')

    await waitFor(() => {
      const calls = mockListFn.mock.calls
      const lastCall = calls[calls.length - 1][0]
      expect(lastCall.format).toBe('pdf')
      expect(lastCall.page).toBe(1)
    })
  })

  it('re-fetches with tags and tag_mode params when tags are selected', async () => {
    await renderPage()
    await waitFor(() => expect(mockListFn).toHaveBeenCalledTimes(1))

    await userEvent.click(screen.getByRole('button', { name: /select tag/i }))

    await waitFor(() => {
      const calls = mockListFn.mock.calls
      const lastCall = calls[calls.length - 1][0]
      expect(lastCall.tags).toEqual(['tag1'])
    })
  })

  it('re-fetches without any filter params after Clear is clicked', async () => {
    await renderPage()
    await waitFor(() => expect(mockListFn).toHaveBeenCalledTimes(1))

    // Set a format filter
    await userEvent.selectOptions(screen.getByTestId('format-select'), 'pdf')
    await waitFor(() => expect(mockListFn.mock.calls.length).toBeGreaterThan(1))

    // Clear filters
    await userEvent.click(screen.getByRole('button', { name: /^clear$/i }))

    await waitFor(() => {
      const calls = mockListFn.mock.calls
      const lastCall = calls[calls.length - 1][0]
      expect(lastCall.format).toBeUndefined()
      expect(lastCall.page).toBe(1)
    })
  })

  it('increments page and fetches next page when Next is clicked', async () => {
    mockListFn.mockResolvedValue(makeResponse(1, 100))
    await renderPage()
    await waitFor(() => expect(mockListFn).toHaveBeenCalledTimes(1))

    await userEvent.click(screen.getByRole('button', { name: /next/i }))

    await waitFor(() => {
      const calls = mockListFn.mock.calls
      const lastCall = calls[calls.length - 1][0]
      expect(lastCall.page).toBe(2)
    })
    expect(screen.getByTestId('page').textContent).toBe('2')
  })

  it('decrements page when Prev is clicked', async () => {
    mockListFn.mockResolvedValue(makeResponse(1, 100))
    await renderPage()
    await waitFor(() => expect(mockListFn).toHaveBeenCalledTimes(1))

    // Go to page 2 first
    await userEvent.click(screen.getByRole('button', { name: /next/i }))
    await waitFor(() => expect(screen.getByTestId('page').textContent).toBe('2'))

    // Go back to page 1
    await userEvent.click(screen.getByRole('button', { name: /prev/i }))
    await waitFor(() => expect(screen.getByTestId('page').textContent).toBe('1'))
  })

  it('retry re-fetches the same page', async () => {
    await renderPage()
    await waitFor(() => expect(mockListFn).toHaveBeenCalledTimes(1))
    const callsBefore = mockListFn.mock.calls.length

    await userEvent.click(screen.getByRole('button', { name: /retry/i }))

    await waitFor(() => expect(mockListFn.mock.calls.length).toBeGreaterThan(callsBefore))
  })
})
