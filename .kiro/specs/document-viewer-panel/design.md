# Design Document — Document Viewer Panel

## Overview

**Purpose**: This feature delivers inline document viewing to chat users, allowing them to inspect RAG-retrieved source documents without leaving the conversation interface.

**Users**: All authenticated chat users will utilize this when reviewing source citations attached to assistant responses — clicking a source filename opens the document in a dedicated panel.

**Impact**: Modifies `ChatPage` from a single-column layout to a responsive split-column layout (message list + document viewer). Extends `SourceCitations` with click affordances. Adds a new Zustand store, a new API module, and four renderer sub-components.

### Goals
- Display inline document content (PDF, MD, HTML, TXT) when a source citation is clicked
- Provide expand/collapse layout control on desktop; full-screen dialog on mobile
- Trigger download for unsupported formats without blocking the chat workflow
- Reuse existing patterns: Zustand stores, `apiClient`, Radix Dialog, `react-markdown`

### Non-Goals
- Full-text search within displayed documents
- Document editing or annotation
- Support for file formats beyond the six covered extensions (`.pdf`, `.md`, `.markdown`, `.html`, `.htm`, `.txt`)
- Persistent panel state across browser sessions

---

## Architecture

### Existing Architecture Analysis

`ChatPage` currently renders a single `<ChatPanel />` that fills `flex-1` within `AppShell`'s `<main>` element. `SourceCitations` is a pure presentational component rendering a static filename `<span>`. `apiClient` handles all server communication but only supports JSON response bodies.

Existing patterns to preserve:
- Components access Zustand stores directly (no React Context)
- Data fetching side effects live in components via `useEffect` (not in stores)
- `apiClient` centralises auth headers and error handling
- Radix Dialog used for mobile drawers in `AppShell`
- Tailwind `md:` breakpoint (≥ 768 px) separates mobile from desktop layout

### Architecture Pattern & Boundary Map

```mermaid
graph TB
    subgraph ChatPage_Layout [ChatPage - Layout Host]
        CP[ChatPanel]
        DVP[DocumentViewerPanel]
    end

    subgraph State [State Layer]
        DVST[useDocumentViewerStore]
    end

    subgraph API_Layer [API Layer]
        DVAPI[documentViewerAPI]
        AC[apiClient extended]
    end

    subgraph DVP_Internals [DocumentViewerPanel Internals]
        Header[PanelHeader]
        PDF[PdfRenderer]
        MDR[MarkdownRenderer]
        HTM[HtmlRenderer]
        TXT[PlainTextRenderer]
        DLD[DownloadPrompt]
    end

    SC[SourceCitations] -->|openDocument| DVST
    SC -->|reads activeDocId| DVST
    ChatPage_Layout -->|reads isOpen, isExpanded| DVST
    DVP -->|reads activeDocId, activeFilename| DVST
    DVP -->|fetches content| DVAPI
    DVAPI -->|getBlob| AC
    DVP --> DVP_Internals
```

**Architecture Integration**:
- Selected pattern: Feature Store (Zustand) — panel state owned by `useDocumentViewerStore`; layout driven by store flags in `ChatPage`
- Domain boundaries: document viewing is scoped to `ChatPage`; `AppShell` and router unchanged
- Existing patterns preserved: direct store access in components, `apiClient` auth/error handling, Radix Dialog for mobile
- New components rationale: store (cross-cutting state), API module (new endpoint), panel + renderers (new UI surface)

### Technology Stack

| Layer | Choice / Version | Role in Feature | Notes |
|-------|------------------|-----------------|-------|
| UI Framework | React 19.1 + TypeScript 5.8 | All new components | Existing; no change |
| State | Zustand 5.0 | `useDocumentViewerStore` | Existing pattern |
| Styling | Tailwind CSS 4.1 + `cn()` utility | Panel layout, responsive classes | Existing; `md:` breakpoint for desktop/mobile split |
| Mobile Overlay | `@radix-ui/react-dialog` 1.1 | Full-screen document dialog on mobile | Existing dependency |
| Markdown Rendering | `react-markdown` 9 + `rehype-highlight` 7 | Render `.md` documents | Existing; same config as `MessageBubble` |
| PDF Rendering | Native `<iframe>` + Blob URL | Render `.pdf` inline with browser-native controls | No new dependency; see `research.md` §PDF |
| HTML Rendering | `<iframe srcdoc sandbox>` | Sandboxed `.html` rendering | No new dependency; see `research.md` §HTML |
| Scroll | `@radix-ui/react-scroll-area` | Scrollable content area inside panel | Existing dependency |
| Icons | `lucide-react` 0.469 | Panel controls (X, Maximize2, Minimize2, Download) | Existing |

---

## System Flows

### Document Open Sequence

```mermaid
sequenceDiagram
    participant User
    participant SC as SourceCitations
    participant Store as useDocumentViewerStore
    participant DVP as DocumentViewerPanel
    participant API as documentViewerAPI
    participant Server as RAG Server

    User->>SC: clicks filename label
    SC->>Store: openDocument(doc_id, filename)
    Store-->>DVP: isOpen=true, activeDocId, activeFilename set
    Note over DVP: useEffect triggers on activeDocId change
    DVP->>DVP: create AbortController
    DVP->>API: getContent(activeDocId, signal)
    API->>Server: GET /documents/{docId}/content
    Server-->>API: binary/text response + Content-Type
    API-->>DVP: DocumentContent (typed union)
    DVP->>DVP: render by format (PDF/MD/HTML/TXT/unsupported)
```

**Key decisions**: AbortController is created per `activeDocId` change and cleaned up on unmount or re-trigger. If the user clicks a second source before the first fetch completes, the previous controller is aborted and a new fetch begins.

### Panel Layout State Machine

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Loading : openDocument()
    Loading --> Displaying : fetch success
    Loading --> FetchError : fetch failure
    Displaying --> Loading : openDocument() with new docId
    Displaying --> Expanded : toggleExpanded()
    Expanded --> Displaying : toggleExpanded()
    Displaying --> Closed : closeDocument()
    Expanded --> Closed : closeDocument()
    FetchError --> Loading : retry
    FetchError --> Closed : closeDocument()
```

---

## Requirements Traceability

| Requirement | Summary | Components | Interfaces | Flows |
|-------------|---------|------------|------------|-------|
| 1.1–1.7 | Desktop split layout, expand/collapse | `ChatPage`, `DocumentViewerPanel`, `useDocumentViewerStore` | `DocumentViewerStore` state/actions | Panel State Machine |
| 2.1–2.4 | Mobile full-page dialog | `DocumentViewerPanel` (Dialog branch), `useIsMobile` | — | — |
| 3.1–3.6 | Source citation click, active highlight, loading/error | `SourceCitations`, `useDocumentViewerStore` | `DocumentViewerStore.openDocument` | Document Open Sequence |
| 4.1–4.5 | Authenticated fetch, 404/error handling, cancellation | `documentViewerAPI`, `apiClient` (extended) | `documentViewerAPI.getContent`, `apiClient.getBlob` | Document Open Sequence |
| 5.1–5.3 | MD inline rendering with sanitisation | `MarkdownRenderer` | `MarkdownRendererProps` | — |
| 6.1–6.4 | PDF inline rendering, page nav, download, fallback | `PdfRenderer` | `PdfRendererProps` | — |
| 7.1–7.3 | Sandboxed HTML rendering, download | `HtmlRenderer` | `HtmlRendererProps` | — |
| 8.1–8.3 | Preformatted TXT rendering, download | `PlainTextRenderer` | `PlainTextRendererProps` | — |
| 9.1–9.4 | Download-only for unsupported formats | `DownloadPrompt` | `DownloadPromptProps` | — |
| 10.1–10.5 | Panel header: filename, controls, active citation | `DocumentViewerPanel` (header), `SourceCitations` | `DocumentViewerStore.activeDocId` | — |

---

## Components and Interfaces

### Component Summary

| Component | Layer | Intent | Req Coverage | Key Dependencies | Contracts |
|-----------|-------|--------|--------------|-----------------|-----------|
| `useDocumentViewerStore` | State | Panel open/expand state + active doc tracking | 1, 2, 3, 10 | Zustand 5 | State |
| `documentViewerAPI` | API | Fetch document content from RAG server | 4 | `apiClient` (extended) | Service |
| `apiClient` (extended) | API | `getBlob()` for binary/text responses | 4 | `fetch`, `authStore` | Service |
| `DocumentViewerPanel` | UI — Panel | Layout host, format dispatcher, header, mobile dialog | 1, 2, 4, 6, 7, 8, 9, 10 | `useDocumentViewerStore`, `documentViewerAPI`, Radix Dialog, `useIsMobile` | State, Service |
| `SourceCitations` (modified) | UI — Message | Clickable source labels, active-state highlight | 3, 10.5 | `useDocumentViewerStore` | State |
| `ChatPage` (modified) | UI — Page | Split-column layout host | 1 | `useDocumentViewerStore` | State |
| `PdfRenderer` | UI — Renderer | PDF via native iframe + Blob URL | 6 | — | — |
| `MarkdownRenderer` | UI — Renderer | MD via react-markdown | 5 | `react-markdown`, `rehype-highlight` | — |
| `HtmlRenderer` | UI — Renderer | Sandboxed HTML via iframe srcdoc | 7 | — | — |
| `PlainTextRenderer` | UI — Renderer | Preformatted plain text | 8 | — | — |
| `DownloadPrompt` | UI — Renderer | Download-only notice + button | 9 | — | — |
| `useIsMobile` | Hook | Reactive breakpoint detection (< 768 px) | 2 | `window.matchMedia` | — |

---

### State Layer

#### `useDocumentViewerStore`

| Field | Detail |
|-------|--------|
| Intent | Central store for document viewer panel open/expand state, active document identity, and scroll-reset signalling |
| Requirements | 1.1–1.7, 2.1, 3.1–3.6, 10.1–10.5 |

**Responsibilities & Constraints**
- Owns whether the panel is open and expanded
- Owns the identity (`doc_id`, `filename`) of the currently requested document
- Does NOT own loading status or fetched content — those are local state in `DocumentViewerPanel`
- Must be reset (`closeDocument`) when the panel is dismissed from either mobile dialog or desktop close button

**Dependencies**
- External: Zustand 5.0 — store creation (P0)

**Contracts**: State [x]

##### State Management

```typescript
type DocumentViewerStore = {
  // State
  isOpen: boolean
  isExpanded: boolean
  activeDocId: string | null
  activeFilename: string | null
  scrollResetKey: number        // incremented on every openDocument call to trigger scroll-to-top

  // Actions
  openDocument: (docId: string, filename: string) => void
  closeDocument: () => void
  toggleExpanded: () => void
}
```

- **State model**: Single flat Zustand slice; no persistence (session-only)
- **Persistence**: In-memory only; resets on page reload
- **Concurrency**: Zustand state updates are synchronous; no race condition risk at store level

**Implementation Notes**
- `openDocument` sets `isOpen: true`, `activeDocId`, `activeFilename`, and **always increments `scrollResetKey`** — even when `doc_id` is unchanged. This is the only mechanism that satisfies Req 3.2 (scroll-to-top on same-document re-click) because Zustand will not re-render subscribers if `activeDocId` does not change. `DocumentViewerPanel` and the `ScrollArea` inside it watch `scrollResetKey` to reset scroll position without re-fetching.
- `closeDocument` resets all fields to initial state including `isExpanded: false` and `scrollResetKey: 0`

---

### API Layer

#### `apiClient` extension

| Field | Detail |
|-------|--------|
| Intent | Add `getBlob()` to support non-JSON (binary/text) response bodies with auth and error handling |
| Requirements | 4.1–4.5 |

**Responsibilities & Constraints**
- Must reuse `authHeaders()` and `parseError()` from the existing module
- Must support `AbortSignal` for cancellation
- Must throw `ApiError` on non-OK responses (consistent with existing methods)

**Contracts**: Service [x]

##### Service Interface

```typescript
// Addition to existing apiClient object in src/api/apiClient.ts
interface ApiClientBlob {
  getBlob(
    path: string,
    signal?: AbortSignal
  ): Promise<{ blob: Blob; contentType: string; size: number }>
}
```

- Preconditions: `path` is a valid API path; optional `signal` from `AbortController`
- Postconditions: Returns `Blob` with `contentType` from `Content-Type` header; `size` from `Content-Length` header (or `blob.size` if header absent)
- Invariants: Throws `ApiError` on non-OK status; calls `handle401()` on 401

---

#### `documentViewerAPI`

| Field | Detail |
|-------|--------|
| Intent | Fetch document content from `GET /documents/{docId}/content` and return a typed `DocumentContent` union |
| Requirements | 4.1–4.5 |

**Responsibilities & Constraints**
- Determines `DocumentFormat` from `filename` extension (not from server Content-Type — see `research.md`)
- Returns a discriminated union with format-specific content shape
- Caller is responsible for providing `AbortSignal` and revoking Blob URLs (for PDF)

**Dependencies**
- Outbound: `apiClient.getBlob` — binary/text fetch (P0)

**Contracts**: Service [x]

##### Service Interface

```typescript
// src/api/documentViewerAPI.ts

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

export interface DocumentViewerAPI {
  getContent(docId: string, filename: string, signal?: AbortSignal): Promise<DocumentContent>
}
```

- Preconditions: `docId` is a valid document identifier; `filename` is the source filename used for format detection
- Postconditions: Returns `DocumentContent` typed by detected format
- Invariants: Throws `ApiError` on server errors; never stores the blob internally

**Implementation Notes**
- Format detection: `filename.split('.').pop()?.toLowerCase()` → map to `DocumentFormat`
- Extensions `.md` and `.markdown` both map to `'md'`; `.html` and `.htm` both map to `'html'`
- For `'pdf'`, `'md'`, `'html'`, `'txt'`: call `apiClient.getBlob()`; for text formats, call `blob.text()` to get string before returning
- For `'unsupported'`: still calls `apiClient.getBlob()` to retrieve `mimeType` from `contentType` for display, but returns `{ format: 'unsupported', mimeType }` without `blob` in the return value (blob is GC'd)

##### API Contract

| Method | Endpoint | Request | Response | Errors |
|--------|----------|---------|----------|--------|
| GET | `/documents/{docId}/content` | Auth header; optional `?disposition=attachment` to force download mode | Binary/text body; `Content-Type` matches file format; `Content-Disposition: inline` for PDF/MD/HTML/TXT, `attachment` for all other formats | 401, 404, 500 |

**Notable response headers**:
- `Content-Disposition`: `inline` for supported inline formats (PDF, MD, HTML, TXT); `attachment` for unsupported formats — independently confirms the inline/download-only split in the design
- `ETag`: SHA-256 hash of file content (e.g., `"abc123def456"`) — browser handles `If-None-Match` caching automatically; no client action required
- `Cache-Control`: `private, max-age=3600` — responses cached for 1 hour per session
- `Accept-Ranges: bytes` — server supports HTTP 206 partial/range requests (relevant for large PDFs if needed in future)

**Download button note**: Although `?disposition=attachment` exists on the server, the client **cannot use a direct URL** for the download button because Bearer token auth cannot be injected into browser navigation. The blob-based `DownloadHandler` (fetch via `apiClient.getBlob()` → `<a download>`) remains the correct approach for authenticated downloads.

---

### UI Layer

#### `DocumentViewerPanel`

| Field | Detail |
|-------|--------|
| Intent | Layout host for the document viewer — manages fetch lifecycle, dispatches to format-specific renderers, adapts between desktop panel and mobile dialog |
| Requirements | 1.1–1.7, 2.1–2.4, 4.1–4.5, 6.4, 10.1–10.5 |

**Responsibilities & Constraints**
- Subscribes to `useDocumentViewerStore` for `activeDocId`, `activeFilename`, `isOpen`, `isExpanded`
- Triggers `documentViewerAPI.getContent()` via `useEffect` on `activeDocId` change; cancels in-flight request on change or unmount
- Manages local state: `status: 'idle' | 'loading' | 'ready' | 'error'`, `content: DocumentContent | null`, `error: string | null`
- On desktop (≥ md): renders as `<aside>` driven by `isOpen`/`isExpanded` CSS transitions
- On mobile (< md): renders as Radix `<Dialog>` driven by `isOpen`

**Dependencies**
- Inbound: `useDocumentViewerStore` — open/active doc state (P0)
- Outbound: `documentViewerAPI.getContent` — fetch document (P0)
- Outbound: Radix `Dialog` — mobile overlay (P1)
- Outbound: `useIsMobile` — breakpoint detection (P1)
- Outbound: Renderer sub-components — content display (P1)

**Contracts**: State [x], Service [x]

##### Service Interface

```typescript
// DocumentViewerPanel has no props — reads entirely from useDocumentViewerStore
export function DocumentViewerPanel(): React.ReactElement

// Internal local state shape
type PanelStatus = 'idle' | 'loading' | 'ready' | 'error'
```

**Implementation Notes**
- Integration: Rendered by `ChatPage` alongside `ChatPanel`; no props needed
- AbortController lifecycle: `useEffect(() => { const ctrl = new AbortController(); fetchContent(ctrl.signal); return () => ctrl.abort() }, [activeDocId])`
- Validation: `activeDocId === null` renders nothing (idle state)
- Blob URL lifecycle: **`PdfRenderer` is the sole owner** — it creates the object URL and revokes it in its own effect cleanup. `DocumentViewerPanel` does not create or hold object URLs and has no revocation responsibility.

---

#### `ChatPage` (modified)

| Field | Detail |
|-------|--------|
| Intent | Layout host: renders `ChatPanel` and `DocumentViewerPanel` in a responsive flex row |
| Requirements | 1.1–1.3, 1.5–1.6 |

**Contracts**: State [x]

##### State Management

```typescript
// ChatPage reads from useDocumentViewerStore:
// isOpen  → controls whether DocumentViewerPanel is rendered
// isExpanded → controls whether ChatPanel is hidden

// Tailwind class logic:
// ChatPanel:   flex-1 when !isExpanded, hidden when isExpanded
// DVPanel:     flex-1 when isOpen, hidden when !isOpen
```

**Implementation Notes**
- `ChatPage` changes from `return <ChatPanel />` to a flex-row wrapper: `<div className="flex flex-1 overflow-hidden"> <ChatPanel /> <DocumentViewerPanel /> </div>`
- CSS: `ChatPanel` wrapper: `className={cn('flex-1 overflow-hidden', isExpanded && 'hidden md:hidden')}`
- CSS: `DocumentViewerPanel` wrapper: `className={cn('hidden', isOpen && 'md:flex flex-1 overflow-hidden')}` — note the `md:` prefix; the side-panel slot is **never visible on mobile** (below `md` breakpoint). The Radix Dialog rendered by `DocumentViewerPanel` on mobile is portal-rendered outside this wrapper and is unaffected by it.
- On mobile, `DocumentViewerPanel` detects `useIsMobile()` and renders a Radix Dialog regardless; the `ChatPage` wrapper remains `hidden` on mobile at all times

---

#### `SourceCitations` (modified)

| Field | Detail |
|-------|--------|
| Intent | Extend existing source citation list to make filenames clickable; highlight the active source |
| Requirements | 3.1–3.6, 10.5 |

**Contracts**: State [x]

##### State Management

`SourceCitations` calls `useDocumentViewerStore` directly:

```typescript
// Reads: activeDocId (for active highlight)
// Calls: openDocument(src.doc_id, src.filename)

// Updated SourceCitationsProps — no new props required (store is accessed internally)
interface SourceCitationsProps {
  grounded: boolean
  sources: SourceRef[]
  // No changes to existing prop signature
}
```

**Implementation Notes**
- Filename `<span>` becomes a `<button>` with `cursor-pointer hover:underline` styling
- Active state: `src.doc_id === activeDocId` → apply `text-primary font-medium` classes
- `stopPropagation` on click to prevent message selection mode from triggering (`MessageBubble` wraps in a click handler for selection)

---

### UI Renderers (Presentational)

All renderers are summary-only components. No new boundaries introduced — they render content passed as props.

Download responsibility: the **panel header** owns the single download button for all document types (Req 10.4). Individual renderers do not include their own download controls — this avoids duplicate buttons and keeps renderers purely presentational. `DocumentViewerPanel` passes a single `onDownload` callback to the header, which is wired once content is ready (Task 7.3).

| Component | Props | Req | Notes |
|-----------|-------|-----|-------|
| `PdfRenderer` | `blob: Blob` | 6 | Creates `objectUrl = URL.createObjectURL(blob)` in its own `useEffect`; renders `<iframe src={objectUrl}>`; **revokes object URL in effect cleanup** (sole owner of URL lifecycle); triggers `DownloadPrompt` fallback via `onError` |
| `MarkdownRenderer` | `text: string` | 5 | `<ReactMarkdown rehypePlugins={[rehypeHighlight]}>` inside ScrollArea; identical config to `MessageBubble` |
| `HtmlRenderer` | `html: string` | 7 | `<iframe srcdoc={html} sandbox="allow-same-origin" />` fills panel height |
| `PlainTextRenderer` | `text: string` | 8 | `<pre className="whitespace-pre-wrap wrap-break-word">` inside ScrollArea |
| `DownloadPrompt` | `filename: string; mimeType: string; size: number; onDownload: () => void` | 9 | Centered card with file icon, name, extension, size, and prominent download button; also used as `PdfRenderer` fallback |

**Shared download helper** (used by `DocumentViewerPanel` header and `DownloadPrompt`):
```typescript
type DownloadHandler = (filename: string, content: Blob | string, mimeType: string) => void
```
Triggers a temporary `<a href=... download=filename>` click to initiate a browser file download.

---

#### `useIsMobile`

| Field | Detail |
|-------|--------|
| Intent | Reactive hook returning `true` when viewport is below the `md` breakpoint (< 768 px) |
| Requirements | 2.1 |

```typescript
// src/hooks/useIsMobile.ts
export function useIsMobile(): boolean
// Returns: true when window.innerWidth < 768; updates on resize via matchMedia listener
```

---

## Data Models

### Domain Model

The feature introduces a single new value type `DocumentContent` — a discriminated union that carries the fetched content in format-appropriate shape. No new entities are persisted; documents are owned by the RAG server.

### Logical Data Model

```typescript
// New types added to src/types/index.ts

export type InlineDocumentFormat = 'pdf' | 'md' | 'html' | 'txt'
export type DocumentFormat = InlineDocumentFormat | 'unsupported'

interface DocumentContentBase {
  docId: string
  filename: string
  size: number             // bytes
}

export type DocumentContent =
  | (DocumentContentBase & { format: 'pdf';                blob: Blob    })
  | (DocumentContentBase & { format: 'md' | 'html' | 'txt'; text: string })
  | (DocumentContentBase & { format: 'unsupported';         mimeType: string })
```

**Consistency**: `DocumentContent` is ephemeral — computed on demand, never stored in Zustand or localStorage. `Blob` objects for PDF must be cleaned up via `URL.revokeObjectURL`.

### Data Contracts & Integration

**API Data Transfer** — `GET /documents/{docId}/content`

| Header | Direction | Value |
|--------|-----------|-------|
| `Authorization` | Request | `Bearer {token}` |
| `Content-Type` | Response | MIME type of file (informational only; client detects format from `filename` extension) |
| `Content-Disposition` | Response | `inline` for PDF/MD/HTML/TXT; `attachment` for all other formats |
| `Content-Length` | Response | File size in bytes (present; fallback to `blob.size` if absent) |
| `ETag` | Response | `"<sha256-hex>"` — browser caching handled automatically |
| `Cache-Control` | Response | `private, max-age=3600` |
| `Accept-Ranges` | Response | `bytes` — range requests supported |

Format is derived from `filename` extension (available on `SourceRef`), not `Content-Type`, because `SourceRef` does not carry the server's MIME type and to guard against misconfigured server MIME types (see `research.md` §Binary Content API Extension). The server's `DocumentRecord.format` field is a MIME type string (e.g., `"application/pdf"`), not an extension — it is not accessible at citation-click time.

---

## Error Handling

### Error Strategy

Validate at the fetch boundary; surface errors inline within the panel without affecting the chat interface.

### Error Categories and Responses

**4xx — Document Not Found (404)**:
- `DocumentViewerPanel` displays: "Document not found. It may have been removed."
- Retry button hidden (retrying a 404 will not change the result)

**4xx — Unauthorized (401)**:
- Handled by `apiClient.handle401()` globally (redirects to login); no additional panel handling

**4xx — Other (e.g., 403, 422)**:
- Display generic error with `error.detail` from `ApiError` and a Retry button

**5xx / Network errors**:
- Display: "Failed to load document. Check your connection and try again."
- Retry button triggers a new `openDocument()` call with the same `doc_id`/`filename`

**Aborted requests (AbortError)**:
- Silently ignored — caused by user navigating to a different document; no error displayed

**PDF iframe load failure** (Req 6.4):
- Detected via `<iframe onError>` — display `DownloadPrompt` as fallback
- **Known limitation — iOS Safari**: `<iframe>` PDF rendering is unreliable on iOS Safari (tends to trigger download or render blank). This means Req 6.1 (inline PDF) cannot be satisfied on iOS; the `onError` fallback to `DownloadPrompt` will activate in all iOS Safari cases. This is acceptable — Req 6.4 explicitly covers this scenario.

### Monitoring

Errors are logged to console with `doc_id`, `filename`, and HTTP status. Production error tracking (if any) follows existing conventions.

---

## Testing Strategy

### Unit Tests

- `useDocumentViewerStore`: `openDocument` sets state correctly; `closeDocument` resets all fields; `toggleExpanded` flips flag
- `documentViewerAPI.getContent`: format detection from filename extension (all six extensions + unsupported); text extraction from blob for MD/HTML/TXT; unsupported returns `mimeType`
- `useIsMobile`: returns `true` below 768 px, `false` above

### Integration Tests

- `SourceCitations` → `useDocumentViewerStore`: clicking a filename calls `openDocument` with correct `doc_id` and `filename`; active source is visually highlighted when `activeDocId` matches
- `DocumentViewerPanel` fetch lifecycle: fetch triggered on `activeDocId` change; previous request aborted on second click; error state displayed on 404
- `ChatPage` layout: panel hidden when `isOpen=false`; split layout when `isOpen=true`; `ChatPanel` hidden when `isExpanded=true`

### E2E / UI Tests

- Click source label → document panel opens and renders content (MD)
- Click expand button → message list hidden, panel fills width
- Click close → panel dismissed, message list restored
- Mobile (< 768 px): click source → Dialog opens with document
- Unsupported format: download prompt displayed with correct filename and extension

### Security Tests

- `HtmlRenderer`: verify `sandbox="allow-same-origin"` prevents `<script>` execution in iframe
- `MarkdownRenderer`: verify XSS payload in MD content is not executed (react-markdown + rehype sanitize)

---

## Security Considerations

- **HTML sandboxing**: `<iframe srcdoc sandbox="allow-same-origin">` prevents script execution, form submission, and top-level navigation. `allow-same-origin` is required for CSS/font loading within the iframe document; it does not re-enable scripts.
- **Markdown sanitisation**: `react-markdown` does not execute JavaScript in Markdown by default. Raw HTML in MD (if present) is stripped unless `rehype-raw` is added — it must not be added.
- **Blob URL scope**: Object URLs (`blob:`) are bound to the document origin and cannot be accessed cross-origin.
- **Auth**: All document fetches use the existing Bearer token mechanism. No document content is cached in localStorage or sessionStorage.
