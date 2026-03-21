import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { useDocumentViewerStore } from '@/stores/documentViewerStore'
import { DocumentViewerPanel } from '../DocumentViewerPanel'

vi.mock('@/stores/authStore', () => ({
  useAuthStore: { getState: vi.fn(() => ({ token: 'test-token' })) },
}))
vi.mock('@/hooks/useIsMobile', () => ({ useIsMobile: () => false }))
vi.mock('@/api/documentViewerAPI', () => ({
  documentViewerAPI: { getContent: vi.fn() },
}))
vi.mock('@/hooks/useRole', () => ({
  useRole: vi.fn(() => ({ isAdmin: false, isUser: true, role: 'user' as const })),
}))
vi.mock('@/api/documentsAPI', () => ({
  documentsAPI: { get: vi.fn(() => new Promise(() => {})) },
}))

async function getContentMock() {
  const { documentViewerAPI } = await import('@/api/documentViewerAPI')
  return vi.mocked(documentViewerAPI.getContent)
}

describe('DocumentViewerPanel integration', () => {
  beforeEach(() => {
    useDocumentViewerStore.getState().closeDocument()
  })

  it('is not rendered when no document is open', () => {
    render(<DocumentViewerPanel />)
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('shows loading indicator while fetching', async () => {
    const mock = await getContentMock()
    mock.mockReturnValue(new Promise(() => {})) // never resolves

    useDocumentViewerStore.getState().openDocument('doc-1', 'notes.md')
    render(<DocumentViewerPanel />)

    await waitFor(() => expect(screen.getByText(/loading/i)).toBeInTheDocument())
  })

  it('renders MarkdownRenderer when MD document is fetched', async () => {
    const mock = await getContentMock()
    mock.mockResolvedValue({
      docId: 'doc-md',
      filename: 'readme.md',
      size: 17,
      format: 'md',
      text: '# Title\nBody text',
    })

    useDocumentViewerStore.getState().openDocument('doc-md', 'readme.md')
    render(<DocumentViewerPanel />)

    await waitFor(() => expect(screen.getByText('Title')).toBeInTheDocument())
  })

  it('displays "This document no longer exists." error (no retry button) on 404', async () => {
    const mock = await getContentMock()
    mock.mockRejectedValue({ status: 404, code: null, detail: 'Not found' })

    useDocumentViewerStore.getState().openDocument('gone', 'file.pdf')
    render(<DocumentViewerPanel />)

    await waitFor(() =>
      expect(screen.getByText(/this document no longer exists/i)).toBeInTheDocument()
    )
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument()
  })

  it('displays error with Retry button on 500', async () => {
    const mock = await getContentMock()
    mock.mockRejectedValue({ status: 500, code: null, detail: 'Internal server error' })

    useDocumentViewerStore.getState().openDocument('broken', 'file.pdf')
    render(<DocumentViewerPanel />)

    await waitFor(() => expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument())
  })

  it('shows filename in the panel header', async () => {
    const mock = await getContentMock()
    mock.mockResolvedValue({
      docId: 'doc-h',
      filename: 'document.txt',
      size: 5,
      format: 'txt',
      text: 'hello',
    })

    useDocumentViewerStore.getState().openDocument('doc-h', 'document.txt')
    render(<DocumentViewerPanel />)

    expect(await screen.findByText('document.txt')).toBeInTheDocument()
  })

  it('closes panel when close button is clicked', async () => {
    const mock = await getContentMock()
    mock.mockResolvedValue({
      docId: 'doc-c',
      filename: 'close-me.txt',
      size: 4,
      format: 'txt',
      text: 'data',
    })

    useDocumentViewerStore.getState().openDocument('doc-c', 'close-me.txt')
    render(<DocumentViewerPanel />)
    await screen.findByText('close-me.txt')

    fireEvent.click(screen.getByRole('button', { name: /close document viewer/i }))
    expect(useDocumentViewerStore.getState().isOpen).toBe(false)
  })
})
