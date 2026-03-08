# Implementation Plan

## Task Summary
- **12 major tasks, 32 sub-tasks**
- All 8 requirements covered (1–8)
- Estimated 1–3 hours per sub-task
- Parallel markers `(P)` applied where tasks have no shared files or data dependencies

---

- [ ] 1. Project setup and dependency configuration

- [ ] 1.1 Bootstrap the Vite 7 + React 19 + TypeScript project and configure Tailwind CSS v4
  - Initialize a new Vite project using the React + TypeScript template
  - Configure Tailwind CSS v4 using CSS-first configuration in the main stylesheet (no `tailwind.config.js`)
  - Set up TypeScript strict mode and path aliases (e.g. `@/` → `src/`)
  - Add environment variable support for `VITE_API_BASE_URL` and `VITE_CORS_ORIGIN`
  - _Requirements: 7.1_

- [ ] 1.2 Install and initialize shadcn/ui with React 19 and Tailwind v4 compatibility
  - Run the shadcn/ui CLI targeting Vite + React 19 installation mode
  - Add core components needed across the app: Button, Sheet, Dialog, Sonner (toast), Badge, ScrollArea, Separator
  - Verify all components work without `forwardRef` (React 19 plain ref support)
  - _Requirements: 6.1, 7.1_

- [ ] 1.3 Install remaining runtime dependencies
  - Add React Router v7, Zustand 5, `@microsoft/fetch-event-source`, `react-markdown`, `rehype-highlight`, `date-fns`
  - Add dev dependencies: Vitest, `@testing-library/react`, MSW, Playwright
  - Confirm package compatibility matrix (React 19 peer deps)
  - _Requirements: 3.1, 4.1_

---

- [ ] 2. API client foundation and backend modules

- [ ] 2.1 Build the base API client with authentication and error normalization
  - Read the JWT token from AuthStore at call-time (not at construction) so token refresh is automatic and no ordering dependency on AuthStore initialization exists
  - Attach `Authorization: Bearer <token>` header to all non-public endpoints
  - Normalize all non-2xx responses into a typed `ApiError` (status, code, detail)
  - Configure base URL from the `VITE_API_BASE_URL` environment variable
  - _Requirements: 1.2, 8.1, 8.5_

- [ ] 2.2 (P) Implement the Auth API module
  - Provide a function to redirect the browser to `/v1/auth/login`
  - Provide a function to exchange the OAuth callback `code`+`state` query params by calling `/v1/auth/callback` and returning the token response
  - _Requirements: 1.1, 1.2_

- [ ] 2.3 (P) Implement the Session API module
  - Implement session creation via `POST /v1/sessions` and return the `session_id` + `expires_at`
  - Implement session deletion via `DELETE /v1/sessions/{id}`
  - _Requirements: 2.2, 2.4_

- [ ] 2.4 (P) Implement the Documents API module
  - Implement file ingestion via `POST /v1/documents/ingest` (multipart, optional `force` param)
  - Implement paginated list via `GET /v1/documents` with `page` and `page_size` params
  - Implement get, delete, single reingest, and bulk reingest endpoints
  - _Requirements: 5.2, 5.5, 5.6, 5.7, 5.8_

- [ ] 2.5 (P) Implement the Agent API module
  - Implement the single-shot invoke endpoint via `POST /v1/agent/invoke`
  - Implement the streaming endpoint via `POST /v1/agent/stream` using `@microsoft/fetch-event-source`
  - Open the SSE connection with `method: 'POST'`, Authorization header, and JSON body; set `openWhenHidden: false`
  - Configure `onerror` to always throw (disables library auto-retry); expose typed callbacks for `thinking`, `token`, `done`, and `error` events
  - Accept an `AbortSignal` for external cancellation
  - _Requirements: 3.1, 3.7, 3.8_

---

- [ ] 3. Authentication state and login flow

- [ ] 3.1 Implement the auth store with JWT persistence and expiry detection
  - Store the raw JWT token in sessionStorage (clears on tab close) via Zustand persist middleware
  - Decode the JWT payload on token set to extract email, role, and expiry timestamp — no signature verification needed (server already validated)
  - Expose an `isExpired()` check comparing the `exp` claim to the current time
  - Expose `setToken` and `clearToken` actions
  - _Requirements: 1.2, 1.3, 1.4, 1.5_

- [ ] 3.2 Build the LoginPage and AuthCallbackPage
  - LoginPage renders a "Sign in with Google" button that calls the Auth API login redirect
  - AuthCallbackPage reads `code` and `state` from the URL, calls the Auth API callback exchange, stores the token via AuthStore, and redirects to `/chat`
  - On token storage, decode the JWT to confirm role before redirecting
  - _Requirements: 1.1, 1.2_

- [ ] 3.3 (P) Implement the useAuth and useRole hooks
  - `useAuth` checks `AuthStore.isExpired()` on mount; if expired clears the token and sets unauthenticated state; exposes `isAuthenticated` and `claims`
  - `useRole` derives `isAdmin` and `isUser` predicates from `AuthStore.claims.role`
  - Build a `ProtectedRoute` wrapper using `useAuth` that redirects unauthenticated users to `/login?next=<path>`
  - _Requirements: 1.3, 1.4, 1.5, 1.6_

---

- [ ] 4. (P) Client-side state stores for sessions and history

- [ ] 4.1 (P) Implement the session store with localStorage persistence
  - Store the session list as an array of `SessionMeta` (session_id, display_name, created_at, expires_at, expired flag)
  - Persist to localStorage key `rag_sessions` via Zustand persist middleware with a `_hasHydrated` guard
  - Expose `addSession`, `removeSession`, `markExpired`, and `setActive` actions
  - Sort sessions by `created_at` descending in the session list selector
  - _Requirements: 2.1, 2.5, 2.6, 2.7_

- [ ] 4.2 (P) Implement the history store with localStorage persistence
  - Store message arrays keyed by `session_id` in a `Record<string, Message[]>` map
  - Persist to localStorage key `rag_histories` via Zustand persist middleware
  - Expose `appendMessage`, `getHistory`, and `clearHistory` actions; generate message IDs via `crypto.randomUUID()`
  - Monitor serialized storage size on each write and trigger a quota warning flag when approaching 4 MB
  - _Requirements: 4.1, 4.2, 4.7_

---

- [ ] 5. App shell and routing

- [ ] 5.1 Configure React Router v7 route tree
  - Define public routes: `/login` and `/auth/callback`
  - Define protected routes under a `ProtectedRoute` wrapper: `/chat`, `/documents`, and a catch-all 404 page
  - Redirect `/` to `/chat`
  - _Requirements: 7.1, 7.3, 7.4_

- [ ] 5.2 Build the AppShell layout and NavBar
  - AppShell renders NavBar at the top, session drawer trigger (hamburger) on mobile, and `<Outlet />` for page content
  - NavBar shows links to "Chat" and "Documents" with an active-page visual highlight
  - Display the authenticated user's email and role badge in the NavBar
  - Provide a "Sign out" action that calls `AuthStore.clearToken()`, `SessionStore` clear-all, and `HistoryStore` clear-all, then redirects to `/login` (prevents a subsequent user on the same browser from seeing prior session data)
  - _Requirements: 1.6, 7.1, 7.2, 7.3, 7.5_

---

- [ ] 6. Session management UI

- [ ] 6.1 Build the SessionPanel component
  - Display the client-side session list from SessionStore in reverse chronological order
  - Show a "New Session" button and a delete (trash) icon per session row
  - Show a TTL expiry warning badge when `expires_at` is within 5 minutes of now (using date-fns)
  - Mark expired sessions visually and disable the chat input for them
  - Display an empty state with a prompt to create a new session when the list is empty
  - _Requirements: 2.1, 2.5, 2.6, 2.7_

- [ ] 6.2 Wire session creation and deletion to the API and stores
  - On "New Session": call the Session API, add the result to SessionStore with an auto-generated display name ("Chat " + formatted date), and navigate to `/chat`
  - On "Delete": show a confirmation dialog, call `DELETE /v1/sessions/{id}` on confirm, remove from SessionStore, and call `HistoryStore.clearHistory` to avoid orphan data
  - If the server returns 404 when deleting, still remove from the client store and show a toast
  - _Requirements: 2.2, 2.3, 2.4_

---

- [ ] 7. SSE streaming engine

- [ ] 7.1 Implement the core useSSEStream hook
  - Manage SSE connection lifecycle: create an AbortController per stream, call `AgentAPI.stream()`, and clean up on component unmount
  - Dispatch state transitions: `idle` → `thinking` (on first thinking event) → `streaming` (on first token) → `done` or `error`
  - Accumulate token strings in a `useRef` and flush to `partialContent` state via `requestAnimationFrame` (max ~60 updates/sec) to avoid re-render saturation
  - On `thinking` event: update `thinkingDetail` with the `detail` text
  - On `done` event: commit the completed message to HistoryStore and reset partial content
  - Expose `startStream(sessionId, query)` and `stopStream()` actions; `stopStream` fires `AbortController.abort()` and preserves `partialContent`
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.9_

- [ ] 7.2 Implement reconnection retry and done-event idempotency
  - On stream error (connection drop before `done`): set `status: 'retrying'`, increment `retryCount`, wait `1s × retryCount`, then re-invoke `AgentAPI.stream()` with the same `sessionId` and `query` as a full re-POST
  - Allow a maximum of 3 retry attempts; after exhaustion set `status: 'error'`
  - Maintain a `doneCommitted` ref (boolean, initialized to `false` on each new `startStream` call): when `done` arrives, only commit to HistoryStore if `doneCommitted` is `false`, then set it to `true`; discard subsequent `done` events for the same turn
  - Do not reset `doneCommitted` between retry attempts within the same turn — if the first attempt already committed `done`, retries silently skip it
  - If a 401 response arrives in `onerror`, skip retries, clear the auth token, and redirect to `/login`
  - _Requirements: 3.7, 3.8, 3.9, 8.4_

---

- [ ] 8. Chat UI components

- [ ] 8.1 (P) Build the MessageInput component
  - Render a textarea that submits on Enter (with Shift+Enter for newline) or on "Send" button click
  - Disable the textarea and "Send" button while `status` is `thinking`, `streaming`, or `retrying`
  - Show a "Stop" button only while streaming; clicking it calls `stopStream()` and preserves the partial response
  - Prevent submission when the active session is marked expired
  - _Requirements: 3.1, 3.9, 2.6_

- [ ] 8.2 (P) Build the ThinkingIndicator and StreamingMessage components
  - ThinkingIndicator shows the current `thinkingDetail` text with an animated pulse icon; maps step names to icons (search, check, edit, shield); shows "Connection lost — retrying (N/3)" text when `status === 'retrying'`; hidden when `status` is `idle`, `done`, or `error`
  - StreamingMessage renders `partialContent` as plain preformatted text with a blinking cursor appended while `status === 'streaming'`; applies `React.memo` to prevent unnecessary re-renders
  - _Requirements: 3.2, 3.3_

- [ ] 8.3 Build the MessageBubble and SourceCitations components
  - MessageBubble renders completed messages: user messages as plain text, assistant messages via `react-markdown` with `rehype-highlight` for code block syntax highlighting
  - Apply `React.memo` to prevent re-renders when sibling messages are appended
  - Show a copy-to-clipboard button per message that writes the raw Markdown text
  - Display the message timestamp (formatted with date-fns)
  - SourceCitations renders a collapsed "N sources" button when `grounded: true`; expands to list each source's filename, chunk index, and score percentage; not rendered when `grounded: false` (show "No sources" label instead)
  - _Requirements: 3.4, 3.5, 3.6, 3.10, 4.5, 4.6_

- [ ] 8.4 Build the ChatPanel and MessageList
  - ChatPanel composes MessageList, ThinkingIndicator, StreamingMessage, and MessageInput in a flex column layout
  - MessageList reads the active session's history from HistoryStore and renders MessageBubble for each completed message
  - Auto-scroll to the latest message on session load and after each completed exchange using a scroll anchor ref
  - Show an empty state when history is empty for the active session
  - _Requirements: 3.1, 4.1, 4.3, 4.4_

---

- [ ] 9. (P) Document management

- [ ] 9.1 (P) Build the FileUpload component
  - Support drag-and-drop and file picker input; accept PDF, DOCX, TXT, Markdown, and HTML MIME types
  - Validate file types client-side before upload; reject unsupported files immediately with an inline error listing accepted formats
  - Show per-file upload progress with a status badge: uploading, done (with chunk count), or error (with server message)
  - Only render active upload controls when `useRole().isAdmin` is `true`
  - _Requirements: 5.2, 5.3, 5.4, 5.10_

- [ ] 9.2 (P) Build the DocumentList and DocumentRow components
  - Fetch and display the paginated document list from `GET /v1/documents` (page and page_size controls)
  - Each row shows filename, format, ingested_at (date-fns formatted), and chunk_count
  - Admin-only action buttons per row: delete (with confirmation dialog) and single reingest
  - Show the inline server error message on 400 or 404 responses without crashing
  - Non-admin users see the list in read-only mode with no action buttons
  - _Requirements: 5.5, 5.6, 5.7, 5.9, 5.10_

- [ ] 9.3 Build the DocumentsPage
  - Compose FileUpload and DocumentList in the page layout
  - Add a "Bulk Re-ingest" button (admin only) that calls the bulk reingest endpoint and shows the summary result (total, succeeded, failed, errors)
  - Refresh the DocumentList after any successful ingest, delete, or reingest operation
  - _Requirements: 5.1, 5.8, 5.9_

---

- [ ] 10. Responsive design

- [ ] 10.1 Implement the mobile session drawer
  - On viewports < 768px, render SessionPanel inside a shadcn/ui Sheet (slide-in drawer) instead of a fixed sidebar
  - Add a hamburger menu button in the AppShell NavBar on mobile that opens/closes the drawer
  - Ensure the drawer closes automatically when a session is selected
  - _Requirements: 6.1, 6.2_

- [ ] 10.2 Apply responsive layout adjustments across all pages
  - Position the MessageInput and send/stop buttons as a sticky footer at the bottom of the viewport on mobile viewports, visible above the software keyboard
  - Ensure all interactive controls meet the 44×44px minimum touch target size on mobile
  - Switch the DocumentsPage to a single-column list layout below 768px and a multi-column layout above
  - Apply fluid typography and spacing using Tailwind v4 responsive utilities across Chat and Documents pages
  - _Requirements: 6.1, 6.3, 6.4, 6.5, 6.6_

---

- [ ] 11. Error handling and resilience polish

- [ ] 11.1 Wire global API error responses to toast notifications
  - Integrate Sonner toast system; surface all `ApiError` instances as toasts with user-friendly messages
  - 401 responses: clear auth token, show "Session expired — please sign in again" toast, redirect to `/login`
  - 403 responses: show "You do not have permission for this action" inline where the action was triggered
  - 503 responses: show "The AI service is temporarily unavailable" toast
  - Network/fetch errors on page load: show a "Cannot reach server" connection banner with a manual retry button
  - _Requirements: 8.1, 8.2, 8.5_

- [ ] 11.2 Implement SSE error recovery UX and localStorage resilience
  - Display an inline error message with a "Retry" button in the chat panel when `status === 'error'` (after all retries exhausted)
  - Show the "Connection lost — retrying (N/3)" state in ThinkingIndicator during each retry attempt
  - Display a persistent banner when `HistoryStore` detects localStorage usage approaching 4 MB, informing the user that old sessions may be evicted
  - When localStorage is unavailable, fall back to in-memory history and display a "History will not persist" banner (Req 4.7)
  - Prevent duplicate API submissions by disabling triggering controls during any pending async operation
  - _Requirements: 3.7, 3.8, 4.7, 8.3, 8.4_

---

- [ ] 12. Testing

- [ ] 12.1 Write unit tests for core state and API modules
  - AuthStore: `setToken` correctly decodes claims; `isExpired` returns true past `exp`; `clearToken` resets all state
  - SessionStore: `addSession`/`removeSession`/`markExpired` mutate state correctly; localStorage round-trip serialization
  - HistoryStore: `appendMessage` appends immutably per session; `clearHistory` removes only the target session
  - apiClient: Authorization header injected; `ApiError` correctly parsed for 401, 403, 400, 503; public endpoint skips header
  - FileUpload validation: accepted MIME types pass; unsupported types are rejected before any API call
  - _Requirements: 1.2, 2.1, 4.2, 5.3, 8.1_

- [ ] 12.2 (P) Write unit tests for the useSSEStream hook
  - Mock `fetchEventSource` to emit controlled event sequences
  - Verify state transitions: idle → thinking → streaming → done; token accumulation in ref
  - Verify `stopStream` aborts the connection and preserves `partialContent`
  - Verify `doneCommitted` guard: second `done` event for the same turn is discarded
  - Verify retry loop: after a connection drop, hook re-POSTs up to 3 times, then sets `status: 'error'`
  - Verify 401 in `onerror` skips retries, clears token, and triggers redirect
  - _Requirements: 3.1, 3.7, 3.8, 3.9, 8.4_

- [ ] 12.3 (P) Write integration tests using MSW
  - Auth callback flow: mock `/v1/auth/callback` response → token in sessionStorage → claims decoded → redirect to `/chat`
  - Full SSE stream: mock `/v1/agent/stream` with thinking + token + done sequence → ThinkingIndicator shows steps → tokens accumulate → done message persisted to HistoryStore
  - Session expiry: mock `POST /v1/agent/stream` returning 404 (session not found server-side) → `useSSEStream` calls `SessionStore.markExpired` → chat input disabled (note: DELETE 404 is a separate flow — it silently removes from the local store without marking expired)
  - Document ingest: mock `POST /v1/documents/ingest` → status badge shown; mock 400 response → inline error shown without crash
  - Role-based rendering: non-admin user → upload/delete controls absent on Documents page
  - _Requirements: 1.1, 2.4, 3.1, 3.4, 5.3, 5.10_

- [ ]* 12.4 Write E2E tests with Playwright
  - Full authenticated flow: login → create session → send message → see thinking steps → see streaming tokens → see completed answer with citation chips
  - Mobile viewport: session panel opens and closes as a drawer; message input is sticky at the bottom
  - Admin document management: file upload → progress → success badge; document delete → confirmation → list updated
  - Non-admin document page: upload and delete controls are not rendered
  - JWT expiry handling: set an expired token in sessionStorage, load a protected route, verify redirect to `/login`
  - _Requirements: 1.5, 2.2, 3.2, 3.4, 3.5, 5.2, 5.6, 5.10, 6.2_
