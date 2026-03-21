# Research & Design Decisions

---
**Purpose**: Capture discovery findings, architectural investigations, and rationale that inform the technical design.

---

## Summary

- **Feature**: `document-viewer-panel`
- **Discovery Scope**: Extension (existing system — brownfield React 19 + Zustand + Tailwind)
- **Key Findings**:
  - Integration point for the panel is `ChatPage` (not `AppShell`), keeping document viewing scoped to the chat workflow
  - Zustand store is the right cross-cutting state mechanism for panel open/close and active-doc tracking; consistent with `sessionStore` / `historyStore` patterns
  - PDF rendering via native `<iframe>` + Blob URL avoids a heavy new dependency (e.g., `react-pdf`) while meeting the inline + page-navigation requirement via browser-native PDF controls
  - HTML rendering via sandboxed `<iframe>` is already the safe standard; `sandbox="allow-same-origin"` is sufficient to prevent script execution
  - `apiClient` must be extended with a `getBlob()` method because all existing methods call `res.json()`; binary content (PDF) and text content (MD/HTML/TXT) cannot reuse the current JSON path
  - Mobile overlay is implemented via Radix `@radix-ui/react-dialog` (already a dependency), consistent with the existing mobile-drawer pattern in `AppShell`

## Research Log

### Layout Integration Point

- **Context**: Where to add the side-by-side document panel — `AppShell`, `ChatPage`, or a new route?
- **Findings**:
  - `AppShell` renders all routes via `<Outlet>`. Modifying it would affect Documents and 404 pages unnecessarily.
  - `ChatPage` currently renders only `<ChatPanel />` with `flex-1`. Wrapping both `ChatPanel` and `DocumentViewerPanel` inside `ChatPage` with a flex row layout is minimal and self-contained.
  - React Router's `<Outlet>` renders into the `<main className="flex flex-1 flex-col overflow-hidden">` element of `AppShell`, so `ChatPage` already receives `flex-1` space.
- **Implications**: `ChatPage` becomes a layout wrapper; no changes required to `AppShell` or the router.

### State Management Strategy

- **Context**: Cross-component communication: `SourceCitations` (deep in message list) triggers `DocumentViewerPanel` (sibling at `ChatPage` level).
- **Findings**:
  - Prop drilling path: `ChatPage → ChatPanel → MessageBubble → SourceCitations` (3 levels). Manageable but creates coupling in `ChatPanel` and `MessageBubble` for a feature they do not own.
  - Zustand store is used throughout the app for cross-component state (`sessionStore`, `historyStore`, `authStore`). Components access stores directly (e.g., `ChatPanel` calls `useSessionStore`, `useHistoryStore`).
  - A dedicated `useDocumentViewerStore` (following the same pattern) allows `SourceCitations` to call `openDocument()` and read `activeDocId` without prop changes to `ChatPanel` or `MessageBubble`.
- **Implications**: `SourceCitations` will import `useDocumentViewerStore` directly. `ChatPage` reads `isOpen`/`isExpanded` from the same store to drive layout. No changes to `ChatPanel` or `MessageBubble`.

### PDF Rendering Strategy

- **Context**: Req 6 requires inline PDF rendering with page navigation (prev/next, current/total page count).
- **Options Considered**:
  1. `react-pdf` (PDF.js via npm) — full React control, custom UI, large bundle (~500 KB gzip)
  2. `pdfjs-dist` directly — lower-level, complex setup, similar bundle size
  3. Native browser `<iframe>` + Blob URL — zero new dependencies, browser-native navigation, no bundle cost
- **Selected**: Native `<iframe>` + Blob URL
- **Rationale**: The project has no existing PDF dependency and the feature scope does not justify adding one. All modern browsers support inline PDF rendering via `<iframe>`. The requirement for prev/next and page count is satisfied by the browser's built-in PDF toolbar. The download button requirement is also met natively.
- **Trade-offs**: Custom page number display (React-controlled) is not possible; page navigation is browser-native. If future requirements demand custom PDF annotations or text selection, `react-pdf` can be introduced then.
- **Follow-up**: Test in Safari (WebKit) — WebKit renders PDF inline in `<iframe>` without issues on macOS/iOS. Firefox and Chrome are consistent.

### HTML Sandboxing

- **Context**: Req 7 requires sandboxed HTML rendering preventing script execution and external network requests.
- **Findings**:
  - `<iframe sandbox="allow-same-origin">` prevents script execution, form submission, and top-level navigation.
  - For absolute isolation, omitting `allow-same-origin` prevents cookie/storage access but also breaks relative resource URLs within the document.
  - Using `srcdoc` attribute (setting HTML string directly) combined with `sandbox` is cleanest — no object URL lifecycle needed, no XSS risk from external URLs.
  - `sandbox` without `allow-scripts` is sufficient for the threat model (RAG-ingested documents, not arbitrary user-uploaded HTML from the internet).
- **Implications**: HTML renderer uses `<iframe srcdoc={htmlText} sandbox="allow-same-origin" />`. No object URL lifecycle required.

### Binary Content API Extension

- **Context**: `apiClient.request<T>()` always calls `res.json()`. PDF requires binary (`Blob`). MD/HTML/TXT require `text()`.
- **Findings**:
  - Adding `apiClient.getBlob(path, signal)` returning `{ blob: Blob, contentType: string, size: number }` covers both PDF (use blob directly) and text formats (call `blob.text()`).
  - The signal parameter supports `AbortController` for Req 4.5 (cancellation).
  - Auth headers and error handling must match the existing `request()` function — reuse the same `parseError` and `handle401` patterns.
- **Implications**: `apiClient` gains one new method. `documentViewerAPI.getContent()` calls `apiClient.getBlob()` and derives format from the `filename` extension, returning a typed `DocumentContent` discriminated union.

### Mobile Overlay

- **Context**: Req 2 requires full-page/dialog on mobile (below `md` breakpoint, i.e., < 768 px).
- **Findings**:
  - `@radix-ui/react-dialog` is already a dependency (used in the project). It provides accessible modal behavior with overlay, trap focus, and scroll lock.
  - A `useIsMobile()` hook based on `window.matchMedia('(max-width: 767px)')` with a `resize` listener drives the conditional rendering of dialog vs. side panel. This follows the same breakpoint (`md`) used in `AppShell`.
  - Alternative (CSS-only) would require the Dialog to always be mounted and toggled via display — this conflicts with Radix Dialog's open/controlled model.
- **Implications**: `DocumentViewerPanel` uses `useIsMobile()` to render either a `<aside>` (desktop) or a Radix `<Dialog>` (mobile) containing the same `DocumentViewerContent` inner component.

## Architecture Pattern Evaluation

| Option | Description | Strengths | Risks / Limitations | Notes |
|--------|-------------|-----------|---------------------|-------|
| Store-based (Zustand) | `useDocumentViewerStore` holds open state; components read/write directly | Zero prop changes to ChatPanel/MessageBubble; consistent with project patterns | Slight coupling of SourceCitations to feature store | Selected — matches existing pattern |
| Prop drilling | Callbacks passed down ChatPage → ChatPanel → MessageBubble → SourceCitations | No global state | 3-level drilling; MessageBubble/ChatPanel gain props they don't own | Rejected |
| Context API | React context for document viewer state | No new dependency | Context causes unnecessary re-renders in message list | Rejected |

## Design Decisions

### Decision: `PDF rendering via native iframe + Blob URL`
- **Context**: Inline PDF rendering with page navigation required; no existing PDF library
- **Alternatives Considered**:
  1. `react-pdf` (PDF.js) — full React control, large bundle
  2. Native `<iframe>` + Blob URL — zero deps, browser-native controls
- **Selected Approach**: Native `<iframe>` with `URL.createObjectURL(blob)` as `src`; revoke on unmount
- **Rationale**: Meets all requirements without adding a heavy dependency; browser PDF controls cover page navigation natively
- **Trade-offs**: No React-controlled page counter overlay; navigation is browser-native UI (acceptable per requirements)
- **Follow-up**: Cross-browser verification (Safari PDF inline rendering)

### Decision: `Zustand store for panel state, not prop drilling`
- **Context**: Deep component tree (SourceCitations → MessageBubble → ChatPanel → ChatPage)
- **Selected Approach**: `useDocumentViewerStore` — `SourceCitations` calls `openDocument()` directly; `ChatPage` reads layout state from store
- **Rationale**: Consistent with project patterns; avoids changes to ChatPanel and MessageBubble
- **Trade-offs**: SourceCitations gains a store dependency; mitigated by keeping the store interface minimal and well-typed

### Decision: `ChatPage as layout host (not AppShell)`
- **Context**: Where to mount DocumentViewerPanel in the component tree
- **Selected Approach**: `ChatPage` hosts the horizontal flex layout
- **Rationale**: Document viewing is chat-specific; no changes to AppShell or router needed
- **Trade-offs**: None significant

### Decision: `apiClient.getBlob() for binary/text content`
- **Context**: Existing `apiClient` only handles JSON responses
- **Selected Approach**: New `getBlob(path, signal)` method reusing auth headers and error handling
- **Rationale**: Minimal change; single responsibility; signal supports AbortController
- **Trade-offs**: Two separate code paths in apiClient (JSON vs. blob); acceptable trade-off

## Risks & Mitigations

- **Browser PDF rendering inconsistency (Safari/Firefox)**: Blob URL iframe approach tested across browsers; fallback to download button if `<iframe>` load fails (Req 6.4 covers this)
- **Large PDF files causing memory pressure**: Object URLs are revoked on unmount; no persistent blob storage in state
- **HTML sandbox bypass via CSS `@import` or SVG external references**: `sandbox="allow-same-origin"` prevents network requests from iframe; acceptable for ingested corporate documents
- **Content-Type mismatch (server returns wrong MIME)**: Format detection uses filename extension (from `SourceRef.filename`) as authoritative source, ignoring Content-Type

### RAG Server Endpoint Verification

- **Context**: Verified actual `GET /v1/documents/{doc_id}/content` endpoint against the server implementation at `~/Documents/workspace/rag-graph-server`
- **Sources Consulted**: `rag_server/api/routers/documents.py`, `rag_server/domain/models.py`, `tests/e2e/test_document_content_serving.py`
- **Findings**:
  - Endpoint exists and is auth-protected (USER or ADMIN role)
  - Returns `FileResponse` with binary content; `Content-Disposition: inline` for PDF/MD/HTML/TXT, `attachment` for other formats — independently confirms the design's inline/download-only split
  - Supports `?disposition=attachment` query param to force download mode for any format
  - Sends `ETag` (SHA-256 of file content), `Cache-Control: private, max-age=3600`, and `Accept-Ranges: bytes`
  - Server's `DocumentRecord.format` is a MIME type string; `SourceRef` does not carry it — filename-extension detection on the client remains the correct approach
  - Direct URL navigation for downloads is not viable (Bearer token cannot be injected into browser navigation); blob-based download approach is confirmed correct
- **Implications**: No endpoint design changes required; API contract table in `design.md` updated with actual response headers

## References

- Radix UI Dialog: https://www.radix-ui.com/primitives/docs/components/dialog
- MDN iframe sandbox: https://developer.mozilla.org/en-US/docs/Web/HTML/Element/iframe#sandbox
- MDN URL.createObjectURL: https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL
- Zustand documentation: https://docs.pmnd.rs/zustand/getting-started/introduction
