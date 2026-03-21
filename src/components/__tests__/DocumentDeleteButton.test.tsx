import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { useDocumentViewerStore } from '@/stores/documentViewerStore'
import { DocumentDeleteButton } from '../document-viewer/DocumentDeleteButton'

const mockToastSuccess = vi.fn()
const mockToastError = vi.fn()

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}))

vi.mock('@/hooks/useRole', () => ({
  useRole: vi.fn(() => ({ isAdmin: true, isUser: false, role: 'admin' as const })),
}))

vi.mock('@/api/documentsAPI', () => ({
  documentsAPI: { delete: vi.fn() },
}))

async function getDeleteMock() {
  const { documentsAPI } = await import('@/api/documentsAPI')
  return vi.mocked(documentsAPI.delete)
}

async function getUseRoleMock() {
  const { useRole } = await import('@/hooks/useRole')
  return vi.mocked(useRole)
}

describe('DocumentDeleteButton', () => {
  beforeEach(async () => {
    useDocumentViewerStore.getState().openDocument('doc-1', 'file.md')
    mockToastSuccess.mockClear()
    mockToastError.mockClear()
    const deleteMock = await getDeleteMock()
    deleteMock.mockReset()
    const useRoleMock = await getUseRoleMock()
    useRoleMock.mockReturnValue({ isAdmin: true, isUser: false, role: 'admin' as const })
  })

  it('renders nothing when user is not an admin', async () => {
    const useRoleMock = await getUseRoleMock()
    useRoleMock.mockReturnValue({ isAdmin: false, isUser: true, role: 'user' })

    const { container } = render(<DocumentDeleteButton docId="doc-1" filename="file.md" />)
    expect(container.firstChild).toBeNull()
  })

  it('renders the delete button for admin and dialog is initially closed', async () => {
    render(<DocumentDeleteButton docId="doc-1" filename="file.md" />)

    expect(screen.getByRole('button', { name: /delete document/i })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens confirmation dialog when delete button is clicked', async () => {
    render(<DocumentDeleteButton docId="doc-1" filename="file.md" />)

    fireEvent.click(screen.getByRole('button', { name: /delete document/i }))

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
  })

  it('displays the filename inside the confirmation dialog', async () => {
    render(<DocumentDeleteButton docId="doc-1" filename="important-file.md" />)

    fireEvent.click(screen.getByRole('button', { name: /delete document/i }))

    await waitFor(() => expect(screen.getByText('important-file.md')).toBeInTheDocument())
  })

  it('disables the confirm button while deletion is in progress', async () => {
    const mock = await getDeleteMock()
    mock.mockReturnValue(new Promise(() => {})) // never resolves

    render(<DocumentDeleteButton docId="doc-1" filename="file.md" />)
    fireEvent.click(screen.getByRole('button', { name: /delete document/i }))

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }))

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^delete$/i })).toBeDisabled()
    )
  })

  it('calls closeDocument and shows success toast on API success', async () => {
    const mock = await getDeleteMock()
    mock.mockResolvedValue(undefined)

    render(<DocumentDeleteButton docId="doc-1" filename="file.md" />)
    fireEvent.click(screen.getByRole('button', { name: /delete document/i }))

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }))

    await waitFor(() => {
      expect(useDocumentViewerStore.getState().isOpen).toBe(false)
      expect(mockToastSuccess).toHaveBeenCalledWith('Document deleted.')
    })
  })

  it('treats 404 response as success: calls closeDocument and shows success toast', async () => {
    const mock = await getDeleteMock()
    mock.mockRejectedValue({ status: 404, code: null, detail: 'Not found' })

    render(<DocumentDeleteButton docId="doc-1" filename="file.md" />)
    fireEvent.click(screen.getByRole('button', { name: /delete document/i }))

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }))

    await waitFor(() => {
      expect(useDocumentViewerStore.getState().isOpen).toBe(false)
      expect(mockToastSuccess).toHaveBeenCalledWith('Document deleted.')
    })
  })

  it('shows permission error toast and keeps dialog open on 403', async () => {
    const mock = await getDeleteMock()
    mock.mockRejectedValue({ status: 403, code: null, detail: 'Forbidden' })

    render(<DocumentDeleteButton docId="doc-1" filename="file.md" />)
    fireEvent.click(screen.getByRole('button', { name: /delete document/i }))

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }))

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        'You do not have permission to delete this document.'
      )
    })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^delete$/i })).not.toBeDisabled()
    expect(useDocumentViewerStore.getState().isOpen).toBe(true)
  })

  it('shows generic error toast and keeps dialog open on 5xx', async () => {
    const mock = await getDeleteMock()
    mock.mockRejectedValue({ status: 500, code: null, detail: 'Internal server error' })

    render(<DocumentDeleteButton docId="doc-1" filename="file.md" />)
    fireEvent.click(screen.getByRole('button', { name: /delete document/i }))

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }))

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        'Failed to delete document. Please try again.'
      )
    })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^delete$/i })).not.toBeDisabled()
    expect(useDocumentViewerStore.getState().isOpen).toBe(true)
  })
})
