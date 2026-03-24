# Implementation Plan

- [x] 1. Foundation — shared types and API layer
- [x] 1.1 Add the missing `total` field to the document list response type and define new types for filter parameters and filter state
  - Add `total: number` to `DocumentListResponse` in `src/types/index.ts`
  - Define `DocumentListParams` interface (page, pageSize, tags, tagMode, filename, format, ingestedAfter, ingestedBefore — all optional)
  - Define `DocumentFilter` interface and `DEFAULT_FILTER` constant for use by the hook
  - Export new types from the barrel so all consumers can import from `@/types`
  - _Requirements: 1.2, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1_

- [x] 1.2 Extend the documents API list method to accept the full filter parameter set
  - Replace the current two-argument signature with a single `DocumentListParams` object
  - Build a `URLSearchParams` instance, appending each non-empty field; append `tags` as multiple entries (one per tag) matching the existing `updateTags` pattern
  - Send `tag_mode` only when at least one tag is present
  - Keep the default of `page=1`, `page_size=50` when params are omitted
  - _Requirements: 1.2, 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 2. Data and state layer — document list hook
- [x] 2.1 (P) Implement the `useDocumentList` hook that owns all fetch, filter, and pagination state for the page
  - Hold `filter` (type `DocumentFilter`), `page` (1-indexed), `docs`, `total`, `loading`, and `error` in local state
  - Expose `setFilter(patch)` that merges the patch and resets page to 1; expose `clearFilters()` that restores `DEFAULT_FILTER` and page to 1; expose `goToPage(n)` and `refresh()`
  - Trigger a new fetch whenever `filter` or `page` changes; create a new `AbortController` per fetch and cancel the previous one on cleanup
  - Apply 300 ms debounce to `filter.filename` changes before firing the fetch; all other filter fields fetch immediately on change
  - On a 401 response call the `handle401()` from `apiClient`; on other errors set `error` to the `err.detail` string via `isApiError`
  - _Requirements: 1.2, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 6.3_

- [x] 2.2 (P)* Unit tests for the `useDocumentList` hook
  - Verify that calling `setFilter` resets page to 1 and triggers a new fetch with the merged params
  - Verify that `clearFilters` restores every field to the default and page to 1
  - Verify that the fetch is aborted on unmount and that a new abort controller is created on each filter/page change
  - Verify query string construction for multi-tag, empty-tags, and date-range combinations
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

- [x] 3. Filter bar component
- [x] 3.1 (P) Build `DocumentFilterBar` — a presentational component that renders all filter controls and delegates changes to the parent
  - Render a debounced text input for filename search (calls `onChange` immediately; debounce lives in the hook, not this component)
  - Render a format dropdown with static options `['pdf', 'md', 'html', 'txt', 'docx']` plus an empty "All formats" default
  - Render the tag multi-select by wiring `TagsCombobox` with `availableTags` and `tagsLoading` passed as props
  - Render the tag-mode toggle (Any / All) only when at least one tag is selected; default to `any`
  - Render two date inputs (ingested after / before); convert the native date string to an ISO 8601 datetime before calling `onChange`
  - Show a "Clear filters" button only when any filter differs from the default; clicking it calls `onClear()`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.7_

- [x] 3.2 (P)* Component tests for `DocumentFilterBar`
  - Verify all controls render; verify `onChange` is called with the correct patch for each filter type
  - Verify the tag-mode toggle is hidden when no tags are selected and visible when tags are selected
  - Verify the "Clear filters" button is absent when filter equals default and present when any field is set
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.7_

- [x] 4. Document list component refactor
- [x] 4.1 (P) Refactor `DocumentList` to be fully props-driven — strip internal fetch state and add missing columns
  - Remove internal `page`, `docs`, `loading`, `hasMore` state and the internal `documentsAPI.list()` call
  - Accept `docs`, `total`, `page`, `pageSize`, `loading`, `error`, `onPageChange`, `onRetry`, and `onDeleted` as props
  - Add a tags column to the table that renders each tag as a `Badge`; keep existing filename, format, ingested date, chunk count, and admin delete columns
  - Fix the existing React fragment key bug by wrapping each row pair in `<React.Fragment key={doc.doc_id}>` instead of `<>`
  - Preserve the existing delete confirmation dialog and delete action; call `onDeleted()` after a successful delete
  - Render a loading spinner when `loading` is true and `docs` is empty; render an empty-state message when `loading` is false and `docs` is empty
  - _Requirements: 1.3, 1.4, 1.6_

- [x] 4.2 (P) Implement props-driven pagination with scroll-to-top and error retry
  - Render Previous / Next buttons driven by `page` and `total`: disable Previous when `page === 1`; disable Next when `page * pageSize >= total`
  - On Next click, call `onPageChange(page + 1)` and scroll the list container element to `scrollTop = 0`
  - On Previous click, call `onPageChange(page - 1)`
  - Display a total count line: `Showing {docs.length} of {total} documents`
  - Render an error banner when `error` is set, with a "Retry" button that calls `onRetry()` (not `onPageChange`, to guarantee a fresh fetch when page is unchanged)
  - _Requirements: 1.5, 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 4.3 (P)* Component tests for the refactored `DocumentList`
  - Verify loading spinner shown when `loading=true` and `docs=[]`; verify empty state when `loading=false` and `docs=[]`
  - Verify error banner shown with Retry button when `error` is set; verify `onRetry` is called on click
  - Verify Previous disabled when `page === 1`; verify Next disabled when `page * pageSize >= total`
  - Verify `onPageChange` called with incremented/decremented page; verify tags column renders badge per tag
  - _Requirements: 1.3, 1.4, 1.5, 1.6, 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 5. DocumentsPage integration
- [x] 5.1 Wire the document list hook, filter bar, and list together in the page with role-gated action buttons
  - Call `useDocumentList` and `useAvailableTags(true)` at the top of `DocumentsPage`; pass hook results as props to `DocumentList` (including `onRetry={refresh}`) and filter/tag data to `DocumentFilterBar`
  - Render a page header with a "New Markdown File" button and an "Upload Document" button; gate both buttons behind `isAdmin` from `useRole()`
  - Non-admin users see only the page title and the filter bar and list with no write controls
  - _Requirements: 1.1, 1.2, 4.1, 5.1, 6.1, 6.2_

- [x] 5.2 Implement the upload panel toggle with a close button
  - Maintain `isUploading` boolean state in `DocumentsPage`; "Upload Document" button sets it to true
  - When `isUploading` is true, render the upload panel section (containing `FileUpload`) with a `×` close button in the section header
  - The `×` close button sets `isUploading` to false without calling `refresh()`, satisfying the cancel-without-refresh requirement
  - Wire `FileUpload`'s `onUploaded` callback to call `refresh()` then set `isUploading(false)`, refreshing the list after a successful upload
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [x] 5.3 Implement the responsive Markdown creation flow — split view on desktop, Dialog on mobile
  - Maintain `isCreating` boolean state; "New Markdown File" button sets it to true
  - When `isCreating` is true and `isMobile` is false (from `useIsMobile()`), render a two-column flex layout: the left column holds the header, filter bar, and list at `flex-1 min-w-0`; the right column holds `NewMarkdownPanel` at a fixed width with a left border
  - When `isCreating` is true and `isMobile` is true, render `NewMarkdownPanel` inside a shadcn `Dialog` with `h-[90dvh]` and no padding so the editor fills the screen
  - The Dialog's `onOpenChange` must route through `NewMarkdownPanel`'s `onClose` prop (not close the dialog directly) so the discard guard inside `NewMarkdownPanel` fires when content is dirty
  - Wire `NewMarkdownPanel`'s `onCreated` callback to call `refresh()` and set `isCreating(false)`; wire `onClose` to set `isCreating(false)` only (no refresh)
  - Unmount `NewMarkdownPanel` when `isCreating` is false to reset editor state for the next creation session
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_

- [x] 6. Integration and end-to-end tests
- [x] 6.1 (P) Role-based access control tests for `DocumentsPage`
  - Verify that when the user role is `admin`, both "New Markdown File" and "Upload Document" buttons are present
  - Verify that when the user role is `user`, neither button appears but the document list and filter bar are rendered
  - _Requirements: 6.1, 6.2_

- [x] 6.2 (P) Markdown creation flow tests for `DocumentsPage`
  - Mock `useIsMobile` to return false; verify that when `isCreating` is true the page renders a split layout with `NewMarkdownPanel` alongside the list
  - Mock `useIsMobile` to return true; verify that when `isCreating` is true the page renders `NewMarkdownPanel` inside a Dialog
  - Verify that `onCreated` calls `refresh` and closes the editor; verify that the discard guard is triggered when the dialog is dismissed with dirty content
  - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_

- [x] 6.3 Filter flow and pagination end-to-end tests
  - Simulate typing in the filename input; verify the list re-fetches with the `filename` param after debounce
  - Simulate selecting a format; verify the list re-fetches with `format` and page resets to 1
  - Simulate selecting tags and toggling tag mode; verify `tags[]` and `tag_mode` params are sent correctly
  - Simulate clicking "Clear filters"; verify all filter params are removed and the full list is fetched from page 1
  - Simulate clicking Next; verify page increments and Previous becomes enabled; simulate Previous; verify page decrements
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 7. Document Viewer Integration
- [x] 7.1 Wire document row click to open/close DocumentViewerPanel in DocumentsPage
  - Read `activeDocId` and `openDocument`/`closeDocument` from `useDocumentViewerStore` in `DocumentsPage`
  - Pass `selectedDocId={activeDocId}` and `onSelect={handleSelectDoc}` to `DocumentList`; `handleSelectDoc` toggles the viewer open/closed
  - Extend the desktop split layout condition to include `isViewerOpen` alongside `isCreating`; render `DocumentViewerPanel` in the right panel when `isViewerOpen` is true and `isCreating` is false
  - _Requirements: 7.1, 7.2, 7.3, 7.4_

- [x] 8. Live List Refresh After Mutations
- [x] 8.1 Add `mutationKey` counter and `notifyMutated()` action to `documentViewerStore`
  - Add `mutationKey: number` (initial value `0`) and `notifyMutated()` to the store interface and implementation
  - `notifyMutated()` increments `mutationKey` by 1 via `set(state => ({ mutationKey: state.mutationKey + 1 }))`
  - _Requirements: 8.1, 8.2, 8.3_

- [x] 8.2 Call `notifyMutated()` after each mutation in the viewer components
  - `DocumentDeleteButton`: call `notifyMutated()` before `closeDocument()` after a successful delete (including the 404 case)
  - `DocumentViewerPanel` `handleSave`: call `notifyMutated()` after updating local content state on a successful save
  - `DocumentTagsSection` `handleSave`: call `notifyMutated()` after `setCurrentTags` on a successful tag update
  - _Requirements: 8.1, 8.2, 8.3_

- [x] 8.3 Watch `mutationKey` in `DocumentsPage` and call `refresh()` when it changes
  - Subscribe to `mutationKey` from `useDocumentViewerStore` in `DocumentsPage`
  - Use `useEffect([mutationKey])` to call `refresh()` whenever `mutationKey` is greater than 0
  - _Requirements: 8.1, 8.2, 8.3_

- [x] 9. Graceful MDXEditor Error Handling
- [x] 9.1 Replace `console.error` with a toast warning in `MarkdownEditorPanel`
  - Change `onError` callback on `MDXEditor` from `console.error` to `() => toast.warning('Some content could not be parsed and may not display correctly.')`
  - Import `toast` from `sonner`
  - _Requirements: 9.1_

- [x] 10. Chat Page Viewer Panel Default State
- [x] 10.1 Close the Document Viewer Panel on `ChatPage` mount
  - Subscribe to `closeDocument` from `useDocumentViewerStore` in `ChatPage`
  - Call `closeDocument()` inside a `useEffect` with an empty dependency array so it fires once on mount
  - _Requirements: 10.1_
