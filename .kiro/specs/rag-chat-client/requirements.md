# Requirements Document

## Project Description (Input)
Build a RAG client like ChatGPT or Gemini. Support server-sent events, session and conversation history. Another page for document management for ingestion. Responsive design.

## Server Reference
Backend: `rag-graph-server` — FastAPI + LangGraph agentic RAG pipeline.
Base URL: `http://localhost:8000/v1` (configurable).
Auth: Google OAuth 2.0 → internal JWT (Bearer token, 15 min TTL by default).
Roles: `admin` (ingest/delete), `user` (chat/list).

### API Surface
| Endpoint | Method | Role | Description |
|---|---|---|---|
| `/v1/auth/login` | GET | public | Redirect to Google OAuth |
| `/v1/auth/callback` | GET | public | Returns `{ access_token, token_type, expires_in }` |
| `/v1/sessions` | POST | user | Create session → `{ session_id, expires_at }` |
| `/v1/sessions/{id}` | DELETE | user | End/delete session |
| `/v1/agent/invoke` | POST | user | Single-shot query → `{ answer, grounded, sources[] }` |
| `/v1/agent/stream` | POST | user | SSE stream → events: `thinking`, `token`, `done`, `error` |
| `/v1/documents/ingest` | POST | admin | Upload file → `{ doc_id, filename, chunk_count, status }` |
| `/v1/documents` | GET | user | List documents (paginated) |
| `/v1/documents/{id}` | GET | user | Get document |
| `/v1/documents/{id}` | DELETE | admin | Delete document + vectors |
| `/v1/documents/{id}` | PUT | admin | Replace document |
| `/v1/documents/{id}/reingest` | POST | admin | Re-embed document |
| `/v1/documents/reingest/bulk` | POST | admin | Bulk re-ingest all |

### SSE Event Types (`/v1/agent/stream`)
- `thinking` — `{ type, step, detail }` — agent thinking step (steps: `retrieving`, `grading`, `rewriting`, `verifying`)
- `token` — `{ token }` — incremental text token from `generate_answer` node
- `done` — `{ answer, grounded, sources[] }` — final complete answer
- `error` — `{ detail }` — stream-level error

### Key Constraints
- **No session list endpoint** — the server has no `GET /v1/sessions`; session list must be managed client-side.
- **No history endpoint** — conversation history lives in Redis via LangGraph checkpointer; client must persist message pairs locally.
- **Session TTL** — default 3600 s; each request must use `session_id` in body.
- **JWT TTL** — default 900 s (15 min); client must handle token expiry and re-authenticate.
- **CORS** — server allows `http://localhost:3000` by default; for development with Vite 7 (default port 5173), set `CORS_ORIGINS=http://localhost:5173` in the server `.env` before running locally.
- **Supported formats** — PDF, DOCX, TXT, Markdown, HTML.
- **Grounded flag** — `done` event includes `grounded: bool`; when `false`, no sources are returned.
- **`thinking` events** — agent emits intermediate steps before streaming tokens; the client should surface these to the user.

---

## Introduction
The RAG Chat Client is a web application that connects to the `rag-graph-server` backend. It provides a ChatGPT/Gemini-style conversational interface with real-time streaming via SSE, client-managed session and conversation history, agent thinking-step visibility, citation display, and a dedicated document management page for admins. The application is fully responsive across all viewport sizes.

---

## Requirements

### Requirement 1: Authentication and Authorization

**Objective:** As a user, I want to log in with my Google account and have my role (admin/user) automatically applied, so that I can access the features available to me.

#### Acceptance Criteria
1. When a user visits the application unauthenticated, the RAG Chat Client shall redirect them to the `/v1/auth/login` endpoint to initiate Google OAuth.
2. When the server returns an `access_token` from `/v1/auth/callback`, the RAG Chat Client shall store the token in memory or secure client-side storage and attach it as `Authorization: Bearer <token>` on all subsequent API requests.
3. The RAG Chat Client shall decode the JWT payload to determine the user's role (`admin` or `user`) and conditionally render admin-only UI controls (ingest, delete, reingest).
4. When the JWT approaches its expiry (`expires_in` seconds), the RAG Chat Client shall prompt the user to re-authenticate and preserve the current session state across re-login.
5. If a server response returns HTTP 401, the RAG Chat Client shall clear the stored token, redirect the user to the login page, and display a session-expired notification.
6. The RAG Chat Client shall provide a "Sign out" action that clears the stored token and session list, then redirects to the login page.

---

### Requirement 2: Session Management (Client-Side)

**Objective:** As a user, I want to create, switch between, and delete chat sessions, so that I can maintain separate conversations for different topics.

#### Acceptance Criteria
1. The RAG Chat Client shall maintain a client-side session list (e.g., in `localStorage`) containing session IDs, display names, and creation timestamps, since the server has no session-listing endpoint.
2. When a user creates a new session, the RAG Chat Client shall call `POST /v1/sessions`, persist the returned `session_id` and `expires_at` in the client-side session list, and navigate to the new session.
3. When a user selects a session from the session list panel, the RAG Chat Client shall load and display that session's locally stored conversation history.
4. When a user deletes a session, the RAG Chat Client shall prompt for confirmation, call `DELETE /v1/sessions/{session_id}`, and remove the session and its locally stored history.
5. The RAG Chat Client shall display a visual indicator (e.g., expiry countdown or badge) when a session is within 5 minutes of its TTL expiry.
6. If a session has expired (server returns 404 on use), the RAG Chat Client shall mark it as expired in the session list, disable chat input, and prompt the user to create a new session.
7. If no sessions exist, the RAG Chat Client shall display an empty state with a prompt to create a new session.

---

### Requirement 3: Streaming Chat with SSE

**Objective:** As a user, I want to send messages and receive streaming responses in real time with visibility into what the agent is doing, so that I can follow the reasoning process without waiting for a full response.

#### Acceptance Criteria
1. When a user submits a message, the RAG Chat Client shall call `POST /v1/agent/stream` with `{ session_id, query }` and open an SSE connection to receive the response.
2. When the RAG Chat Client receives a `thinking` event, it shall display the `detail` text as a transient "thinking" indicator (e.g., a status line above the response area) showing the current step (retrieving, grading, rewriting, or verifying).
3. When the RAG Chat Client receives a `token` event, it shall append the `token` string to the in-progress assistant message incrementally.
4. When the RAG Chat Client receives a `done` event, it shall finalize the assistant message, hide all thinking indicators, and display source citations if `grounded` is `true`.
5. When a `done` event includes `sources[]`, the RAG Chat Client shall render each source as a citation chip showing `filename` and `chunk_index`, collapsed by default with an expand option.
6. When a `done` event has `grounded: false`, the RAG Chat Client shall display the answer without citations and show a subtle "no sources" indicator.
7. When the RAG Chat Client receives an `error` event, it shall display the `detail` as an error notification and allow the user to retry.
8. If the SSE connection drops before a `done` event is received, the RAG Chat Client shall automatically retry the request up to 3 times (showing a "Connection lost — retrying…" indicator), then display a connection-lost error with a manual retry action if all attempts fail.
9. While a stream is active, the RAG Chat Client shall disable the message input and show a "Stop" button; when the "Stop" button is activated, it shall close the SSE connection and preserve the partial response received so far.
10. The RAG Chat Client shall render assistant response text with Markdown formatting (bold, italic, code blocks, numbered/bulleted lists).

---

### Requirement 4: Conversation History (Client-Side Persistence)

**Objective:** As a user, I want my conversation history saved locally so I can review past exchanges after page reloads.

#### Acceptance Criteria
1. The RAG Chat Client shall display all messages in the active session in chronological order, distinguishing user messages from assistant messages visually.
2. After each completed exchange (user message + assistant `done` event), the RAG Chat Client shall persist the message pair—including the full answer text, `grounded` flag, and `sources[]`—in `localStorage` keyed by `session_id`.
3. When a user opens a session, the RAG Chat Client shall restore and display its full locally stored message history.
4. While viewing a session with many messages, the RAG Chat Client shall automatically scroll to the latest message on load and after each new exchange completes.
5. The RAG Chat Client shall display a timestamp for each message indicating when it was sent or received.
6. When a user copies a message, the RAG Chat Client shall copy the raw Markdown text of that message to the clipboard.
7. If `localStorage` is unavailable, the RAG Chat Client shall degrade gracefully by keeping history in memory for the current tab only, and display a banner notifying the user that history will not persist across reloads.

---

### Requirement 5: Document Management (Admin)

**Objective:** As an admin user, I want to upload, view, and manage documents in the RAG knowledge base, so that the assistant has relevant content to retrieve.

#### Acceptance Criteria
1. The RAG Chat Client shall provide a dedicated "Documents" page accessible via main navigation; this page shall be visible to all roles but upload/delete controls shall only be active for `admin` users.
2. When an admin uploads one or more files on the Documents page, the RAG Chat Client shall submit each file to `POST /v1/documents/ingest` and display per-file upload progress.
3. The RAG Chat Client shall accept file types PDF, DOCX, TXT, Markdown, and HTML; if a user selects an unsupported file type, the RAG Chat Client shall reject it before upload and display an error listing accepted formats.
4. After a file is submitted, the RAG Chat Client shall display the returned `status` (`created` or `already_indexed`) and `chunk_count` for each file.
5. The RAG Chat Client shall display a paginated list of all documents fetched from `GET /v1/documents`, showing `filename`, `format`, `ingested_at`, `chunk_count`, and status.
6. When an admin deletes a document, the RAG Chat Client shall prompt for confirmation, call `DELETE /v1/documents/{doc_id}`, and remove the entry from the list on success.
7. When an admin re-ingests a single document, the RAG Chat Client shall call `POST /v1/documents/{doc_id}/reingest` and display the updated `chunk_count`.
8. When an admin triggers bulk re-ingest, the RAG Chat Client shall call `POST /v1/documents/reingest/bulk` and display the summary result (`total`, `succeeded`, `failed`, `errors`).
9. If a request returns HTTP 400 (unsupported format) or HTTP 404 (not found), the RAG Chat Client shall display the server error message inline without crashing.
10. When a non-admin user views the Documents page, the RAG Chat Client shall display documents in read-only mode and hide upload, delete, and reingest controls.

---

### Requirement 6: Responsive Design and Layout

**Objective:** As a user, I want the application to be fully usable on any screen size, so that I can interact from desktop, tablet, or mobile.

#### Acceptance Criteria
1. The RAG Chat Client shall render all pages correctly at viewport widths from 320 px to 2560 px without horizontal scrolling or content overflow.
2. While on a mobile viewport (width < 768 px), the RAG Chat Client shall collapse the session list panel into a slide-in drawer accessible via a menu toggle button.
3. The RAG Chat Client shall ensure all interactive elements meet a minimum touch target size of 44 × 44 px on mobile viewports.
4. The RAG Chat Client shall adapt the Documents page to a single-column list on mobile and a multi-column layout on larger viewports.
5. The RAG Chat Client shall use fluid typography and spacing so that text remains readable at all supported viewport sizes.
6. While on a mobile viewport, the RAG Chat Client shall position the message input and send button at the bottom of the viewport, persistently visible above the keyboard.

---

### Requirement 7: Navigation and Application Shell

**Objective:** As a user, I want clear navigation between Chat and Documents, so that I can move between features without losing context.

#### Acceptance Criteria
1. The RAG Chat Client shall provide persistent top-level navigation with clearly labeled links to "Chat" and "Documents" pages.
2. When a user navigates between pages, the RAG Chat Client shall preserve the active session selection and locally stored conversation history without resetting state.
3. The RAG Chat Client shall indicate the currently active page in the navigation using a visual highlight or active state.
4. If a user navigates to an unknown route, the RAG Chat Client shall display a 404 page with a link back to the Chat page.
5. The RAG Chat Client shall display the authenticated user's email and role in the navigation bar or sidebar header.

---

### Requirement 8: Error Handling and Resilience

**Objective:** As a user, I want the application to handle network and server errors gracefully, so that failures do not leave me in an unrecoverable state.

#### Acceptance Criteria
1. If any API request returns a non-2xx response, the RAG Chat Client shall display a user-friendly error message without crashing the application.
2. If the backend is unreachable on load, the RAG Chat Client shall display a connection error banner and provide a manual retry button.
3. While any asynchronous operation is pending, the RAG Chat Client shall prevent duplicate submissions by disabling the triggering control.
4. If an SSE stream emits an `error` event or closes unexpectedly, the RAG Chat Client shall surface the error inline in the conversation and restore the message input.
5. The RAG Chat Client shall display HTTP 403 responses as "You do not have permission for this action" without exposing internal details.
