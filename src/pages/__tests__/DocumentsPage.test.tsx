import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// Mock all dependencies so DocumentsPage renders in isolation
const mockRefresh = vi.fn()
const mockSetFilter = vi.fn()
const mockGoToPage = vi.fn()

vi.mock('@/hooks/useDocumentList', () => ({
  useDocumentList: vi.fn(() => ({
    docs: [],
    total: 0,
    page: 1,
    pageSize: 50,
    loading: false,
    error: null,
    filter: { filename: '', format: '', tags: [], tagMode: 'any', ingestedAfter: '', ingestedBefore: '' },
    setFilter: mockSetFilter,
    clearFilters: vi.fn(),
    goToPage: mockGoToPage,
    refresh: mockRefresh,
  })),
}))

vi.mock('@/hooks/useAvailableTags', () => ({
  useAvailableTags: vi.fn(() => ({ availableTags: [], loading: false, fetchError: false })),
}))

vi.mock('@/hooks/useIsMobile', () => ({
  useIsMobile: vi.fn(() => false),
}))

const mockIsAdmin = vi.fn(() => true)
vi.mock('@/hooks/useRole', () => ({
  useRole: vi.fn(() => ({ isAdmin: mockIsAdmin() })),
}))

vi.mock('@/components/DocumentList', () => ({
  DocumentList: (props: { onRetry?: () => void }) => (
    <div data-testid="document-list">
      <button onClick={props.onRetry}>retry-list</button>
    </div>
  ),
}))

vi.mock('@/components/DocumentFilterBar', () => ({
  DocumentFilterBar: () => <div data-testid="filter-bar" />,
}))

vi.mock('@/components/FileUpload', () => ({
  FileUpload: ({ onUploaded }: { onUploaded?: () => void }) => (
    <div data-testid="file-upload">
      <button onClick={onUploaded}>uploaded</button>
    </div>
  ),
}))

vi.mock('@/components/document-viewer/NewMarkdownPanel', () => ({
  NewMarkdownPanel: ({ onCreated, onClose }: { onCreated: () => void; onClose: () => void }) => (
    <div data-testid="new-markdown-panel">
      <button onClick={onCreated}>created</button>
      <button onClick={onClose}>close-panel</button>
    </div>
  ),
}))

beforeEach(() => {
  vi.clearAllMocks()
  mockIsAdmin.mockReturnValue(true)
})

async function renderPage() {
  const { DocumentsPage } = await import('../DocumentsPage')
  return render(<DocumentsPage />)
}

// ── Task 6.1: Role-based access control ────────────────────────────────────────

describe('DocumentsPage — RBAC', () => {
  it('shows "New Markdown File" and "Upload Document" buttons for admin', async () => {
    mockIsAdmin.mockReturnValue(true)
    await renderPage()
    expect(screen.getByRole('button', { name: /new markdown file/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /upload document/i })).toBeInTheDocument()
  })

  it('hides both write buttons for non-admin', async () => {
    mockIsAdmin.mockReturnValue(false)
    await renderPage()
    expect(screen.queryByRole('button', { name: /new markdown file/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /upload document/i })).not.toBeInTheDocument()
  })

  it('shows document list and filter bar regardless of role', async () => {
    mockIsAdmin.mockReturnValue(false)
    await renderPage()
    expect(screen.getByTestId('document-list')).toBeInTheDocument()
    expect(screen.getByTestId('filter-bar')).toBeInTheDocument()
  })

  it('passes onRetry={refresh} to DocumentList', async () => {
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /retry-list/i }))
    expect(mockRefresh).toHaveBeenCalled()
  })
})

// ── Task 6.2: Markdown creation flow ───────────────────────────────────────────

describe('DocumentsPage — Markdown creation flow (desktop)', () => {
  it('renders split layout with NewMarkdownPanel when isCreating=true on desktop', async () => {
    const { useIsMobile } = await import('@/hooks/useIsMobile')
    vi.mocked(useIsMobile).mockReturnValue(false)
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    expect(screen.getByTestId('new-markdown-panel')).toBeInTheDocument()
    expect(screen.getByTestId('document-list')).toBeInTheDocument()
  })

  it('calls refresh and closes editor on onCreated', async () => {
    const { useIsMobile } = await import('@/hooks/useIsMobile')
    vi.mocked(useIsMobile).mockReturnValue(false)
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    await userEvent.click(screen.getByRole('button', { name: /created/i }))
    expect(mockRefresh).toHaveBeenCalled()
    expect(screen.queryByTestId('new-markdown-panel')).not.toBeInTheDocument()
  })

  it('closes editor without refresh on onClose', async () => {
    const { useIsMobile } = await import('@/hooks/useIsMobile')
    vi.mocked(useIsMobile).mockReturnValue(false)
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    await userEvent.click(screen.getByRole('button', { name: /close-panel/i }))
    expect(mockRefresh).not.toHaveBeenCalled()
    expect(screen.queryByTestId('new-markdown-panel')).not.toBeInTheDocument()
  })

  it('unmounts NewMarkdownPanel when isCreating is false', async () => {
    const { useIsMobile } = await import('@/hooks/useIsMobile')
    vi.mocked(useIsMobile).mockReturnValue(false)
    await renderPage()
    expect(screen.queryByTestId('new-markdown-panel')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    expect(screen.getByTestId('new-markdown-panel')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /close-panel/i }))
    expect(screen.queryByTestId('new-markdown-panel')).not.toBeInTheDocument()
  })
})

describe('DocumentsPage — Markdown creation flow (mobile)', () => {
  it('renders NewMarkdownPanel inside a Dialog on mobile', async () => {
    const { useIsMobile } = await import('@/hooks/useIsMobile')
    vi.mocked(useIsMobile).mockReturnValue(true)
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByTestId('new-markdown-panel')).toBeInTheDocument()
  })

  it('calls refresh and closes dialog on onCreated (mobile)', async () => {
    const { useIsMobile } = await import('@/hooks/useIsMobile')
    vi.mocked(useIsMobile).mockReturnValue(true)
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    await userEvent.click(screen.getByRole('button', { name: /created/i }))
    expect(mockRefresh).toHaveBeenCalled()
    expect(screen.queryByTestId('new-markdown-panel')).not.toBeInTheDocument()
  })
})

// ── Upload panel flow ───────────────────────────────────────────────────────────

describe('DocumentsPage — Upload panel', () => {
  it('shows upload panel when "Upload Document" is clicked', async () => {
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /upload document/i }))
    expect(screen.getByTestId('file-upload')).toBeInTheDocument()
  })

  it('closes upload panel via × button without calling refresh', async () => {
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /upload document/i }))
    await userEvent.click(screen.getByRole('button', { name: /close upload/i }))
    expect(screen.queryByTestId('file-upload')).not.toBeInTheDocument()
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('calls refresh and closes panel on successful upload', async () => {
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: /upload document/i }))
    await userEvent.click(screen.getByRole('button', { name: /uploaded/i }))
    expect(mockRefresh).toHaveBeenCalled()
    expect(screen.queryByTestId('file-upload')).not.toBeInTheDocument()
  })
})
