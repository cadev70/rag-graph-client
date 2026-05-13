// ─── Auth ────────────────────────────────────────────────────────────────────

export interface UserClaims {
  sub: string        // email
  role: 'admin' | 'user'
  exp: number        // Unix timestamp (seconds)
}

export interface TokenResponse {
  access_token: string
  token_type: string
  expires_in: number
}

// ─── Sessions ────────────────────────────────────────────────────────────────

export interface SessionResponse {
  session_id: string
  created_at: string  // ISO 8601
  expires_at: string  // ISO 8601
  title: string | null
}

export interface SessionListResponse {
  items: SessionResponse[]
}

export interface SessionMeta {
  session_id: string
  display_name: string
  created_at: string  // ISO 8601
  expires_at: string  // ISO 8601
  expired: boolean
}

export interface MessageResponse {
  role: 'human' | 'assistant'
  content: string
  sources?: SourceRef[]
}

export interface SessionMessagesResponse {
  session_id: string
  messages: MessageResponse[]
}

// ─── Messages / History ──────────────────────────────────────────────────────

export interface SourceRef {
  doc_id: string
  filename: string
  chunk_index: number
  score: number
}

export interface ThinkingBlock {
  step: string
  detail: string   // status label text from the thinking event
  content: string  // accumulated thought_token chain-of-thought content
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string       // raw Markdown text
  grounded?: boolean
  sources?: SourceRef[]
  awaitingContent?: string  // document content pending user confirmation
  thinkingBlocks?: ThinkingBlock[]
}

// ─── SSE Events ──────────────────────────────────────────────────────────────

export type ThinkingEvent    = { type: 'thinking';     step: string; detail: string }
export type ThoughtTokenEvent = { type: 'thought_token'; content: string }
export type TokenEvent       = { type: 'token';         token: string }
export type DoneEvent        = { type: 'done';          answer: string; grounded: boolean; sources: SourceRef[]; status?: string; content?: string; filename?: string; chunk_count?: number; storage_path?: string }
export type ErrorEvent       = { type: 'error';         detail: string }
export type SSEEvent = ThinkingEvent | ThoughtTokenEvent | TokenEvent | DoneEvent | ErrorEvent

// ─── Agent ───────────────────────────────────────────────────────────────────

export interface RetrievalOptions {
  topK?: number
  tags?: string[]
}

export interface ChatRequest {
  session_id: string
  query: string
  top_k?: number
  tags?: string[]
}

export interface TagListResponse {
  tags: string[]
}

export interface AgentResponse {
  answer: string
  grounded: boolean
  sources: SourceRef[]
}

// ─── Documents ───────────────────────────────────────────────────────────────

export interface IngestResponse {
  doc_id: string
  filename: string
  chunk_count: number
  status: 'created' | 'already_indexed'
}

export interface DocumentRecord {
  doc_id: string
  filename: string
  format: string
  storage_path: string
  ingested_at: string
  chunk_count: number
  tags?: string[]
}

export interface TagUpdateResponse {
  doc_id: string
  filename: string
  tags: string[]
}

export interface DocumentListResponse {
  items: DocumentRecord[]
  page: number
  page_size: number
  total: number
}

export interface DocumentListParams {
  page?: number
  pageSize?: number
  tags?: string[]
  tagMode?: 'any' | 'all'
  filename?: string
  format?: string
  ingestedAfter?: string
  ingestedBefore?: string
}

export interface DocumentFilter {
  filename: string
  format: string
  tags: string[]
  tagMode: 'any' | 'all'
  ingestedAfter: string
  ingestedBefore: string
}

export const DEFAULT_FILTER: DocumentFilter = {
  filename: '',
  format: '',
  tags: [],
  tagMode: 'any',
  ingestedAfter: '',
  ingestedBefore: '',
}

// ─── API Errors ──────────────────────────────────────────────────────────────

export interface ApiError {
  status: number
  code: string | null
  detail: string
}

export function isApiError(err: unknown): err is ApiError {
  return (
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    'detail' in err
  )
}

// ─── Stream State ────────────────────────────────────────────────────────────

export type StreamStatus = 'idle' | 'thinking' | 'streaming' | 'retrying' | 'done' | 'error'

// ─── Document Viewer ─────────────────────────────────────────────────────────

export type InlineDocumentFormat = 'pdf' | 'md' | 'html' | 'txt'
export type DocumentFormat = InlineDocumentFormat | 'unsupported'

interface DocumentContentBase {
  docId: string
  filename: string
  size: number
}

export type DocumentContent =
  | (DocumentContentBase & { format: 'pdf'; blob: Blob })
  | (DocumentContentBase & { format: 'md' | 'html' | 'txt'; text: string })
  | (DocumentContentBase & { format: 'unsupported'; mimeType: string })
