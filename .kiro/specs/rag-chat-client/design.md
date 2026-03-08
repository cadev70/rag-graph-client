# Technical Design: RAG Chat Client

## Overview

The RAG Chat Client is a single-page application (SPA) that provides a ChatGPT/Gemini-style interface to the `rag-graph-server` backend. It streams agentic responses token-by-token via Server-Sent Events, exposes agent thinking steps to the user, persists session and conversation history entirely on the client (the server provides no listing or history endpoints), and offers a document management page for admin users.

**Purpose**: Deliver a responsive, real-time chat interface with transparent AI reasoning steps, citation display, and role-aware document management — all backed by the existing `rag-graph-server` REST/SSE API.

**Users**: Authenticated users (Google OAuth) interact with the RAG chat; admin users additionally manage document ingestion.

**Impact**: Greenfield — no existing client code to migrate.

### Goals

- Implement full SSE streaming pipeline (`thinking` → `token` → `done`/`error`) against `POST /v1/agent/stream`.
- Persist session list and per-session conversation history entirely client-side, since the server has no `/v1/sessions` list or history endpoint.
- Enforce role-based UI (admin/user) derived from the decoded JWT without additional API calls.
- Deliver a responsive layout that collapses the session panel into a mobile drawer below 768 px.

### Non-Goals

- Server-side rendering (SSR) or static site generation — the app is a pure SPA.
- Real-time multi-device session sync — history is local to the browser.
- Offline mode / service worker caching.
- User account management (handled entirely by Google OAuth + server).

---

## Architecture

### Architecture Pattern & Boundary Map

**Selected pattern**: Layered SPA — horizontal separation into `api` / `stores` / `hooks` / `components` / `pages`. Clear unidirectional dependency: pages → components → hooks → stores → api → server.

```mermaid
graph TB
    subgraph Browser
        subgraph Pages
            LoginPage
            ChatPage
            DocumentsPage
        end
        subgraph Components
            AppShell
            SessionPanel
            ChatPanel
            DocumentList
        end
        subgraph Hooks
            useSSEStream
            useAuth
            useRole
        end
        subgraph Stores
            AuthStore
            SessionStore
            HistoryStore
        end
        subgraph API
            AgentAPI
            SessionAPI
            DocumentsAPI
            AuthAPI
        end
    end
    Server[rag-graph-server]

    Pages --> Components
    Components --> Hooks
    Hooks --> Stores
    Hooks --> API
    API --> Server
    Stores --> LocalStorage[localStorage]
    AuthStore --> SessionStorage[sessionStorage]
```

**Domain boundaries**:
- `api/` — pure HTTP/SSE functions with no React dependencies; typed request/response.
- `stores/` — Zustand stores; all cross-component state lives here; no direct API calls.
- `hooks/` — React-specific logic bridging stores and API; never accessed by other hooks directly.
- `components/` — presentational and container components; no direct store writes outside dedicated action hooks.
- `pages/` — route-level components; compose components and read from stores.

### Technology Stack

| Layer | Choice / Version | Role in Feature | Notes |
|-------|------------------|-----------------|-------|
| Framework | React 19.2 + TypeScript 5 | UI rendering, type safety | Strict mode enabled; `ref` is now a plain prop (no `forwardRef`) |
| Build | Vite 7 | Dev server, HMR, production bundle | Vite 8 is beta — not yet stable |
| Routing | React Router v7 | Client-side routing, nested layouts | SPA mode; `createBrowserRouter` API unchanged from v6 |
| State | Zustand 5 + persist middleware | Session list, history, auth token | localStorage + sessionStorage |
| SSE Transport | @microsoft/fetch-event-source | POST-based SSE with Authorization header | Native EventSource cannot send POST or custom headers |
| UI Components | shadcn/ui (Radix UI + Tailwind) | Accessible component primitives | Fully compatible with React 19 + Tailwind v4; Sheet for mobile drawer |
| Styling | Tailwind CSS v4 | Utility-first responsive CSS | CSS-first config (no `tailwind.config.js`); auto content detection |
| Markdown | react-markdown v9 + rehype-highlight | Render completed assistant messages | Plain text during streaming |
| Date Formatting | date-fns | Message timestamps, TTL display | Lightweight, tree-shakeable |

---

## System Flows

### 1. Authentication Flow

```mermaid
sequenceDiagram
    participant U as User
    participant App as RAG Client
    participant Server as rag-graph-server
    participant Google as Google OAuth

    U->>App: Visit /chat (unauthenticated)
    App->>App: Check sessionStorage for token
    App->>Server: GET /v1/auth/login
    Server-->>App: 302 → Google OAuth URL
    App->>Google: Redirect to OAuth consent
    Google-->>App: Redirect to /auth/callback?code=...&state=...
    App->>Server: GET /v1/auth/callback?code=...&state=...
    Server-->>App: { access_token, expires_in }
    App->>App: Store token in sessionStorage
    App->>App: Decode JWT → UserClaims (sub, role, exp)
    App->>App: Redirect to /chat
```

### 2. Streaming Chat Flow

```mermaid
sequenceDiagram
    participant U as User
    participant Input as MessageInput
    participant Hook as useSSEStream
    participant API as AgentAPI
    participant Server as rag-graph-server
    participant History as HistoryStore

    U->>Input: Submit message
    Input->>Hook: startStream(session_id, query)
    Hook->>Hook: Create AbortController
    Hook->>API: fetchEventSource POST /v1/agent/stream
    API-->>Hook: event: thinking { step, detail }
    Hook->>Input: setThinking(detail)
    API-->>Hook: event: token { token }
    Hook->>Hook: Accumulate token in ref
    Hook->>Input: setPartialContent(accumulated)
    Note over Hook: Repeat token events...
    API-->>Hook: event: done { answer, grounded, sources }
    Hook->>History: appendMessage(session_id, assistantMessage)
    Hook->>Input: setStreamState(idle)
    History->>LocalStorage: Persist updated history
```

### 3. Document Upload Flow

```mermaid
sequenceDiagram
    participant Admin as Admin User
    participant Upload as FileUpload
    participant API as DocumentsAPI
    participant Server as rag-graph-server

    Admin->>Upload: Select file(s)
    Upload->>Upload: Validate MIME type client-side
    alt Unsupported format
        Upload-->>Admin: Show format error (Req 5.3)
    else Supported format
        Upload->>API: POST /v1/documents/ingest (multipart)
        API-->>Upload: { doc_id, filename, chunk_count, status }
        Upload-->>Admin: Show status badge + chunk_count
    end
```

---

## Requirements Traceability

| Requirement | Summary | Components | Stores / Hooks | API |
|-------------|---------|------------|----------------|-----|
| 1.1–1.6 | Auth, JWT, roles, expiry | LoginPage, AuthCallbackPage, AppShell | AuthStore, useAuth | AuthAPI |
| 2.1–2.7 | Client-side session list, create, delete, TTL | SessionPanel, SessionItem | SessionStore | SessionAPI |
| 3.1–3.10 | SSE streaming, thinking, tokens, done, citations, stop | ChatPanel, StreamingMessage, ThinkingIndicator, SourceCitations, MessageInput | — | AgentAPI via useSSEStream |
| 4.1–4.7 | Local history persistence, scroll, copy, timestamps | MessageList, MessageBubble | HistoryStore | — |
| 5.1–5.10 | Document CRUD, upload, reingest, role-aware | DocumentsPage, DocumentList, FileUpload, DocumentRow | — | DocumentsAPI |
| 6.1–6.6 | Responsive layout, drawer, touch targets, sticky input | AppShell, SessionPanel (Sheet) | — | — |
| 7.1–7.5 | Navigation, active page, 404, user/role display | AppShell, NavBar | AuthStore | — |
| 8.1–8.5 | Error handling, banners, 401/403/SSE errors | Toast, ErrorBanner | AuthStore, SessionStore | apiClient |

---

## Components and Interfaces

### Summary Table

| Component | Layer | Intent | Req Coverage | Key Dependencies | Contracts |
|-----------|-------|--------|--------------|-----------------|-----------|
| `apiClient` | API | Base fetch with auth injection, error normalization | 8.1–8.5 | AuthStore (P0) | Service |
| `AgentAPI` | API | Invoke + SSE stream endpoints | 3.1, 3.7 | apiClient (P0), fetch-event-source (P0) | Service, Event |
| `SessionAPI` | API | Create/delete session | 2.2, 2.4 | apiClient (P0) | Service |
| `DocumentsAPI` | API | Document CRUD, ingest, reingest | 5.2, 5.6–5.8 | apiClient (P0) | Service |
| `AuthAPI` | API | Login redirect, callback exchange | 1.1, 1.2 | — | Service |
| `AuthStore` | State | JWT token, UserClaims, expiry | 1.1–1.6, 7.5 | sessionStorage (P0) | State |
| `SessionStore` | State | Client-side session list, active session | 2.1–2.7 | localStorage (P0) | State |
| `HistoryStore` | State | Per-session message arrays | 4.1–4.7 | localStorage (P0) | State |
| `useSSEStream` | Hook | SSE lifecycle, event dispatch, abort | 3.1–3.9 | AgentAPI (P0), HistoryStore (P0) | Service |
| `useAuth` | Hook | Auth guard, re-auth trigger | 1.4, 1.5 | AuthStore (P0), AuthAPI (P0) | Service |
| `useRole` | Hook | Role-based access predicate | 1.3, 5.1, 5.10 | AuthStore (P0) | Service |
| `AppShell` | Layout | Nav, session drawer trigger, user display | 6.1–6.5, 7.1–7.5 | AuthStore, SessionPanel, NavBar | — |
| `SessionPanel` | UI | Session list, create/delete actions, TTL badge | 2.1–2.7 | SessionStore, SessionAPI | — |
| `ChatPanel` | UI | Message list + input composition | 3.1–3.10, 4.1–4.4 | MessageList, MessageInput, HistoryStore | — |
| `StreamingMessage` | UI | In-progress token accumulation display | 3.3, 3.9 | useSSEStream | — |
| `ThinkingIndicator` | UI | Thinking step text (retrieving/grading/rewriting/verifying) | 3.2 | useSSEStream | — |
| `MessageBubble` | UI | Completed message with Markdown, citations, copy | 3.4–3.6, 4.5, 4.6 | react-markdown, SourceCitations | — |
| `SourceCitations` | UI | Collapsed citation chips from done.sources | 3.5, 3.6 | — | — |
| `MessageInput` | UI | Textarea, send, stop button | 3.1, 3.9 | useSSEStream | — |
| `FileUpload` | UI | Drag-drop + file picker, format validation | 5.2, 5.3 | DocumentsAPI | — |
| `DocumentList` | UI | Paginated document table, role-aware actions | 5.5–5.10 | DocumentsAPI, useRole | — |
| `LoginPage` | Page | Login button → auth redirect | 1.1 | AuthAPI | — |
| `AuthCallbackPage` | Page | Handle OAuth callback, store token | 1.2 | AuthStore, AuthAPI | — |
| `ChatPage` | Page | Compose SessionPanel + ChatPanel | 2–4 | SessionStore, HistoryStore | — |
| `DocumentsPage` | Page | Compose FileUpload + DocumentList | 5 | DocumentsAPI, useRole | — |

---

### API Layer

#### `apiClient`

| Field | Detail |
|-------|--------|
| Intent | Base HTTP client — attaches `Authorization` header, normalizes errors into `ApiError` |
| Requirements | 1.2, 8.1–8.5 |

**Responsibilities & Constraints**
- Reads JWT from `AuthStore` on every call (not captured at construction time, so token refresh is automatic).
- Throws typed `ApiError` on non-2xx responses; callers never receive raw `Response`.
- Does not handle retries (retry responsibility belongs to callers or `useSSEStream`).

**Dependencies**
- Inbound: All API modules — source of HTTP calls (P0)
- Outbound: `AuthStore` — reads current token (P0)
- External: Browser Fetch API (P0)

**Contracts**: Service [x]

##### Service Interface
```typescript
interface ApiError {
  status: number;
  code: string | null;
  detail: string;
}

interface ApiClient {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body: unknown): Promise<T>;
  postForm<T>(path: string, form: FormData): Promise<T>;
  delete(path: string): Promise<void>;
  put<T>(path: string, body: FormData): Promise<T>;
}
```

- Preconditions: `AuthStore.token` may be `null` for public endpoints (login/callback); client omits header when `null`.
- Postconditions: Resolves with typed `T` or throws `ApiError`.
- Invariants: All paths are relative to the configured `BASE_URL` env var.

---

#### `AgentAPI`

| Field | Detail |
|-------|--------|
| Intent | Wraps `/v1/agent/invoke` (single-shot) and `/v1/agent/stream` (SSE) |
| Requirements | 3.1, 3.7, 3.8 |

**Dependencies**
- Inbound: `useSSEStream` hook (P0)
- External: `@microsoft/fetch-event-source` (P0), `apiClient` (P0)

**Contracts**: Service [x], Event [x]

##### Service Interface
```typescript
interface ChatRequest {
  session_id: string;
  query: string;
}

interface SourceRef {
  doc_id: string;
  filename: string;
  chunk_index: number;
  score: number;
}

interface AgentResponse {
  answer: string;
  grounded: boolean;
  sources: SourceRef[];
}

// SSE event discriminated union
type ThinkingEvent = { type: 'thinking'; step: string; detail: string };
type TokenEvent    = { type: 'token';    token: string };
type DoneEvent     = { type: 'done';     answer: string; grounded: boolean; sources: SourceRef[] };
type ErrorEvent    = { type: 'error';    detail: string };
type SSEEvent = ThinkingEvent | TokenEvent | DoneEvent | ErrorEvent;

interface SSEStreamCallbacks {
  onThinking: (event: ThinkingEvent) => void;
  onToken:    (event: TokenEvent) => void;
  onDone:     (event: DoneEvent) => void;
  onError:    (event: ErrorEvent) => void;
}

interface AgentAPI {
  invoke(req: ChatRequest): Promise<AgentResponse>;
  stream(req: ChatRequest, callbacks: SSEStreamCallbacks, signal: AbortSignal): Promise<void>;
}
```

##### Event Contract
- **SSE events received** from `POST /v1/agent/stream`:
  - `thinking` — transient step indicator; zero or more per turn
  - `token` — partial answer text; zero or more per turn
  - `done` — exactly one terminal event per successful turn
  - `error` — exactly one terminal event on failure
- Ordering guarantee: `thinking` events precede `token` events; `done`/`error` is always last.
- On `AbortSignal` fired: `fetchEventSource` closes connection; no further callbacks invoked.

> **No `Last-Event-ID` resume** — the server stream is a live generation with no server-side replay buffer (see `rag-graph-server/.kiro/steering/streaming.md`). The `@microsoft/fetch-event-source` built-in auto-retry is disabled. `useSSEStream` handles reconnection by issuing a full re-POST of the same `{ session_id, query }`.

**Implementation Notes**
- SSE connection opened with `method: 'POST'`, `headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer <token>' }`, `body: JSON.stringify(req)`.
- `openWhenHidden: false` (Page Visibility) — stream pauses on tab hide, resumes on focus.
- `onerror` callback: **always throws** (prevents library auto-retry); `useSSEStream` catches and manages retry loop.
- In `onerror`: if `response.status === 401`, throw `ApiError { status: 401 }` to trigger auth redirect; for other errors, throw generic error caught by `useSSEStream` retry loop.

---

#### `SessionAPI`

| Field | Detail |
|-------|--------|
| Intent | Create and delete server-side sessions |
| Requirements | 2.2, 2.4 |

##### Service Interface
```typescript
interface SessionResponse {
  session_id: string;
  expires_at: string; // ISO 8601
}

interface SessionAPI {
  create(): Promise<SessionResponse>;
  delete(sessionId: string): Promise<void>;
}
```

---

#### `DocumentsAPI`

| Field | Detail |
|-------|--------|
| Intent | Full document lifecycle — ingest, list, get, delete, reingest, bulk reingest |
| Requirements | 5.2, 5.4–5.8 |

##### Service Interface
```typescript
interface IngestResponse {
  doc_id: string;
  filename: string;
  chunk_count: number;
  status: 'created' | 'already_indexed';
}

interface DocumentRecord {
  doc_id: string;
  filename: string;
  format: string;
  storage_path: string;
  ingested_at: string;
  chunk_count: number;
}

interface DocumentListResponse {
  items: DocumentRecord[];
  page: number;
  page_size: number;
}

interface BulkReingestResponse {
  total: number;
  succeeded: number;
  failed: number;
  errors: string[];
}

interface DocumentsAPI {
  ingest(file: File, force?: boolean): Promise<IngestResponse>;
  list(page?: number, pageSize?: number): Promise<DocumentListResponse>;
  get(docId: string): Promise<DocumentRecord>;
  delete(docId: string): Promise<void>;
  reingest(docId: string): Promise<IngestResponse>;
  bulkReingest(batchSize?: number): Promise<BulkReingestResponse>;
}
```

---

### State Layer

#### `AuthStore`

| Field | Detail |
|-------|--------|
| Intent | Holds JWT token, decoded claims, and expiry; persisted to sessionStorage |
| Requirements | 1.1–1.6, 7.5 |

**Contracts**: State [x]

##### State Management
```typescript
interface UserClaims {
  sub: string;   // email
  role: 'admin' | 'user';
  exp: number;   // Unix timestamp
}

interface AuthState {
  token: string | null;
  claims: UserClaims | null;
  setToken(token: string): void;  // expiry derived from JWT exp claim via atob decode
  clearToken(): void;
  isExpired(): boolean;
}
```

- State model: `token` stored to `sessionStorage` via Zustand persist; `claims` derived on `setToken` by decoding JWT payload (base64 `atob` — no crypto validation needed since server already validated).
- Persistence: `sessionStorage` (clears on tab close); key `rag_auth`.
- `isExpired()` compares `claims.exp * 1000` to `Date.now()`.

---

#### `SessionStore`

| Field | Detail |
|-------|--------|
| Intent | Client-side session list with active session tracking; persisted to localStorage |
| Requirements | 2.1–2.7 |

**Contracts**: State [x]

##### State Management
```typescript
interface SessionMeta {
  session_id: string;
  display_name: string;   // auto-generated: "Chat " + date
  created_at: string;     // ISO 8601
  expires_at: string;     // ISO 8601 from server
  expired: boolean;       // marked true on 404
}

interface SessionState {
  sessions: SessionMeta[];
  activeSessionId: string | null;
  addSession(meta: SessionMeta): void;
  removeSession(sessionId: string): void;
  markExpired(sessionId: string): void;
  setActive(sessionId: string | null): void;
  clearAll(): void;  // called on sign-out to prevent cross-user data leakage
}
```

- Persistence: localStorage key `rag_sessions`; hydration guard with `_hasHydrated` flag.
- Sessions sorted by `created_at` descending in selectors.

---

#### `HistoryStore`

| Field | Detail |
|-------|--------|
| Intent | Per-session message array; persisted to localStorage |
| Requirements | 4.1–4.7 |

**Contracts**: State [x]

##### State Management
```typescript
interface Message {
  id: string;            // crypto.randomUUID()
  role: 'user' | 'assistant';
  content: string;       // raw Markdown text
  grounded?: boolean;
  sources?: SourceRef[];
  timestamp: string;     // ISO 8601
}

interface HistoryState {
  histories: Record<string, Message[]>;   // keyed by session_id
  appendMessage(sessionId: string, message: Message): void;
  getHistory(sessionId: string): Message[];
  clearHistory(sessionId: string): void;
  clearAll(): void;  // called on sign-out to prevent cross-user data leakage
}
```

- Persistence: localStorage key `rag_histories`.
- `appendMessage` uses immer-style update (Zustand supports this natively).
- On `removeSession` in `SessionStore`, `HistoryStore.clearHistory` is called to avoid orphan data.

---

### Hooks Layer

#### `useSSEStream`

| Field | Detail |
|-------|--------|
| Intent | Manages SSE connection lifecycle, dispatches event callbacks, exposes stream state |
| Requirements | 3.1–3.9 |

**Contracts**: Service [x]

##### Service Interface
```typescript
type StreamStatus = 'idle' | 'thinking' | 'streaming' | 'retrying' | 'done' | 'error';

interface SSEStreamState {
  status: StreamStatus;
  thinkingDetail: string | null;
  partialContent: string;
  retryCount: number;
  error: string | null;
}

interface UseSSEStreamResult extends SSEStreamState {
  startStream(sessionId: string, query: string): void;
  stopStream(): void;
}

function useSSEStream(): UseSSEStreamResult;
```

- Preconditions: Active session exists; `AuthStore.token` is valid.
- On `stopStream()`: fires `AbortController.abort()`, sets `status` to `idle`, preserves `partialContent`.
- Token accumulation: `useRef<string>` accumulates tokens; `partialContent` state updated via `requestAnimationFrame` throttle (max ~60 updates/sec) to avoid re-render saturation.
- On `done` event: checks `doneCommitted` ref — if already `true`, discards the event (idempotency guard for retry scenarios where server completed but `done` was dropped). If `false`, sets `doneCommitted = true`, calls `HistoryStore.appendMessage` with completed assistant `Message`, resets `partialContent` ref.
- **Reconnection (connection drop before `done`)**:
  1. `@microsoft/fetch-event-source` `onerror` always throws — no library auto-retry.
  2. `useSSEStream` catches, sets `status: 'retrying'`, increments `retryCount`.
  3. After a brief delay (1 s × retryCount), re-invokes `AgentAPI.stream()` with the **same** `sessionId` and `query` (full re-POST, not resume).
  4. Maximum 3 retries; after exhaustion sets `status: 'error'`.
  5. `doneCommitted` is **not** reset between retries within the same turn — if `done` was already committed before the drop, the retry's `done` is discarded.
- On `startStream()` for a **new user submission**: `doneCommitted` ref reset to `false`, `retryCount` reset to 0, previous `AbortController` aborted.

---

#### `useAuth`

| Field | Detail |
|-------|--------|
| Intent | Auth guard for protected routes; handles redirect and expiry detection |
| Requirements | 1.1, 1.4, 1.5 |

##### Service Interface
```typescript
interface UseAuthResult {
  isAuthenticated: boolean;
  isLoading: boolean;
  claims: UserClaims | null;
}

function useAuth(): UseAuthResult;
```

- On mount: checks `AuthStore.isExpired()`; if expired clears token and sets `isAuthenticated: false`.
- Used in `ProtectedRoute` wrapper component to redirect to `/login`.

---

#### `useRole`

| Field | Detail |
|-------|--------|
| Intent | Predicate hook for role-based UI visibility |
| Requirements | 1.3, 5.1, 5.10 |

##### Service Interface
```typescript
function useRole(): {
  isAdmin: boolean;
  isUser: boolean;
  role: 'admin' | 'user' | null;
};
```

---

### UI Components (Key Boundaries)

#### `StreamingMessage`

| Field | Detail |
|-------|--------|
| Intent | Renders in-progress SSE token accumulation as plain preformatted text |
| Requirements | 3.3, 3.9 |

- Receives `partialContent: string` from `useSSEStream` via `ChatPanel`.
- Rendered as `<pre className="whitespace-pre-wrap">` — no Markdown parsing during streaming.
- Displays a blinking cursor at end while `status === 'streaming'`.

**Implementation Notes**
- `React.memo` applied; only re-renders when `partialContent` changes.
- CSS transition on unmount (when replaced by final `MessageBubble`) prevents layout jump.

---

#### `MessageBubble`

| Field | Detail |
|-------|--------|
| Intent | Renders a completed message with Markdown formatting, timestamp, copy button, and optional citations |
| Requirements | 3.4–3.6, 4.5, 4.6, 3.10 |

- `role === 'assistant'` messages rendered via `react-markdown` + `rehype-highlight`.
- `role === 'user'` messages rendered as plain text (no Markdown).
- `React.memo` — prevents re-renders on sibling message additions.
- Copy button: `navigator.clipboard.writeText(message.content)`.

---

#### `ThinkingIndicator`

| Field | Detail |
|-------|--------|
| Intent | Displays current agent thinking step above the streaming message area |
| Requirements | 3.2 |

- Receives `thinkingDetail: string | null` from `useSSEStream`.
- Animated pulse; maps `step` values to icons: `retrieving` → search icon, `grading` → check icon, `rewriting` → edit icon, `verifying` → shield icon.
- When `status === 'retrying'`: renders a distinct "Connection lost — retrying… (N/3)" message instead of a thinking step.
- Hidden when `status` is `'idle'`, `'done'`, or `'error'`.

---

#### `SourceCitations`

| Field | Detail |
|-------|--------|
| Intent | Renders collapsed citation chips from `done.sources[]`; expands on click |
| Requirements | 3.5, 3.6 |

- Collapsed: shows "N sources" button.
- Expanded: lists `filename` + `chunk_index` + score percentage per source.
- `grounded: false` → component not rendered; a "No sources" label shown instead (Req 3.6).

---

#### `SessionPanel`

| Field | Detail |
|-------|--------|
| Intent | Session list with create/delete, TTL badge, empty state |
| Requirements | 2.1–2.7 |

- On desktop: fixed left sidebar.
- On mobile: rendered inside shadcn/ui `Sheet` (slide-in drawer), toggled via `AppShell` hamburger button.
- TTL badge: compares `expires_at` to `Date.now()`; shows warning color within 5 minutes.
- Delete: calls `SessionAPI.delete` then `SessionStore.removeSession` + `HistoryStore.clearHistory`.

---

#### `FileUpload`

| Field | Detail |
|-------|--------|
| Intent | Drag-and-drop + file input for document ingestion; client-side format validation |
| Requirements | 5.2, 5.3, 5.4 |

- Accepted MIME types: `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`, `text/markdown`, `text/html`.
- Rejected files shown inline with accepted format list (Req 5.3).
- Per-file progress state: `{ filename, status: 'uploading' | 'done' | 'error', result?: IngestResponse, error?: string }`.
- Only rendered with active controls when `useRole().isAdmin === true`.

---

### Pages

#### Route Structure

```typescript
// React Router v7 createBrowserRouter

const router = createBrowserRouter([
  { path: '/login',         element: <LoginPage /> },
  { path: '/auth/callback', element: <AuthCallbackPage /> },
  {
    element: <ProtectedRoute><AppShell /></ProtectedRoute>,
    children: [
      { path: '/',         element: <Navigate to="/chat" /> },
      { path: '/chat',     element: <ChatPage /> },
      { path: '/documents',element: <DocumentsPage /> },
      { path: '*',         element: <NotFoundPage /> },
    ],
  },
]);
```

- `ProtectedRoute`: reads `useAuth().isAuthenticated`; redirects to `/login` preserving `?next=` for post-auth return.
- `AppShell`: persistent layout with `NavBar`, session drawer trigger, and `<Outlet />`.

---

## Data Models

### Domain Model

- **Session**: identified by server-issued `session_id` (UUID). Client augments with `display_name`, `expired` flag. Lifetime governed by server TTL (3600 s default).
- **Message**: immutable value object once appended. `id` generated client-side (`crypto.randomUUID()`). `role` is `'user' | 'assistant'`. Completed assistant messages carry `grounded` + `sources`.
- **SourceRef**: value object inside `Message`; sourced from server's `done` event.
- **UserClaims**: decoded from JWT on login; role is `'admin' | 'user'`; `exp` used for expiry checks.

### Logical Data Model

**localStorage — `rag_sessions`**
```
SessionMeta[]
  session_id : string    (PK — server-issued UUID)
  display_name : string
  created_at : ISO 8601
  expires_at : ISO 8601
  expired : boolean
```

**localStorage — `rag_histories`**
```
Record<session_id, Message[]>
  Message:
    id         : string    (client UUID)
    role       : 'user' | 'assistant'
    content    : string    (Markdown text)
    grounded   : boolean?
    sources    : SourceRef[]?
    timestamp  : ISO 8601
```

**sessionStorage — `rag_auth`**
```
{ token: string | null }
```

### Data Contracts & Integration

**SSE Event Payloads** (from `POST /v1/agent/stream`):

| Event | Payload Schema |
|-------|---------------|
| `thinking` | `{ type: 'thinking', step: string, detail: string }` |
| `token` | `{ type: 'token', token: string }` |
| `done` | `{ type: 'done', answer: string, grounded: boolean, sources: SourceRef[] }` |
| `error` | `{ type: 'error', detail: string }` |

**API Request Schemas**:

| Endpoint | Request Schema |
|----------|---------------|
| `POST /v1/agent/stream` | `{ session_id: string, query: string }` |
| `POST /v1/sessions` | (empty body) |
| `POST /v1/documents/ingest` | `multipart/form-data: file, force?: boolean` |
| `GET /v1/documents` | Query: `page?: number, page_size?: number` |

---

## Error Handling

### Error Strategy

Errors are classified at the `apiClient` boundary and surfaced as typed `ApiError` objects. SSE-level errors arrive as `error` events on the stream. All user-visible errors are displayed via a toast notification system (shadcn/ui `Sonner`) or inline within the relevant component.

### Error Categories and Responses

**Authentication Errors (401)**
- `apiClient` throws `ApiError { status: 401 }`.
- `useAuth` and `useSSEStream` catch 401; `AuthStore.clearToken()` called; router redirects to `/login?next=<current path>`.
- Toast: "Session expired. Please sign in again."

**Authorization Errors (403)**
- `apiClient` throws `ApiError { status: 403 }`.
- Component shows inline: "You do not have permission for this action."
- Admin-only controls hidden via `useRole()`, so 403 in practice only surfaces on race conditions.

**Not Found (404)**
- Session 404 during SSE: `useSSEStream` calls `SessionStore.markExpired(sessionId)`; chat input disabled; toast: "This session has expired. Create a new session to continue."
- Document 404: inline error in `DocumentList` row.

**Validation Errors (400)**
- Unsupported document format: client-side validation in `FileUpload` prevents the request; shown inline.
- Server 400 on `ingest`: shown as per-file error in upload list.

**SSE Stream Errors**
- `error` event received from server: `useSSEStream` sets `status: 'error'`, `error: event.detail`; `StreamingMessage` replaced by inline error with a "Retry" button that calls `startStream()` again.
- **Connection drop before `done`** (network error, timeout, proxy close): `@microsoft/fetch-event-source` auto-retry is **disabled** (`onerror` always throws). `useSSEStream` sets `status: 'retrying'` and shows "Connection lost — retrying…" indicator. It re-POSTs the full `{ session_id, query }` — a fresh agentic pipeline run on the server. The `doneCommitted` ref prevents a duplicate assistant message if the server had already completed the pipeline before the drop. After 3 failed retries, `status` is set to `'error'`.
- **Server completes but `done` dropped in transit**: On retry, server runs the pipeline again and emits a new `done`. If `doneCommitted` is already `true` (the first `done` arrived before the drop), the second `done` is discarded. If `doneCommitted` is `false`, the new `done` is accepted — the user sees a valid (possibly slightly different) answer.

**Service Unavailable (503)**
- `apiClient` throws `ApiError { status: 503 }`.
- Toast: "The AI service is temporarily unavailable. Please try again."

### Monitoring

- All `ApiError` instances logged to `console.error` in development.
- Errors captured with `status`, `path`, and sanitized `detail` (no PII).
- No client-side error tracking service in initial scope (can add Sentry later).

---

## Testing Strategy

### Unit Tests (Vitest)

- `apiClient`: mock `fetch`; verify Authorization header injection, error parsing for 401/403/400/503.
- `AuthStore`: `setToken` decodes claims correctly; `isExpired` returns true past `exp`; `clearToken` resets state.
- `SessionStore`: `addSession` / `removeSession` / `markExpired` update state correctly; persist serialization round-trip.
- `HistoryStore`: `appendMessage` appends immutably; `clearHistory` removes only target session.
- `useSSEStream`: mock `fetchEventSource`; verify `thinking` → `streaming` → `done` state transitions; verify `stopStream` aborts.
- `FileUpload`: file format validation rejects unsupported MIME types before API call.

### Integration Tests (Vitest + MSW)

- Auth flow: mock `/v1/auth/callback` response → token stored in sessionStorage → claims decoded → redirect to `/chat`.
- Chat flow: mock `/v1/agent/stream` SSE sequence → thinking indicator shown → tokens accumulated → done persisted to HistoryStore.
- Session expiry: mock `POST /v1/agent/stream` returning 404 (session not found server-side) → `useSSEStream` calls `SessionStore.markExpired` → chat input disabled.
- Document ingest: mock `POST /v1/documents/ingest` → status badge shown; mock 400 → inline error shown.

### E2E Tests (Playwright)

- Full login → create session → send message → see thinking → see streaming tokens → see completed answer with citations.
- Mobile: session panel opens/closes as drawer below 768 px; message input sticky at bottom.
- Admin: file upload → progress → success badge; delete document → confirmation → list updated.
- Non-admin: upload/delete controls not rendered on Documents page.
- Token expiry: expired JWT in sessionStorage → redirect to login on protected route load.

---

## Security Considerations

- **JWT storage**: sessionStorage (clears on tab close); not localStorage (reduces XSS persistence window). Server-issued HttpOnly cookie would be ideal but is not supported by the current backend.
- **Role enforcement**: Admin controls hidden client-side via `useRole()` as a UX aid only; server enforces 403 on all admin endpoints — client-side hiding is not a security boundary.
- **SSE Authorization**: Bearer token sent in `Authorization` header (not query param) via `@microsoft/fetch-event-source`; token not exposed in server logs or browser history.
- **Markdown rendering**: `react-markdown` v9 sanitizes HTML by default; no `dangerouslySetInnerHTML` used.
- **File upload**: Client validates MIME type to prevent obviously wrong uploads; server validates actual content and rejects unsupported formats with HTTP 400.

---

## Performance & Scalability

- **Token streaming throttle**: `requestAnimationFrame` callback in `useSSEStream` batches React state updates from token events (~60 updates/sec max) to avoid re-render saturation.
- **`React.memo`** on `MessageBubble` and `StreamingMessage` prevents re-renders when sibling messages update.
- **`react-markdown` lazy render**: applied only to completed messages; deferred via `React.lazy` + `Suspense` for users who never receive Markdown content.
- **localStorage quota**: `HistoryStore` monitors serialized size on each write; displays a warning banner and evicts the oldest session's history when approaching 4 MB.
- **Pagination**: Document list uses server-side pagination (`page` / `page_size`) via `DocumentsAPI.list()`.
