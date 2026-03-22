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

vi.mock('@/hooks/useRole', () => ({
  useRole: vi.fn(() => ({ isAdmin: true, isUser: false, role: 'admin' as const })),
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
  it('shows "New Markdown" button for admin users', () => {
    render(<DocumentsPage />)
    expect(screen.getByRole('button', { name: /new markdown/i })).toBeInTheDocument()
  })

  it('does not show "New Markdown" button for non-admin users', async () => {
    const { useRole } = await import('@/hooks/useRole')
    vi.mocked(useRole).mockReturnValue({ isAdmin: false, isUser: true, role: 'user' })
    render(<DocumentsPage />)
    expect(screen.queryByRole('button', { name: /new markdown/i })).not.toBeInTheDocument()
    vi.mocked(useRole).mockReturnValue({ isAdmin: true, isUser: false, role: 'admin' })
  })

  it('switches to creation view when "New Markdown" is clicked', () => {
    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown/i }))
    expect(screen.getByTestId('mdx-editor')).toBeInTheDocument()
    expect(screen.queryByTestId('file-upload')).not.toBeInTheDocument()
    expect(screen.queryByTestId('document-list')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /new markdown/i })).not.toBeInTheDocument()
  })
})

// ── End-to-end save flow ──────────────────────────────────────────────────────

describe('DocumentsPage — save flow', () => {
  it('calls ingest with correct file after typing content', async () => {
    const ingest = await getIngestMock()
    ingest.mockResolvedValue({ doc_id: 'id1', filename: 'guide.md', chunk_count: 1, status: 'indexed' })

    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown/i }))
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

  it('returns to Documents view and shows success toast after successful save', async () => {
    const ingest = await getIngestMock()
    ingest.mockResolvedValue({ doc_id: 'id1', filename: 'untitled.md', chunk_count: 0, status: 'indexed' })

    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown/i }))
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'content' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled())
    expect(screen.queryByTestId('mdx-editor')).not.toBeInTheDocument()
    expect(screen.getByTestId('document-list')).toBeInTheDocument()
  })

  it('keeps creation view with content and shows error toast on save failure', async () => {
    const ingest = await getIngestMock()
    ingest.mockRejectedValue({ detail: 'Server error' })

    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown/i }))
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: '# Content' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('Server error'))
    expect(screen.getByTestId('mdx-editor')).toBeInTheDocument()
  })
})

// ── Cancel and discard flows ──────────────────────────────────────────────────

describe('DocumentsPage — cancel and discard flows', () => {
  it('returns to Documents view immediately when editor is empty', () => {
    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown/i }))
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(screen.queryByTestId('mdx-editor')).not.toBeInTheDocument()
    expect(screen.getByTestId('document-list')).toBeInTheDocument()
  })

  it('shows discard dialog with non-empty content; confirming returns to Documents view', async () => {
    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown/i }))
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'draft content' } })
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /discard changes/i }))
    await waitFor(() => expect(screen.queryByTestId('mdx-editor')).not.toBeInTheDocument())
    expect(screen.getByTestId('document-list')).toBeInTheDocument()
  })

  it('keeps creation view when discard dialog is dismissed', async () => {
    render(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /new markdown/i }))
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'draft content' } })
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /keep editing/i }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByTestId('mdx-editor')).toBeInTheDocument()
  })
})
