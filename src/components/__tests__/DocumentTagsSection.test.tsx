import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DocumentTagsSection, _clearTagsCache } from '../document-viewer/DocumentTagsSection'
import { documentsAPI } from '@/api/documentsAPI'
import { useRole } from '@/hooks/useRole'
import { toast } from 'sonner'

vi.mock('@/hooks/useRole', () => ({
  useRole: vi.fn(() => ({ isAdmin: false, isUser: true, role: 'user' as const })),
}))

vi.mock('@/api/documentsAPI', () => ({
  documentsAPI: {
    get: vi.fn(),
    updateTags: vi.fn(),
  },
}))

vi.mock('@/hooks/useAvailableTags', () => ({
  useAvailableTags: vi.fn(() => ({ availableTags: ['existing-tag'], loading: false, fetchError: false })),
}))

vi.mock('sonner', () => ({
  toast: { success: vi.fn() },
}))

const defaultRecord = {
  doc_id: 'doc-1',
  filename: 'file.md',
  format: 'md',
  storage_path: '/files/file.md',
  ingested_at: '2026-01-01T00:00:00Z',
  chunk_count: 3,
}

beforeEach(() => {
  vi.clearAllMocks()
  _clearTagsCache()
  vi.mocked(useRole).mockReturnValue({ isAdmin: false, isUser: true, role: 'user' })
  vi.mocked(documentsAPI.get).mockResolvedValue({ ...defaultRecord, tags: [] })
})

// ─── Read-only display (Task 6.2 / Req 2.x) ──────────────────────────────────

describe('read-only display', () => {
  it('renders tag badges when the document has tags', async () => {
    vi.mocked(documentsAPI.get).mockResolvedValue({ ...defaultRecord, tags: ['finance', 'q1-2026'] })

    render(<DocumentTagsSection docId="doc-1" />)

    await waitFor(() => expect(screen.getByText('finance')).toBeInTheDocument())
    expect(screen.getByText('q1-2026')).toBeInTheDocument()
  })

  it('renders "No tags" placeholder when document has an empty tags array', async () => {
    vi.mocked(documentsAPI.get).mockResolvedValue({ ...defaultRecord, tags: [] })

    render(<DocumentTagsSection docId="doc-1" />)

    await waitFor(() => expect(screen.getByText(/no tags/i)).toBeInTheDocument())
  })

  it('renders "No tags" placeholder when the tags field is absent', async () => {
    vi.mocked(documentsAPI.get).mockResolvedValue({ ...defaultRecord })

    render(<DocumentTagsSection docId="doc-1" />)

    await waitFor(() => expect(screen.getByText(/no tags/i)).toBeInTheDocument())
  })

  it('renders nothing while the metadata fetch is in progress', () => {
    vi.mocked(documentsAPI.get).mockReturnValue(new Promise(() => {}))

    render(<DocumentTagsSection docId="doc-1" />)

    expect(screen.queryByText(/no tags/i)).not.toBeInTheDocument()
  })

  it('shows "No tags" placeholder when the metadata fetch fails', async () => {
    vi.mocked(documentsAPI.get).mockRejectedValue(new Error('Network error'))

    render(<DocumentTagsSection docId="doc-1" />)

    await waitFor(() => expect(screen.getByText(/no tags/i)).toBeInTheDocument())
  })

  it('resets and reloads tags when docId changes', async () => {
    vi.mocked(documentsAPI.get)
      .mockResolvedValueOnce({ ...defaultRecord, doc_id: 'doc-1', tags: ['first'] })
      .mockResolvedValueOnce({ ...defaultRecord, doc_id: 'doc-2', tags: ['second'] })

    const { rerender } = render(<DocumentTagsSection docId="doc-1" />)
    await waitFor(() => expect(screen.getByText('first')).toBeInTheDocument())

    rerender(<DocumentTagsSection docId="doc-2" />)
    await waitFor(() => expect(screen.getByText('second')).toBeInTheDocument())
    expect(screen.queryByText('first')).not.toBeInTheDocument()
  })
})

// ─── Admin gate (Task 6.2 / Req 3.x) ────────────────────────────────────────

describe('admin gate', () => {
  it('shows an edit button for admin users', async () => {
    vi.mocked(useRole).mockReturnValue({ isAdmin: true, isUser: false, role: 'admin' })
    vi.mocked(documentsAPI.get).mockResolvedValue({ ...defaultRecord, tags: ['finance'] })

    render(<DocumentTagsSection docId="doc-1" />)

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /edit tags/i })).toBeInTheDocument(),
    )
  })

  it('does not show an edit button for non-admin users', async () => {
    vi.mocked(documentsAPI.get).mockResolvedValue({ ...defaultRecord, tags: ['finance'] })

    render(<DocumentTagsSection docId="doc-1" />)

    await waitFor(() => expect(screen.getByText('finance')).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: /edit tags/i })).not.toBeInTheDocument()
  })
})

// ─── Edit mode (Task 6.2 / Req 3.x) ─────────────────────────────────────────

describe('edit mode', () => {
  beforeEach(() => {
    vi.mocked(useRole).mockReturnValue({ isAdmin: true, isUser: false, role: 'admin' })
    vi.mocked(documentsAPI.get).mockResolvedValue({ ...defaultRecord, tags: ['finance'] })
  })

  it('shows Save and Cancel buttons when Edit is clicked', async () => {
    render(<DocumentTagsSection docId="doc-1" />)
    await waitFor(() => screen.getByRole('button', { name: /edit tags/i }))

    fireEvent.click(screen.getByRole('button', { name: /edit tags/i }))

    expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument()
  })

  it('replaces badges with combobox when Edit is clicked', async () => {
    render(<DocumentTagsSection docId="doc-1" />)
    await waitFor(() => screen.getByRole('button', { name: /edit tags/i }))

    fireEvent.click(screen.getByRole('button', { name: /edit tags/i }))

    expect(screen.getByRole('combobox')).toBeInTheDocument()
  })

  it('restores original tags and exits edit mode on Cancel without calling API', async () => {
    render(<DocumentTagsSection docId="doc-1" />)
    await waitFor(() => screen.getByRole('button', { name: /edit tags/i }))

    fireEvent.click(screen.getByRole('button', { name: /edit tags/i }))
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))

    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()
    expect(documentsAPI.updateTags).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByText('finance')).toBeInTheDocument())
  })
})

// ─── Save flow (Task 6.3 / Req 4.x) ─────────────────────────────────────────

describe('save flow', () => {
  beforeEach(() => {
    vi.mocked(useRole).mockReturnValue({ isAdmin: true, isUser: false, role: 'admin' })
    vi.mocked(documentsAPI.get).mockResolvedValue({ ...defaultRecord, tags: ['finance'] })
  })

  it('calls updateTags and shows success toast, then exits edit mode', async () => {
    const user = userEvent.setup()
    vi.mocked(documentsAPI.updateTags).mockResolvedValue({
      doc_id: 'doc-1',
      filename: 'file.md',
      tags: ['finance', 'new-tag'],
    })

    render(<DocumentTagsSection docId="doc-1" />)
    await waitFor(() => screen.getByRole('button', { name: /edit tags/i }))

    await user.click(screen.getByRole('button', { name: /edit tags/i }))
    await user.click(screen.getByRole('button', { name: /save/i }))

    await waitFor(() => expect(documentsAPI.updateTags).toHaveBeenCalledWith('doc-1', ['finance']))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Tags saved.'))
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()
  })

  it('displays updated tags from server response after successful save', async () => {
    const user = userEvent.setup()
    vi.mocked(documentsAPI.updateTags).mockResolvedValue({
      doc_id: 'doc-1',
      filename: 'file.md',
      tags: ['server-returned-tag'],
    })

    render(<DocumentTagsSection docId="doc-1" />)
    await waitFor(() => screen.getByRole('button', { name: /edit tags/i }))

    await user.click(screen.getByRole('button', { name: /edit tags/i }))
    await user.click(screen.getByRole('button', { name: /save/i }))

    await waitFor(() => expect(screen.getByText('server-returned-tag')).toBeInTheDocument())
  })

  it('shows inline error and re-enables buttons when save fails with a generic error', async () => {
    const user = userEvent.setup()
    vi.mocked(documentsAPI.updateTags).mockRejectedValue({
      status: 500,
      code: null,
      detail: 'Internal server error',
    })

    render(<DocumentTagsSection docId="doc-1" />)
    await waitFor(() => screen.getByRole('button', { name: /edit tags/i }))

    await user.click(screen.getByRole('button', { name: /edit tags/i }))
    await user.click(screen.getByRole('button', { name: /save/i }))

    await waitFor(() => expect(screen.getByText('Internal server error')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /save/i })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: /cancel/i })).not.toBeDisabled()
  })

  it('shows a permission-denied message when save fails with 403', async () => {
    const user = userEvent.setup()
    vi.mocked(documentsAPI.updateTags).mockRejectedValue({
      status: 403,
      code: null,
      detail: 'Forbidden',
    })

    render(<DocumentTagsSection docId="doc-1" />)
    await waitFor(() => screen.getByRole('button', { name: /edit tags/i }))

    await user.click(screen.getByRole('button', { name: /edit tags/i }))
    await user.click(screen.getByRole('button', { name: /save/i }))

    await waitFor(() =>
      expect(screen.getByText(/do not have permission/i)).toBeInTheDocument(),
    )
  })

  it('disables Save and Cancel buttons while save is in progress', async () => {
    const user = userEvent.setup()
    let resolve!: (v: { doc_id: string; filename: string; tags: string[] }) => void
    vi.mocked(documentsAPI.updateTags).mockReturnValue(
      new Promise((r) => { resolve = r }),
    )

    render(<DocumentTagsSection docId="doc-1" />)
    await waitFor(() => screen.getByRole('button', { name: /edit tags/i }))

    await user.click(screen.getByRole('button', { name: /edit tags/i }))
    await user.click(screen.getByRole('button', { name: /save/i }))

    await waitFor(() => expect(screen.getByRole('button', { name: /save/i })).toBeDisabled())
    expect(screen.getByRole('button', { name: /cancel/i })).toBeDisabled()

    resolve({ doc_id: 'doc-1', filename: 'file.md', tags: [] })
  })
})

// ─── Document switch (Task 6.3 / Req 3.5 integration) ───────────────────────

describe('document switch', () => {
  it('exits edit mode and reloads tags when docId changes while editing', async () => {
    const user = userEvent.setup()
    vi.mocked(useRole).mockReturnValue({ isAdmin: true, isUser: false, role: 'admin' })
    vi.mocked(documentsAPI.get)
      .mockResolvedValueOnce({ ...defaultRecord, doc_id: 'doc-1', tags: ['old-tag'] })
      .mockResolvedValueOnce({ ...defaultRecord, doc_id: 'doc-2', tags: ['new-tag'] })

    const { rerender } = render(<DocumentTagsSection docId="doc-1" />)
    await waitFor(() => screen.getByRole('button', { name: /edit tags/i }))

    await user.click(screen.getByRole('button', { name: /edit tags/i }))
    expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument()

    rerender(<DocumentTagsSection docId="doc-2" />)

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument(),
    )
    await waitFor(() => expect(screen.getByText('new-tag')).toBeInTheDocument())
    expect(documentsAPI.updateTags).not.toHaveBeenCalled()
  })
})
