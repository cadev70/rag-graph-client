# Research & Design Decisions

---
**Purpose**: Capture discovery findings, architectural investigations, and rationale that inform the technical design.

---

## Summary
- **Feature**: `document-list-page`
- **Discovery Scope**: Extension — modifying the existing `/documents` route and its child components
- **Key Findings**:
  - `DocumentListResponse` type is missing the `total: number` field that the API already returns; must be added.
  - `documentsAPI.list()` only supports `page` and `page_size`; all filter params (tags, tag_mode, filename, format, ingested_after/before) must be added.
  - `DocumentList` currently owns its own fetch + pagination state; extracting to a hook is required to enable filter-driven refetches from the parent page without prop drilling.
  - The existing page-replacement pattern for `NewMarkdownPanel` (full-screen early return) must be replaced with a responsive split-view (desktop) / Dialog (mobile) approach.
  - `useIsMobile` hook exists (breakpoint 767px), `TagsCombobox` and `DiscardChangesDialog` are reusable without modification.
  - The API `page` parameter is 1-indexed; the existing `documentsAPI.list()` already sends 1-based values — no change needed for correctness.

---

## Research Log

### Existing DocumentsPage and DocumentList patterns
- **Context**: Understand what must change vs. what can be reused.
- **Sources Consulted**: `src/pages/DocumentsPage.tsx`, `src/components/DocumentList.tsx`
- **Findings**:
  - `DocumentsPage` uses a page-replacement early-return when `isCreating` is true; the entire page is replaced by `NewMarkdownPanel`.
  - `DocumentList` manages its own `page`, `docs`, `loading` state and calls `documentsAPI.list()` internally; it uses a `refreshKey` prop from the parent to trigger refetches.
  - Pagination is 1-based in the component, which correctly matches the API's 1-indexed `page` parameter.
  - `hasMore` is derived by checking `items.length === 20`; the actual `total` from the API is unused.
- **Implications**: The component must be refactored to accept data via props (from hook) rather than owning fetch state; the 1-indexed page convention is preserved as-is.

### documentsAPI and type gaps
- **Context**: Identify what API layer changes are needed to support filters.
- **Sources Consulted**: `src/api/documentsAPI.ts`, `src/types/index.ts`, OpenAPI spec at localhost:8000
- **Findings**:
  - API GET /v1/documents supports: `page`, `page_size`, `tags[]`, `tag_mode` (`any`|`all`), `filename`, `format`, `ingested_after`, `ingested_before`.
  - API response includes `total: integer` — this field is missing from the `DocumentListResponse` TypeScript interface.
  - `documentsAPI.list()` builds a raw query string with `page` and `page_size` only.
- **Implications**: Add `total` to `DocumentListResponse`. Extend `documentsAPI.list()` to accept a `DocumentListParams` object and build the full query string.

### Responsive creation layout strategy
- **Context**: New requirement: side-by-side on desktop, dialog on mobile, instead of full-screen page replacement.
- **Sources Consulted**: `src/hooks/useIsMobile.ts`, `src/components/document-viewer/NewMarkdownPanel.tsx`, `src/components/ui/dialog.tsx`
- **Findings**:
  - `useIsMobile()` already exists with the 767px breakpoint.
  - `NewMarkdownPanel` is a self-contained flex column with its own header, tag section, editor, and discard dialog. Its `onCreated` / `onClose` callbacks are already well-defined.
  - `Dialog` from shadcn/ui is already used in `DocumentList` (delete confirmation).
- **Implications**: No new primitives needed. `DocumentsPage` conditionally renders split layout or Dialog based on `useIsMobile()`.

### Reusable components for filters
- **Context**: Determine which filter UI controls can reuse existing components.
- **Sources Consulted**: `src/components/TagsCombobox.tsx`, `src/hooks/useAvailableTags.ts`
- **Findings**:
  - `TagsCombobox` accepts `value: string[]`, `onChange`, `availableTags`, `loading`, `fetchError`, `disabled` — directly reusable for tag filter.
  - `useAvailableTags(enabled)` fetches tags lazily; can be called at page mount level.
  - Format values are not available from a dedicated API endpoint; a static list of known formats (pdf, md, html, txt, docx) is appropriate, supplemented by values observed in the current document list.
- **Implications**: `DocumentFilterBar` reuses `TagsCombobox` and `useAvailableTags`. Format filter uses a static option set.

---

## Architecture Pattern Evaluation

| Option | Description | Strengths | Risks / Limitations | Notes |
|--------|-------------|-----------|---------------------|-------|
| Hook extraction (`useDocumentList`) | Move fetch + filter + pagination state from component to a dedicated hook | Clean separation; `DocumentList` becomes purely presentational; filter bar can trigger refetches directly | Slightly more indirection | Aligns with project's `useState` local / Zustand cross-component convention; hook is page-scoped, not global |
| Keep state in `DocumentList`, pass filter as props | Component retains fetch logic, receives filter as controlled props | Fewer new files | Filter changes from sibling components require prop threading through `DocumentsPage` | More coupling, harder to test |

**Selected**: Hook extraction (`useDocumentList`) — cleaner boundaries, testable in isolation.

---

## Design Decisions

### Decision: `useDocumentList` hook for data and filter state
- **Context**: Filter state and fetch logic must be shared between `DocumentFilterBar` and `DocumentList` without tight coupling.
- **Alternatives Considered**:
  1. Keep state in `DocumentList`, pass filter as prop — high coupling
  2. Use Zustand store — overkill for page-scoped state
- **Selected Approach**: Custom hook `useDocumentList` owned by `DocumentsPage`, passed as result to children via props.
- **Rationale**: Matches existing hook conventions (`useAvailableTags`, `useSSEStream`); keeps state page-scoped.
- **Trade-offs**: One extra file; no global access (acceptable since list state is purely local to this page).
- **Follow-up**: Ensure `AbortController` + cleanup in the fetch `useEffect` per steering convention.

### Decision: Responsive creation — split view (desktop) vs. Dialog (mobile)
- **Context**: Requirements 4.2 and 4.3 require different layouts for the same action.
- **Alternatives Considered**:
  1. Always use Dialog — simpler implementation, but loses desktop UX benefit
  2. Page-replacement (current pattern) — loses context (filter state, list)
- **Selected Approach**: `useIsMobile()` gate in `DocumentsPage`; desktop renders a two-column flex layout, mobile wraps `NewMarkdownPanel` in shadcn `Dialog`.
- **Rationale**: Preserves document list visibility on desktop while respecting mobile screen constraints. Reuses existing `NewMarkdownPanel` without modification.
- **Trade-offs**: `DocumentsPage` owns two render branches; slightly more complex layout logic.

### Decision: Upload panel as collapsible inline section
- **Context**: Requirement 5.2 asks for a "full upload document panel" on button click.
- **Alternatives Considered**:
  1. Open in Dialog — consistent with mobile markdown creation
  2. Show inline as collapsible section — aligns with current always-visible pattern
- **Selected Approach**: Toggle `isUploading` boolean in `DocumentsPage` to show/hide `FileUpload` below the action header. No Dialog needed since `FileUpload` is already a compact, self-contained component.
- **Rationale**: `FileUpload` already provides upload feedback inline; wrapping in a Dialog adds unnecessary chrome.

### Decision: Retain 1-indexed pagination in `documentsAPI.list()`
- **Context**: The API `page` parameter is 1-indexed. The existing implementation already sends 1-based values — confirmed correct.
- **Selected Approach**: Keep 1-indexed convention throughout hook and API method. Fix the `DocumentListResponse` type to include `total`.
- **Rationale**: No pagination index change required; focus is on adding filter params and the missing `total` field.

---

## Risks & Mitigations
- **`total` field absent in type** — The `DocumentListResponse` interface must be updated before the hook can use it for accurate pagination bounds. Risk of forgetting: tracked in design as a type change.
- **`useIsMobile` SSR** — `window.matchMedia` is only available in the browser; current implementation uses `useState` initializer which is safe in the Vite SPA context.
- **Tag filter UX debounce** — filename search uses debounce (avoid rapid API calls); tag / format / date filters apply on change (single selection event each, no debounce needed).
- **`NewMarkdownPanel` inside Dialog height** — Dialog content needs explicit height constraints on mobile so the editor fills the viewport without overflow.

---

## References
- OpenAPI spec: `GET /v1/documents` — filters, params, response shape (fetched from localhost:8000/openapi.json)
- `src/components/document-viewer/NewMarkdownPanel.tsx` — existing reusable panel
- `src/hooks/useIsMobile.ts` — responsive breakpoint hook
- `src/components/TagsCombobox.tsx` — reusable tag multi-select
