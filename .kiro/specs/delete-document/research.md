# Research & Design Decisions

---
**Purpose**: Capture discovery findings, architectural investigations, and rationale that inform the technical design.

---

## Summary

- **Feature**: `delete-document`
- **Discovery Scope**: Extension (existing UI panel)
- **Key Findings**:
  - `documentsAPI.delete(docId)` already exists — no new API client code needed.
  - `documentViewerStore.closeDocument()` already resets all viewer state — reusable as-is for post-delete cleanup.
  - 404 content-fetch errors are already partially handled (`errorStatus` state, Retry button hidden for 404) — requires only enhanced messaging, not structural changes.
  - The Radix UI Dialog + `confirmId` / `deletingId` pattern from `DocumentList.tsx` is the established project idiom for destructive confirmations and must be replicated.
  - `useRole().isAdmin` from `useRole.ts` is the canonical admin gate used by `DocumentTagsSection` — same pattern applies here.

## Research Log

### Existing Delete Pattern (DocumentList.tsx)

- **Context**: How does the project handle document deletion today?
- **Sources Consulted**: `/src/components/DocumentList.tsx` (lines 30–31, 50–68, 138–192)
- **Findings**:
  - Two state variables: `confirmId: string | null` (which doc is pending confirmation) and `deletingId: string | null` (in-flight guard)
  - Dialog opened by `setConfirmId(docId)`, closed by `setConfirmId(null)`
  - On confirm: calls `documentsAPI.delete(docId)`, removes doc from local list, shows no toast (silent success in list)
  - Error displayed inline in table row via `inlineError` state
- **Implications**: The new `DocumentDeleteButton` should use the same dialog approach but with a toast for success and a toast for error (viewer context is not a list; no row to update inline).

### 404 Handling (DocumentViewerPanel.tsx)

- **Context**: How is the content-fetch 404 currently handled?
- **Sources Consulted**: `/src/components/DocumentViewerPanel.tsx` (lines 44–46, 62–67, 146–163)
- **Findings**:
  - `errorStatus: number | null` state already captures the HTTP status code from content fetch errors.
  - The error body already renders `<AlertCircle>` + error message.
  - Retry button is already conditionally hidden when `errorStatus === 404` (line 150).
  - The download button in the header is already `disabled={status !== 'ready'}` — naturally hidden during errors.
  - No 404-specific error message or admin hint currently exists.
- **Implications**: Only the error message markup needs to change for 404; no structural or state changes required. Admin hint needs `useRole()` consumed in `DocumentViewerContent`.

### Sub-component vs. Inline

- **Context**: Should delete logic be a new component or inlined into `DocumentViewerContent`?
- **Findings**: `DocumentTagsSection` and `DownloadPrompt` demonstrate the project's pattern of extracting viewer sub-features into `src/components/document-viewer/`.
- **Implications**: A new `DocumentDeleteButton` component in `document-viewer/` is the idiomatic choice. It self-contains the dialog state and API call, exposes only a `docId` and `filename` prop, and calls `useDocumentViewerStore.getState().closeDocument()` on success — no prop drilling needed.

### State Management Scope

- **Context**: Does the delete flow require changes to the Zustand store?
- **Findings**: `closeDocument()` in `documentViewerStore` already sets `isOpen: false`, clears `activeDocId` and `activeFilename`, and resets `scrollResetKey`. This is exactly the post-deletion cleanup needed.
- **Implications**: No store changes required.

## Architecture Pattern Evaluation

| Option | Description | Strengths | Risks / Limitations | Notes |
|--------|-------------|-----------|---------------------|-------|
| Inline in DocumentViewerContent | Add dialog state directly to existing component | Fewer files | Grows an already-sizeable component | Against the sub-component pattern |
| New DocumentDeleteButton sub-component | Self-contained button + dialog in `document-viewer/` | Matches existing conventions, testable in isolation | Slight indirection | **Selected** |

## Design Decisions

### Decision: Self-Contained `DocumentDeleteButton` Sub-component

- **Context**: Delete involves local UI state (dialog open/close, in-flight guard) and an async API call. Where should this logic live?
- **Alternatives Considered**:
  1. Inline in `DocumentViewerContent` — simpler but increases component size
  2. New `DocumentDeleteButton` component — follows existing `document-viewer/` sub-component pattern
- **Selected Approach**: New `DocumentDeleteButton` component in `src/components/document-viewer/`
- **Rationale**: Matches the `DocumentTagsSection` precedent; keeps `DocumentViewerContent` focused on layout; makes the delete feature independently testable.
- **Trade-offs**: One extra file; `closeDocument()` is accessed via store singleton (no prop needed).
- **Follow-up**: Ensure the component is only mounted when `status === 'ready'` to avoid stale `docId` props.

### Decision: 404 Error Handling via Enhanced Error Body (No New State)

- **Context**: Requirement 6 asks for a specific message when a document no longer exists (404 from content fetch).
- **Alternatives Considered**:
  1. Add a new `PanelStatus` variant `'not-found'` — explicit but requires spreading changes across status checks.
  2. Reuse existing `errorStatus === 404` check in the error render body — minimal change, all existing logic remains.
- **Selected Approach**: Reuse `errorStatus === 404` in the error render body to show a 404-specific message; add `useRole()` to `DocumentViewerContent` to show an admin hint.
- **Rationale**: The status is already tracked; the error body is already rendered; only the displayed text needs branching. No structural changes.
- **Trade-offs**: `DocumentViewerContent` gains a `useRole()` dependency; acceptable given the existing `DocumentTagsSection` already does this.
- **Follow-up**: Verify that the download and delete buttons are naturally suppressed during error state (they are, by `disabled={status !== 'ready'}` and the delete button only mounting when `status === 'ready'`).

## Risks & Mitigations

- **Double-deletion race**: User deletes document while another session also deletes it — second call returns 404. The error handler should treat a 404 on delete as a soft success (document is gone regardless), close the viewer, and show an informational toast.
- **Stale viewer after deletion**: If `closeDocument()` is not called reliably on success, the viewer may remain open showing a deleted document. Mitigation: call `closeDocument()` inside the `try` block before the success toast, ensuring it runs before any error could interrupt.

## References

- Existing delete pattern: `/src/components/DocumentList.tsx`
- Existing admin-gate pattern: `/src/components/document-viewer/DocumentTagsSection.tsx`
- Viewer state: `/src/stores/documentViewerStore.ts`
- API client: `/src/api/documentsAPI.ts`
- Error types: `/src/types/index.ts` (`ApiError`, `isApiError`)
