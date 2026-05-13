import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { NewMarkdownPanel } from '../document-viewer/NewMarkdownPanel'

// ── Mocks ──────────────────────────────────────────────────────────────────────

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

// ── Panel shell ───────────────────────────────────────────────────────────────

describe('NewMarkdownPanel shell', () => {
  it('renders the editor initialized with empty content', () => {
    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={vi.fn()} />)
    const editor = screen.getByTestId('mdx-editor')
    expect(editor).toBeInTheDocument()
    expect((editor as HTMLTextAreaElement).value).toBe('')
  })

  it('renders filename input pre-filled with "untitled.md"', () => {
    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={vi.fn()} />)
    const input = screen.getByRole('textbox', { name: /filename/i })
    expect((input as HTMLInputElement).value).toBe('untitled.md')
  })

  it('renders Save and Cancel buttons in the header', () => {
    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByRole('button', { name: /save document/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument()
  })

  it('Save button is disabled when content is empty', () => {
    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByRole('button', { name: /save document/i })).toBeDisabled()
  })

  it('Save button is enabled once content is entered', () => {
    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={vi.fn()} />)
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: '# Hello' } })
    expect(screen.getByRole('button', { name: /save document/i })).not.toBeDisabled()
  })
})

// ── Filename normalization ────────────────────────────────────────────────────

describe('Filename normalization on save', () => {
  it('appends .md when extension is missing', async () => {
    const ingest = await getIngestMock()
    ingest.mockResolvedValue({ doc_id: 'x', filename: 'notes.md', chunk_count: 0, status: 'indexed' })

    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={vi.fn()} />)
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'content' } })
    const filenameInput = screen.getByRole('textbox', { name: /filename/i })
    fireEvent.change(filenameInput, { target: { value: 'notes' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => {
      const [file] = ingest.mock.calls[0]
      expect(file.name).toBe('notes.md')
    })
  })

  it('shows validation error and does not call ingest when filename is empty', async () => {
    const ingest = await getIngestMock()

    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={vi.fn()} />)
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'content' } })
    const filenameInput = screen.getByRole('textbox', { name: /filename/i })
    fireEvent.change(filenameInput, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    expect(screen.getByText(/filename cannot be empty/i)).toBeInTheDocument()
    expect(ingest).not.toHaveBeenCalled()
  })
})

// ── Save flow ─────────────────────────────────────────────────────────────────

describe('Save flow', () => {
  it('constructs a File with the correct name and type and calls ingest', async () => {
    const ingest = await getIngestMock()
    ingest.mockResolvedValue({ doc_id: 'id1', filename: 'notes.md', chunk_count: 1, status: 'indexed' })

    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={vi.fn()} />)
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: '# Hello' } })
    fireEvent.change(screen.getByRole('textbox', { name: /filename/i }), { target: { value: 'notes.md' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => {
      expect(ingest).toHaveBeenCalledOnce()
      const [file] = ingest.mock.calls[0]
      expect(file.name).toBe('notes.md')
      expect(file.type).toBe('text/markdown')
    })
  })

  it('calls onCreated and onClose on successful save', async () => {
    const onCreated = vi.fn()
    const onClose = vi.fn()
    const ingest = await getIngestMock()
    ingest.mockResolvedValue({ doc_id: 'id1', filename: 'untitled.md', chunk_count: 0, status: 'indexed' })

    render(<NewMarkdownPanel onCreated={onCreated} onClose={onClose} />)
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'content' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledOnce()
      expect(onClose).toHaveBeenCalledOnce()
    })
    expect(mockToastSuccess).toHaveBeenCalled()
  })

  it('disables Save and Cancel while saving', async () => {
    const ingest = await getIngestMock()
    let resolve!: (v: unknown) => void
    ingest.mockReturnValue(new Promise(r => { resolve = r }))

    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={vi.fn()} />)
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'content' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /save document/i })).toBeDisabled()
      expect(screen.getByRole('button', { name: /cancel/i })).toBeDisabled()
    })
    resolve(null)
  })

  it('re-enables buttons and shows error toast on failure', async () => {
    const ingest = await getIngestMock()
    ingest.mockRejectedValue({ detail: 'Server error' })

    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={vi.fn()} />)
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'content' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('Server error'))
    expect(screen.getByRole('button', { name: /save document/i })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: /cancel/i })).not.toBeDisabled()
  })

  it('keeps panel open with content intact on failure', async () => {
    const ingest = await getIngestMock()
    ingest.mockRejectedValue({ detail: 'Fail' })

    const onClose = vi.fn()
    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={onClose} />)
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: '# Content' } })
    fireEvent.click(screen.getByRole('button', { name: /save document/i }))

    await waitFor(() => expect(mockToastError).toHaveBeenCalled())
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByTestId('mdx-editor')).toBeInTheDocument()
  })
})

// ── Cancel / discard flow ────────────────────────────────────────────────────

describe('Cancel / discard flow', () => {
  it('closes immediately without dialog when content is empty', () => {
    const onClose = vi.fn()
    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows discard dialog when content is non-empty', () => {
    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={vi.fn()} />)
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'Some content' } })
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText(/you have unsaved edits/i)).toBeInTheDocument()
  })

  it('calls onClose after user confirms discard', async () => {
    const onClose = vi.fn()
    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={onClose} />)
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'draft' } })
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /discard changes/i }))
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
  })

  it('keeps panel open when discard dialog is dismissed', async () => {
    const onClose = vi.fn()
    render(<NewMarkdownPanel onCreated={vi.fn()} onClose={onClose} />)
    fireEvent.change(screen.getByTestId('mdx-editor'), { target: { value: 'draft' } })
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /keep editing/i }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByTestId('mdx-editor')).toBeInTheDocument()
  })
})
