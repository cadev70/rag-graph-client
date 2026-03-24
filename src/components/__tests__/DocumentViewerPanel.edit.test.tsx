import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react'
import { useDocumentViewerStore } from '@/stores/documentViewerStore'
import { DocumentViewerPanel } from '../DocumentViewerPanel'

// ── shared mocks ──────────────────────────────────────────────────────────────

vi.mock('@/stores/authStore', () => ({
  useAuthStore: { getState: vi.fn(() => ({ token: 'test-token' })) },
}))
vi.mock('@/hooks/useIsMobile', () => ({ useIsMobile: () => false }))
vi.mock('@/api/documentViewerAPI', () => ({
  documentViewerAPI: { getContent: vi.fn() },
}))
vi.mock('@/hooks/useRole', () => ({
  useRole: vi.fn(() => ({ isAdmin: true, isUser: false, role: 'admin' as const })),
}))
vi.mock('@/api/documentsAPI', () => ({
  documentsAPI: {
    get: vi.fn(() => new Promise(() => {})),
    update: vi.fn(),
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

// MDXEditor is a complex browser-only component — mock it with a simple textarea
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

// ── helpers ───────────────────────────────────────────────────────────────────

async function getContentMock() {
  const { documentViewerAPI } = await import('@/api/documentViewerAPI')
  return vi.mocked(documentViewerAPI.getContent)
}

async function getUpdateMock() {
  const { documentsAPI } = await import('@/api/documentsAPI')
  return vi.mocked(documentsAPI.update)
}

const MD_CONTENT = {
  docId: 'doc-md',
  filename: 'notes.md',
  size: 20,
  format: 'md' as const,
  text: '# Hello\nWorld',
}

async function renderWithMdDoc() {
  const mock = await getContentMock()
  mock.mockResolvedValue(MD_CONTENT)
  useDocumentViewerStore.getState().openDocument('doc-md', 'notes.md')
  render(<DocumentViewerPanel />)
  // wait for ready state
  await screen.findByRole('button', { name: /edit document/i })
}

// ── setup ─────────────────────────────────────────────────────────────────────

beforeEach(async () => {
  useDocumentViewerStore.getState().closeDocument()
  mockToastSuccess.mockClear()
  mockToastError.mockClear()
  const update = await getUpdateMock()
  update.mockReset()
})

// ── Task 4.1: unit-level edit state logic ─────────────────────────────────────

describe('Edit state logic', () => {
  it('Edit button is visible for admin on a markdown document', async () => {
    await renderWithMdDoc()
    expect(screen.getByRole('button', { name: /edit document/i })).toBeInTheDocument()
  })

  it('Edit button is NOT visible for non-admin', async () => {
    const { useRole } = await import('@/hooks/useRole')
    vi.mocked(useRole).mockReturnValue({ isAdmin: false, isUser: true, role: 'user' })

    const mock = await getContentMock()
    mock.mockResolvedValue(MD_CONTENT)
    useDocumentViewerStore.getState().openDocument('doc-md', 'notes.md')
    render(<DocumentViewerPanel />)
    await waitFor(() => expect(screen.queryByRole('button', { name: /edit document/i })).not.toBeInTheDocument())

    // restore
    vi.mocked(useRole).mockReturnValue({ isAdmin: true, isUser: false, role: 'admin' })
  })

  it('Save button is disabled when content is unchanged after entering edit mode', async () => {
    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    await screen.findByTestId('mdx-editor')
    expect(screen.getByRole('button', { name: /save document/i })).toBeDisabled()
  })

  it('Save button is disabled when content is cleared (empty)', async () => {
    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    fireEvent.change(editor, { target: { value: '' } })
    expect(screen.getByRole('button', { name: /save document/i })).toBeDisabled()
  })

  it('Save button is enabled after content is changed', async () => {
    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    fireEvent.change(editor, { target: { value: '# Changed' } })
    expect(screen.getByRole('button', { name: /save document/i })).not.toBeDisabled()
  })

  it('clicking Edit shows MDXEditor pre-populated with content', async () => {
    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    expect(editor).toBeInTheDocument()
    expect((editor as HTMLTextAreaElement).value).toBe(MD_CONTENT.text)
  })

  it('dirty flag becomes true after a change', async () => {
    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    fireEvent.change(editor, { target: { value: '# Hello\nWorld changed' } })
    // Cancel should now open discard dialog (only happens when dirty)
    fireEvent.click(screen.getByRole('button', { name: /cancel editing/i }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    expect(screen.getByText(/discard changes\?/i)).toBeInTheDocument()
  })

  it('Cancel with clean state exits edit mode immediately (no dialog)', async () => {
    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    await screen.findByTestId('mdx-editor')
    // no changes — cancel directly exits
    fireEvent.click(screen.getByRole('button', { name: /cancel editing/i }))
    await waitFor(() => expect(screen.queryByTestId('mdx-editor')).not.toBeInTheDocument())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('handleCloseRequest calls closeDocument directly when not in edit mode', async () => {
    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /close document viewer/i }))
    await waitFor(() => expect(useDocumentViewerStore.getState().isOpen).toBe(false))
  })

  it('handleCloseRequest shows discard dialog when in edit mode with dirty state', async () => {
    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    fireEvent.change(editor, { target: { value: 'changed content' } })
    fireEvent.click(screen.getByRole('button', { name: /close document viewer/i }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    expect(useDocumentViewerStore.getState().isOpen).toBe(true)
  })
})

// ── Task 4.2: integration flows ───────────────────────────────────────────────

describe('Save flow', () => {
  it('save calls API with correct content and returns to read mode on success', async () => {
    const updateMock = await getUpdateMock()
    updateMock.mockResolvedValue({ doc_id: 'doc-md', filename: 'notes.md', chunk_count: 1, status: 'already_indexed' })

    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    fireEvent.change(editor, { target: { value: '# Updated' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledOnce()
      const [docId, file] = updateMock.mock.calls[0]
      expect(docId).toBe('doc-md')
      expect(file.name).toBe('notes.md')
      expect(file.type).toBe('text/markdown')
    })
    await waitFor(() => expect(screen.queryByTestId('mdx-editor')).not.toBeInTheDocument())
    expect(mockToastSuccess).toHaveBeenCalledWith('Document saved.')
  })

  it('save failure keeps edit mode and shows error toast', async () => {
    const updateMock = await getUpdateMock()
    updateMock.mockRejectedValue({ status: 500, code: null, detail: 'Server error' })

    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    fireEvent.change(editor, { target: { value: '# Bad save' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('Server error'))
    expect(screen.getByTestId('mdx-editor')).toBeInTheDocument()
    // buttons should be re-enabled
    expect(screen.getByRole('button', { name: /save document/i })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: /cancel editing/i })).not.toBeDisabled()
  })

  it('save 403 shows permission error toast', async () => {
    const updateMock = await getUpdateMock()
    updateMock.mockRejectedValue({ status: 403, code: null, detail: 'Forbidden' })

    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    fireEvent.change(editor, { target: { value: 'edited' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith('You do not have permission to edit this document.')
    )
  })
})

describe('Cancel / discard flow', () => {
  it('cancel with dirty state → confirm discard → restores read mode', async () => {
    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    fireEvent.change(editor, { target: { value: 'changed' } })
    fireEvent.click(screen.getByRole('button', { name: /cancel editing/i }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /discard changes/i }))
    await waitFor(() => expect(screen.queryByTestId('mdx-editor')).not.toBeInTheDocument())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('cancel with dirty state → dismiss dialog → keeps edit mode', async () => {
    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    fireEvent.change(editor, { target: { value: 'changed' } })
    fireEvent.click(screen.getByRole('button', { name: /cancel editing/i }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /keep editing/i }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByTestId('mdx-editor')).toBeInTheDocument()
  })

  it('close with dirty state → confirm discard → panel closes', async () => {
    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    fireEvent.change(editor, { target: { value: 'changed' } })
    fireEvent.click(screen.getByRole('button', { name: /close document viewer/i }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /discard changes/i }))
    await waitFor(() => expect(useDocumentViewerStore.getState().isOpen).toBe(false))
  })

  it('successful save resets dirty flag (cancel after save shows no dialog)', async () => {
    const updateMock = await getUpdateMock()
    updateMock.mockResolvedValue({ doc_id: 'doc-md', filename: 'notes.md', chunk_count: 1, status: 'already_indexed' })

    await renderWithMdDoc()
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    const editor = await screen.findByTestId('mdx-editor')
    fireEvent.change(editor, { target: { value: 'saved content' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))
    await waitFor(() => expect(screen.queryByTestId('mdx-editor')).not.toBeInTheDocument())

    // Enter edit mode again — now content matches saved; cancel should not show dialog
    fireEvent.click(screen.getByRole('button', { name: /edit document/i }))
    await screen.findByTestId('mdx-editor')
    fireEvent.click(screen.getByRole('button', { name: /cancel editing/i }))
    await waitFor(() => expect(screen.queryByTestId('mdx-editor')).not.toBeInTheDocument())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
