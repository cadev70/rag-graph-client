import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// jsdom doesn't implement scrollIntoView or ResizeObserver
window.HTMLElement.prototype.scrollIntoView = vi.fn()
window.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// ── Store & API mocks ──────────────────────────────────────────────────────
vi.mock('@/stores/sessionStore', () => ({
  useSessionStore: vi.fn(),
}))

vi.mock('@/stores/historyStore', () => ({
  useHistoryStore: vi.fn(),
}))

vi.mock('@/hooks/useSSEStream', () => ({
  useSSEStream: vi.fn(),
}))

vi.mock('@/api/sessionAPI', () => ({
  sessionAPI: { getMessages: vi.fn().mockResolvedValue({ messages: [] }) },
}))

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

vi.mock('@/hooks/useAvailableTags', () => ({
  useAvailableTags: () => ({ availableTags: [], loading: false, fetchError: false }),
}))

// ── Helpers ────────────────────────────────────────────────────────────────
import { useSessionStore } from '@/stores/sessionStore'
import { useHistoryStore } from '@/stores/historyStore'
import { useSSEStream } from '@/hooks/useSSEStream'

const mockSession = {
  session_id: 'sess-1',
  display_name: 'Test',
  created_at: '',
  expires_at: '',
  expired: false,
}

const mockMessages = [
  { id: 'msg-1', role: 'user' as const, content: 'First message' },
  { id: 'msg-2', role: 'assistant' as const, content: 'Second message' },
]

function setupMocks() {
  vi.mocked(useSessionStore).mockReturnValue('sess-1' as never)
  // Handle different selectors — session list and active ID
  vi.mocked(useSessionStore).mockImplementation((selector: (s: unknown) => unknown) => {
    const state = { activeSessionId: 'sess-1', sessions: [mockSession] }
    return selector(state)
  })

  const appendMessage = vi.fn()
  const setHistory = vi.fn()
  vi.mocked(useHistoryStore).mockImplementation((selector: (s: unknown) => unknown) => {
    const state = {
      histories: { 'sess-1': mockMessages },
      appendMessage,
      setHistory,
    }
    return selector(state)
  })

  vi.mocked(useSSEStream).mockReturnValue({
    status: 'idle',
    partialContent: '',
    thinkingDetail: '',
    retryCount: 0,
    error: null,
    startStream: vi.fn(),
    stopStream: vi.fn(),
  } as never)

  return { appendMessage }
}

// ── Tests ──────────────────────────────────────────────────────────────────
describe('ChatPanel — selection feature wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setupMocks()
  })

  it('renders MessageInput with a controlled value (initially empty)', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    const textarea = screen.getByRole('textbox')
    expect(textarea).toHaveValue('')
  })

  it('renders the selection mode toggle button in the input area', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    expect(screen.getByRole('button', { name: /selection mode/i })).toBeInTheDocument()
  })

  it('does not show ComposeBar when selection mode is off', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    expect(screen.queryByRole('button', { name: /compose/i })).toBeNull()
  })

  it('activates selection mode when toggle button is clicked', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    const toggle = screen.getByRole('button', { name: /selection mode/i })
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('data-active', 'true')
  })

  it('makes message bubbles clickable when selection mode is active', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    await userEvent.click(screen.getByRole('button', { name: /selection mode/i }))
    // The bubble container should now have cursor-pointer
    const firstBubbleRow = screen.getByText('First message').closest('[class*="cursor-pointer"]')
    expect(firstBubbleRow).toBeTruthy()
  })

  it('shows ComposeBar after selecting a message', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    await userEvent.click(screen.getByRole('button', { name: /selection mode/i }))
    await userEvent.click(screen.getByText('First message'))
    expect(screen.getByRole('button', { name: /compose/i })).toBeInTheDocument()
  })

  it('compose action sets textarea to selected message content', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    await userEvent.click(screen.getByRole('button', { name: /selection mode/i }))
    await userEvent.click(screen.getByText('First message'))
    await userEvent.click(screen.getByRole('button', { name: /compose/i }))
    expect(screen.getByRole('textbox')).toHaveValue('First message')
  })

  it('compose joins multiple selections with blank lines', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    await userEvent.click(screen.getByRole('button', { name: /selection mode/i }))
    await userEvent.click(screen.getByText('First message'))
    await userEvent.click(screen.getByText('Second message'))
    await userEvent.click(screen.getByRole('button', { name: /compose/i }))
    expect(screen.getByRole('textbox')).toHaveValue('First message\n\nSecond message')
  })

  it('compose appends to existing textarea text', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    // Type something first
    await userEvent.type(screen.getByRole('textbox'), 'Existing text')
    // Activate selection and compose
    await userEvent.click(screen.getByRole('button', { name: /selection mode/i }))
    await userEvent.click(screen.getByText('First message'))
    await userEvent.click(screen.getByRole('button', { name: /compose/i }))
    expect(screen.getByRole('textbox')).toHaveValue('Existing text\n\nFirst message')
  })

  it('compose clears selection and hides ComposeBar', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    await userEvent.click(screen.getByRole('button', { name: /selection mode/i }))
    await userEvent.click(screen.getByText('First message'))
    await userEvent.click(screen.getByRole('button', { name: /compose/i }))
    expect(screen.queryByRole('button', { name: /compose/i })).toBeNull()
  })

  it('clear button in ComposeBar clears all selections', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    await userEvent.click(screen.getByRole('button', { name: /selection mode/i }))
    await userEvent.click(screen.getByText('First message'))
    await userEvent.click(screen.getByRole('button', { name: /clear selection/i }))
    expect(screen.queryByRole('button', { name: /compose/i })).toBeNull()
  })

  it('sending a message clears all selections', async () => {
    const { appendMessage } = setupMocks()
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    // Select a message
    await userEvent.click(screen.getByRole('button', { name: /selection mode/i }))
    await userEvent.click(screen.getByText('First message'))
    // Type in textarea and send
    const textarea = screen.getByRole('textbox')
    await userEvent.type(textarea, 'My query{Enter}')
    expect(appendMessage).toHaveBeenCalled()
    // ComposeBar should be gone (selections cleared)
    expect(screen.queryByRole('button', { name: /compose/i })).toBeNull()
  })

  it('toggling selection mode off clears selections', async () => {
    const { ChatPanel } = await import('../ChatPanel')
    render(<ChatPanel />)
    const toggle = screen.getByRole('button', { name: /selection mode/i })
    await userEvent.click(toggle)                          // on
    await userEvent.click(screen.getByText('First message'))  // select
    expect(screen.getByRole('button', { name: /compose/i })).toBeInTheDocument()
    await userEvent.click(toggle)                          // off → clears
    expect(screen.queryByRole('button', { name: /compose/i })).toBeNull()
  })
})
