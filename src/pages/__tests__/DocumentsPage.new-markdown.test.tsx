import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { DocumentsPage } from '../DocumentsPage'

// ── Mocks ──────────────────────────────────────────────────────────────────────

vi.mock('@/components/FileUpload', () => ({
  FileUpload: () => <div data-testid="file-upload" />,
}))

vi.mock('@/components/DocumentList', () => ({
  DocumentList: () => <div data-testid="document-list" />,
}))

vi.mock('@/components/DocumentFilterBar', () => ({
  DocumentFilterBar: () => <div data-testid="filter-bar" />,
}))

vi.mock('@/hooks/useRole', () => ({
  useRole: vi.fn(() => ({ isAdmin: true, isUser: false, role: 'admin' as const })),
}))

vi.mock('@/hooks/useIsMobile', () => ({
  useIsMobile: vi.fn(() => false), // desktop by default
}))

vi.mock('@/hooks/useDocumentList', () => ({
  useDocumentList: vi.fn(() => ({
    docs: [],
    total: 0,
    page: 1,
    pageSize: 50,
    loading: false,
    error: null,
    filter: { filename: '', format: '', tags: [], tagMode: 'any', ingestedAfter: '', ingestedBefore: '' },
    setFilter: vi.fn(),
    clearFilters: vi.fn(),
    goToPage: vi.fn(),
    refresh: vi.fn(),
  })),
}))

vi.mock('@/hooks/useAvailableTags', () => ({
  useAvailableTags: vi.fn(() => ({ availableTags: [], loading: false, fetchError: false })),
}))

vi.mock('@mdxeditor/editor', () => ({
  MDXEditor: ({ markdown, onChange }: { markdown: string; onChange: (v: string) => void }) => (
    <textarea
      data-testid="mdx-editor"
      defaultValue={markdown}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
  headingsPlugin: () => ({}),
  listsPlugin: () => ({}),
  quotePlugin: () => ({}),
  codeBlockPlugin: () => ({}),
  codeMirrorPlugin: () => ({}),
  thematicBreakPlugin: () => ({}),
  linkPlugin: () => ({}),
  markdownShortcutPlugin: () => ({}),
}))

vi.mock('@/api/documentsAPI', () => ({
  documentsAPI: {
    ingest: vi.fn(),
    updateTags: vi.fn(),
    tags: vi.fn(() => Promise.resolve({ tags: [] })),
  },
}))

const mockToastSuccess = vi.fn()
const mockToastError = vi.fn()
vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}))

async function getIngestMock() {
  const { documentsAPI } = await import('@/api/documentsAPI')
  return vi.mocked(documentsAPI.ingest)
}

// ── Setup ──────────────────────────────────────────────────────────────────────

beforeEach(async () => {
  mockToastSuccess.mockClear()
  mockToastError.mockClear()
  const ingest = await getIngestMock()
  ingest.mockReset()
})

// ── New Markdown button and view switch ───────────────────────────────────────

describe('DocumentsPage — New Markdown button', () => {
  it('shows "New Markdown File" button for admin users', () => {
    render(<DocumentsPage />)
    expect(screen.getByRole('button', { name: /new markdown file/i })).toBeInTheDocument()
  })

  it('does not show "New Markdown File" button for non-admin users', async () => {
    const { useRole } = await import('@/hooks/useRole')
    vi.mocked(useRole).mockReturnValue({ isAdmin: false, isUser: true, role: 'user' })
    render(<DocumentsPage />)
    expect(screen.queryByRole('button', { name: /new markdown file/i })).not.toBeInTheDocument()
    vi.mocked(useRole).mockReturnValue({ isAdmin: true, isUser: false, role: 'admin' })
  })

  it('shows editor panel when "New Markdown File" is clicked (desktop split layout)', () => {
    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    expect(screen.getByTestId('mdx-editor')).toBeInTheDocument()
    // In desktop split layout, document list remains visible alongside editor
    expect(screen.getByTestId('document-list')).toBeInTheDocument()
  })
})

// ── End-to-end save flow ──────────────────────────────────────────────────────

describe('DocumentsPage — save flow', () => {
  it('calls ingest with correct file after typing content', async () => {
    const ingest = await getIngestMock()
    ingest.mockResolvedValue({ doc_id: 'id1', filename: 'guide.md', chunk_count: 1, status: 'indexed' })

    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: '# My Guide' } })
    fireEvent.change(screen.getByRole('textbox', { name: /filename/i }), { target: { value: 'guide.md' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => {
      expect(ingest).toHaveBeenCalledOnce()
      const [file] = ingest.mock.calls[0]
      expect(file.name).toBe('guide.md')
      expect(file.type).toBe('text/markdown')
    })
  })

  it('closes editor and shows success toast after successful save', async () => {
    const ingest = await getIngestMock()
    ingest.mockResolvedValue({ doc_id: 'id1', filename: 'untitled.md', chunk_count: 0, status: 'indexed' })

    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'content' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled())
    expect(screen.queryByTestId('mdx-editor')).not.toBeInTheDocument()
  })

  it('keeps creation view with content and shows error toast on save failure', async () => {
    const ingest = await getIngestMock()
    ingest.mockRejectedValue({ detail: 'Server error' })

    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: '# Content' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('Server error'))
    expect(screen.getByTestId('mdx-editor')).toBeInTheDocument()
  })
})

// ── Cancel and discard flows ──────────────────────────────────────────────────

describe('DocumentsPage — cancel and discard flows', () => {
  it('closes editor immediately when editor is empty', () => {
    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(screen.queryByTestId('mdx-editor')).not.toBeInTheDocument()
  })

  it('shows discard dialog with non-empty content; confirming closes editor', async () => {
    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'draft content' } })
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /discard changes/i }))
    await waitFor(() => expect(screen.queryByTestId('mdx-editor')).not.toBeInTheDocument())
  })

  it('keeps creation view when discard dialog is dismissed', async () => {
    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown file/i }))
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'draft content' } })
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /keep editing/i }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByTestId('mdx-editor')).toBeInTheDocument()
  })
})
