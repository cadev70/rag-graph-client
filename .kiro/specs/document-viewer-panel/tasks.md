# Implementation Plan

- [x] 1. Foundation — content types, document viewer store, and mobile breakpoint hook
- [x] 1.1 Define new document content data types
  - Add `InlineDocumentFormat`, `DocumentFormat`, and the `DocumentContent` discriminated union to the shared types module
  - `DocumentContent` has three variants: PDF (carries a `Blob`), text formats MD/HTML/TXT (carry a `string`), and unsupported (carries MIME type string)
  - Include `docId`, `filename`, and `size` on the shared base fields
  - _Requirements: 4.1, 5.1, 6.1, 7.1, 8.1, 9.1_

- [x] 1.2 Implement the document viewer Zustand store
  - Create a new Zustand store (`useDocumentViewerStore`) following the same pattern as `sessionStore` and `historyStore`
  - State fields: `isOpen` (boolean), `isExpanded` (boolean), `activeDocId` (string or null), `activeFilename` (string or null), `scrollResetKey` (number, starts at 0)
  - Actions: `openDocument(docId, filename)` sets open state and active doc identity, and always increments `scrollResetKey` — even when called with an unchanged `doc_id`; `closeDocument()` resets everything including `isExpanded` and `scrollResetKey`; `toggleExpanded()` flips the expanded flag without clearing the active document
  - `openDocument` must NOT reset `isExpanded` so users can switch documents while staying in expanded mode
  - _Requirements: 1.2, 1.4, 1.5, 1.6, 1.7, 3.1, 3.2, 3.3_

- [x] 1.3 Implement the `useIsMobile` hook
  - Create a reactive hook that returns `true` when the viewport is below the `md` breakpoint (768 px)
  - Use `window.matchMedia('(max-width: 767px)')` and listen for viewport changes so the value updates on resize
  - _Requirements: 2.1_

- [x] 2. API layer — extend the HTTP client and implement document content retrieval
- [x] 2.1 Extend `apiClient` with binary and text response support
  - Add a `getBlob(path, signal?)` method to the existing `apiClient` that fetches a path and returns `{ blob, contentType, size }` instead of parsed JSON
  - Reuse the existing auth header injection, `parseError`, and `handle401` logic so behaviour is consistent with existing methods
  - The `signal` parameter wires directly to the `fetch` call to support `AbortController` cancellation
  - `size` should be taken from the `Content-Length` response header when present, falling back to `blob.size`
  - _Requirements: 4.1, 4.2, 4.5_

- [x] 2.2 Implement the document viewer API module
  - Create a `documentViewerAPI` module with a `getContent(docId, filename, signal?)` function
  - Detect the document format from the `filename` extension: `.pdf` → `'pdf'`; `.md`/`.markdown` → `'md'`; `.html`/`.htm` → `'html'`; `.txt` → `'txt'`; anything else → `'unsupported'`
  - For PDF: return the raw `Blob` as-is in the `DocumentContent` union
  - For text formats (MD/HTML/TXT): call `blob.text()` to extract the string before returning
  - For unsupported: still fetch to retrieve the `contentType`/MIME for display, but do not include the blob in the returned value
  - Call `GET /documents/{docId}/content` on the RAG server via `apiClient.getBlob()`
  - Propagate `ApiError` on non-OK responses so callers can handle 404, 401, 5xx uniformly
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 9.1, 9.4_

- [x] 3. (P) Make source citations clickable with active-state highlighting
  - Update `SourceCitations` so each filename renders as a clickable button rather than a static label
  - On click, always call `useDocumentViewerStore.openDocument(src.doc_id, src.filename)` — including re-clicks on the active document (the store handles scroll-reset via `scrollResetKey`)
  - Stop propagation on the filename button click to prevent activating message-selection mode in `MessageBubble`
  - Read `activeDocId` from `useDocumentViewerStore` and apply a highlighted style (primary text colour + medium weight) to the filename whose `doc_id` matches
  - Add a pointer cursor and hover underline to filenames as a visual affordance
  - Requires task 1.2 to be complete (store must exist before `SourceCitations` can import it)
  - _Requirements: 3.1, 3.2, 3.3, 3.6, 10.5_

- [x] 4. (P) Modify ChatPage to host the responsive split-column layout
  - Replace the current single `<ChatPanel>` render in `ChatPage` with a flex-row wrapper containing both `ChatPanel` and `DocumentViewerPanel`
  - When the panel is closed (`isOpen` is false): `ChatPanel` occupies full width; `DocumentViewerPanel` is hidden
  - When the panel is open and not expanded: both areas share equal width (`flex-1` each)
  - When the panel is expanded (`isExpanded` is true): `ChatPanel` is hidden; `DocumentViewerPanel` occupies full width
  - Read `isOpen` and `isExpanded` from `useDocumentViewerStore`; no props needed
  - Requires task 1.2 to be complete
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_

- [x] 5. (P) Inline document renderers
- [x] 5.1 (P) Build the Markdown renderer
  - Create a presentational `MarkdownRenderer` component that accepts a `text` string and an `onDownload` callback
  - Render using `react-markdown` with `rehype-highlight` plugin inside a `ScrollArea`, matching the typography and code styling already used in `MessageBubble`
  - XSS is prevented by `react-markdown`'s default behaviour — do not add `rehype-raw` which would re-enable raw HTML execution
  - Include a download button that calls `onDownload`
  - _Requirements: 5.1, 5.2, 5.3_

- [x] 5.2 (P) Build the HTML renderer
  - Create a `HtmlRenderer` component accepting `html` string and `onDownload` callback
  - Render using `<iframe srcdoc={html} sandbox="allow-same-origin" />` to prevent script execution and block external network requests from the rendered content
  - Size the iframe to fill the available panel height
  - Include a download button that calls `onDownload`
  - _Requirements: 7.1, 7.2, 7.3_

- [x] 5.3 (P) Build the plain text renderer
  - Create a `PlainTextRenderer` component accepting `text` string and `onDownload` callback
  - Display content in a `<pre>` element with `whitespace-pre-wrap` and `break-words` so long lines wrap within the panel without horizontal scrolling
  - Wrap in a `ScrollArea` for vertical overflow
  - Include a download button that calls `onDownload`
  - _Requirements: 8.1, 8.2, 8.3_

- [x] 5.4 (P) Build the PDF renderer
  - Create a `PdfRenderer` component accepting `blob: Blob`, `filename` string, and `onDownload` callback
  - Create an object URL from the blob via `URL.createObjectURL(blob)` and set it as the `src` of an `<iframe>`; revoke the URL in the effect cleanup to prevent memory leaks
  - Handle the iframe `onError` event — if the browser cannot render the PDF inline, display the `DownloadPrompt` as a fallback (Req 6.4)
  - Include a download button that calls `onDownload`
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [x] 5.5 (P) Build the download prompt for unsupported formats
  - Create a `DownloadPrompt` component accepting `filename`, `mimeType`, `size`, and `onDownload` callback
  - Display a centred card with a file icon, the document filename, its extension, and the file size (formatted in KB/MB)
  - Include a prominent primary-style download button
  - Include a clear message indicating inline preview is not available for this file type
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

- [x] 6. Document viewer panel shell — header, layout variants, and mobile dialog
- [x] 6.1 Build the panel header with controls
  - Create a header bar that displays the active document filename
  - Include a close button that calls `closeDocument()` from the store
  - Include an expand/collapse toggle button (visible on desktop only) that calls `toggleExpanded()`; use different icons for the two states (e.g., Maximize2 / Minimize2 from lucide-react)
  - Include a download button placeholder that will be wired in task 7 once content is available
  - _Requirements: 10.1, 10.2, 10.3, 10.4_

- [x] 6.2 Build the desktop panel layout and open/collapse behaviour
  - Compose the panel as a flex column `<aside>` containing the header (task 6.1) and a `ScrollArea` content area
  - The panel is only rendered when `isOpen` is true (read from store)
  - Wire the close button to `closeDocument()` and the expand button to `toggleExpanded()`
  - Confirm the panel stays mounted with its content while the user scrolls the message list (no unmount on scroll)
  - Requires tasks 1.2, 1.3, and 6.1
  - _Requirements: 1.2, 1.4, 1.5, 1.6, 1.7_

- [x] 6.3 Build the mobile dialog variant
  - Use `useIsMobile()` to detect mobile viewport; when true, wrap the panel content (header + content area) inside a Radix `<Dialog>` instead of the `<aside>`
  - The Dialog's `open` state is driven by `isOpen` from the store; closing the Dialog calls `closeDocument()`
  - Display the document filename as the Dialog title in the header
  - While the Dialog is open, the chat interface behind it must not be interactive (Radix Dialog handles focus trap and scroll lock by default)
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [x] 7. Document fetch lifecycle and format dispatch inside the panel
- [x] 7.1 Implement the document fetch lifecycle with cancellation
  - Inside `DocumentViewerPanel`, use a `useEffect` that triggers whenever `activeDocId` changes
  - Create a new `AbortController` on each trigger; pass its signal to `documentViewerAPI.getContent()`
  - Return the abort function as the effect cleanup so the in-flight request is cancelled when the user opens a different document or closes the panel before the fetch completes
  - Track local state: `status` (`'idle' | 'loading' | 'ready' | 'error'`), `content` (`DocumentContent | null`), and `error` message string
  - While loading, display a loading indicator in the content area
  - Ignore `AbortError` rejections silently (they are expected when the user navigates away)
  - Requires tasks 2.2 and 6.2
  - _Requirements: 3.4, 4.5_

- [x] 7.2 Add error states and retry behaviour
  - When the fetch results in a 404 `ApiError`, show "Document not found" without a retry button
  - For other errors (5xx, network failures), show the error `detail` message and a Retry button that re-opens the same document by calling `openDocument(activeDocId, activeFilename)` again
  - _Requirements: 3.5, 4.3, 4.4_

- [x] 7.3 Dispatch fetched content to the correct renderer and wire the header download button
  - Based on the `format` field of the resolved `DocumentContent`, render the appropriate sub-component inside the panel's content area: `MarkdownRenderer`, `HtmlRenderer`, `PlainTextRenderer`, `PdfRenderer`, or `DownloadPrompt`
  - For PDF: pass the `Blob` from `DocumentContent` directly to `PdfRenderer`; `PdfRenderer` owns its own object URL lifecycle (creation and revocation in its effect) — `DocumentViewerPanel` does not touch the URL
  - The download button lives exclusively in the panel header (not in individual renderers); wire it to a `DownloadHandler` that constructs a temporary `<a download>` element, triggers a click, and removes it — available for all formats including inline renderers
  - The download callback receives the content (`Blob` for PDF, `string` for text formats) and `filename` from the resolved `DocumentContent`
  - Requires tasks 5.1–5.5 and 7.1
  - _Requirements: 5.1, 6.1, 7.1, 8.1, 9.1, 9.3, 10.4_

- [x] 8. Integration — wire scroll-to-top, active citation, and download behaviour
- [x] 8.1 Handle same-document re-click (scroll to top without re-fetching)
  - `SourceCitations` always calls `openDocument(doc_id, filename)` on any source click, including a re-click on the currently active document
  - `openDocument` in the store always increments `scrollResetKey` regardless of whether `doc_id` changed — this is the signal that causes `DocumentViewerPanel` to reset scroll without re-fetching (a new `activeDocId` triggers a fetch; an unchanged `activeDocId` with a new `scrollResetKey` only resets scroll position)
  - `DocumentViewerPanel` watches `scrollResetKey` (separate from `activeDocId`) via a `useEffect` to programmatically scroll the content `ScrollArea` back to the top
  - _Requirements: 3.2_

- [x] 8.2 Verify full-width expand and message-list hide end-to-end
  - Confirm that clicking expand in the panel header hides `ChatPanel` and gives `DocumentViewerPanel` the full available width
  - Confirm that clicking collapse or close restores the split layout (or hides the panel)
  - Confirm that `isExpanded` resets to `false` when `closeDocument` is called
  - _Requirements: 1.5, 1.6_

- [x] 9. Tests
- [x] 9.1 (P) Unit tests for the store and API modules
  - `useDocumentViewerStore`: `openDocument` sets all fields; `closeDocument` resets all fields; `toggleExpanded` flips flag; `isExpanded` is preserved across `openDocument` calls
  - `documentViewerAPI`: format detection for all six supported extensions and an unsupported extension; 404 surfaces as `ApiError`; abort signal cancels the request
  - `useIsMobile`: returns `true` below 768 px and `false` above; updates reactively on simulated resize
  - _Requirements: 1.2, 4.1, 4.2, 4.3, 4.5_

- [x] 9.2 (P) Integration tests for the citation-click-to-panel flow
  - Clicking a filename in `SourceCitations` opens the panel (`isOpen` becomes true) with the correct `activeDocId` and `activeFilename`
  - The clicked filename receives the active highlight style; other filenames do not
  - Closing the panel from the header button resets all store state
  - `DocumentViewerPanel` displays a loading indicator while fetching and the correct renderer once content resolves
  - A 404 response displays the "Document not found" message without a retry button; a 500 response displays an error with a retry button
  - _Requirements: 3.1, 3.3, 3.4, 3.5, 3.6, 4.3, 4.4, 10.1, 10.2, 10.5_

- [ ]* 9.3 E2E tests for critical user paths
  - Click a source label → panel opens and renders a markdown document inline
  - Click expand → message list hides, panel fills viewport width
  - Click close → panel dismisses, message list restores
  - On a mobile viewport: click source → dialog opens; close → dialog dismisses; chat is not interactive while dialog is open
  - Unsupported format source click → download prompt displayed with filename, extension, and size
  - _Requirements: 1.1, 1.3, 1.5, 1.6, 2.1, 2.2, 2.4, 9.1, 9.2_
