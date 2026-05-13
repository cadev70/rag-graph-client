import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SourceCitations } from '../SourceCitations'

// Mock the store so we can inspect calls and control activeDocId
const mockOpenDocument = vi.fn()
let mockActiveDocId: string | null = null

vi.mock('@/stores/documentViewerStore', () => ({
  useDocumentViewerStore: (selector: (s: { openDocument: typeof mockOpenDocument; activeDocId: string | null }) => unknown) =>
    selector({ openDocument: mockOpenDocument, activeDocId: mockActiveDocId }),
}))

const sources = [
  { doc_id: 'doc-1', filename: 'report.pdf', chunk_index: 0, score: 0.95 },
  { doc_id: 'doc-2', filename: 'notes.md',   chunk_index: 1, score: 0.80 },
]

describe('SourceCitations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockActiveDocId = null
  })

  it('renders source filenames as clickable buttons when expanded', () => {
    render(<SourceCitations grounded sources={sources} />)
    fireEvent.click(screen.getByText(/2 source/i))
    expect(screen.getByRole('button', { name: /report\.pdf/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /notes\.md/i })).toBeInTheDocument()
  })

  it('calls openDocument with correct docId and filename on click', () => {
    render(<SourceCitations grounded sources={sources} />)
    fireEvent.click(screen.getByText(/2 source/i))
    fireEvent.click(screen.getByRole('button', { name: /report\.pdf/i }))
    expect(mockOpenDocument).toHaveBeenCalledWith('doc-1', 'report.pdf')
  })

  it('calls openDocument even when clicking the already-active source', () => {
    mockActiveDocId = 'doc-1'
    render(<SourceCitations grounded sources={sources} />)
    fireEvent.click(screen.getByText(/2 source/i))
    fireEvent.click(screen.getByRole('button', { name: /report\.pdf/i }))
    expect(mockOpenDocument).toHaveBeenCalledWith('doc-1', 'report.pdf')
  })

  it('applies active highlight style to the currently active source', () => {
    mockActiveDocId = 'doc-1'
    render(<SourceCitations grounded sources={sources} />)
    fireEvent.click(screen.getByText(/2 source/i))
    const activeBtn = screen.getByRole('button', { name: /report\.pdf/i })
    expect(activeBtn.className).toMatch(/text-primary/)
    const inactiveBtn = screen.getByRole('button', { name: /notes\.md/i })
    expect(inactiveBtn.className).not.toMatch(/text-primary/)
  })

  it('does not show source list when grounded is false', () => {
    render(<SourceCitations grounded={false} sources={sources} />)
    expect(screen.queryByText(/report\.pdf/i)).not.toBeInTheDocument()
  })
})
