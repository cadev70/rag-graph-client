# Design Document: Document List Page

## Overview

**Purpose**: This feature delivers a full-featured document browsing and management UI to admin and user roles by replacing the current `/documents` route default view with a filterable, paginated document list.

**Users**: Admin users access document creation (new Markdown, file upload) and deletion directly from this page. Read-only users can browse and filter the knowledge base.

**Impact**: Refactors `DocumentsPage`, `DocumentList`, and `documentsAPI.list()`. Introduces `useDocumentList` hook and `DocumentFilterBar` component. Adds the missing `total` field to `DocumentListResponse` and aligns implementation with the API's 1-indexed `page` parameter.

### Goals
- Expose all `GET /v1/documents` filter parameters (filename, format, tags, tag_mode, date range) in a filter bar
- Provide accurate pagination driven by the API `total` field
- Responsive Markdown creation: side-by-side split view on desktop, Dialog on mobile
- Toggle-able upload panel via an "Upload Document" button
- Role-gated write actions (admin only)

### Non-Goals
- Document editing/viewing (handled by `DocumentViewerPanel`)
- Bulk document operations
- Sorting controls beyond server-side defaults
- Persisting filter state across page navigations

---

## Requirements Traceability

| Requirement | Summary | Components | Interfaces | Flows |
|-------------|---------|------------|------------|-------|
| 1.1 | Default `/documents` route | `DocumentsPage` | router.tsx | — |
| 1.2 | Fetch on load with defaults | `useDocumentList` | `documentsAPI.list` | Filter+Fetch Flow |
| 1.3 | Row display (filename, format, date, chunks, tags) | `DocumentList` | `DocumentRecord` | — |
| 1.4 | Loading skeleton/spinner | `DocumentList` | — | — |
| 1.5 | Error state with retry | `DocumentList` | — | — |
| 1.6 | Empty state message | `DocumentList` | — | — |
| 2.1 | Filename debounce search | `DocumentFilterBar`, `useDocumentList` | `DocumentFilter` | Filter+Fetch Flow |
| 2.2 | Format filter dropdown | `DocumentFilterBar`, `useDocumentList` | `DocumentFilter` | Filter+Fetch Flow |
| 2.3 | Multi-select tag filter | `DocumentFilterBar`, `useDocumentList` | `DocumentFilter` | Filter+Fetch Flow |
| 2.4 | Tag mode toggle (any/all) | `DocumentFilterBar`, `useDocumentList` | `DocumentFilter` | Filter+Fetch Flow |
| 2.5 | Date range filter (ingested_after/before) | `DocumentFilterBar`, `useDocumentList` | `DocumentFilter` | Filter+Fetch Flow |
| 2.6 | Reset page to 1 on filter change | `useDocumentList` | — | Filter+Fetch Flow |
| 2.7 | Clear filters action | `DocumentFilterBar`, `useDocumentList` | — | — |
| 3.1 | Pagination controls driven by total | `DocumentList` | `DocumentListResponse` | — |
| 3.2 | Next page + scroll to top | `DocumentList`, `useDocumentList` | — | — |
| 3.3 | Previous page navigation | `DocumentList`, `useDocumentList` | — | — |
| 3.4 | Disable controls at bounds | `DocumentList` | — | — |
| 3.5 | Display total count | `DocumentList` | — | — |
| 4.1 | Admin-only "New Markdown File" button | `DocumentsPage` | `useRole` | — |
| 4.2 | Desktop split-view editor | `DocumentsPage` | `useIsMobile` | Creation Flow |
| 4.3 | Mobile Dialog editor | `DocumentsPage` | `useIsMobile`, `Dialog` | Creation Flow |
| 4.4 | Narrow list panel while editor open | `DocumentsPage` | — | — |
| 4.5 | Refresh list on save | `DocumentsPage` | `useDocumentList.refresh` | — |
| 4.6 | Discard guard on cancel with changes | `NewMarkdownPanel` | `DiscardChangesDialog` | — |
| 4.7 | Close immediately when no changes | `NewMarkdownPanel` | — | — |
| 5.1 | Admin-only "Upload Document" button | `DocumentsPage` | `useRole` | — |
| 5.2 | Show upload panel (file picker + status) on click | `DocumentsPage`, `FileUpload` | — | — |
| 5.3 | Refresh list on successful upload | `DocumentsPage` | `useDocumentList.refresh` | — |
| 5.4 | Toast error; keep panel open on failure | `FileUpload` | `sonner` | — |
| 5.5 | Close panel via × button without refresh | `DocumentsPage` | — | — |
| 6.1 | Hide write buttons for non-admin | `DocumentsPage` | `useRole` | — |
| 6.2 | All authenticated users can browse/filter | `DocumentsPage` | `ProtectedRoute` | — |
| 6.3 | 401 triggers auth flow | `apiClient` / `useDocumentList` | `handle401` | — |

---

## Architecture

### Existing Architecture Analysis

The current `DocumentsPage` composes:
- `FileUpload` (always visible to admins)
- `DocumentList` (self-contained fetch + pagination + delete)
- `NewMarkdownPanel` via early return (full page-replacement)

Key constraints to respect:
- Page components own route-level state; feature components receive props or read from stores (steering)
- `AbortController` + cleanup in `useEffect` for cancellable fetches (steering)
- `isApiError()` to narrow API errors (steering)
- `useIsMobile()` for viewport detection (existing hook)

### Architecture Pattern & Boundary Map

```mermaid
graph TB
    Router[router.tsx] --> DocumentsPage
    DocumentsPage --> useDocumentList
    DocumentsPage --> useAvailableTags
    DocumentsPage --> DocumentFilterBar
    DocumentsPage --> DocumentList
    DocumentsPage --> FileUpload
    DocumentsPage --> useIsMobile
    DocumentsPage --> useRole

    subgraph Desktop_Creation
        DocumentsPage --> SplitLayout[Split Layout]
        SplitLayout --> NewMarkdownPanel
    end

    subgraph Mobile_Creation
        DocumentsPage --> DialogWrapper[Dialog]
        DialogWrapper --> NewMarkdownPanel
    end

    useDocumentList --> documentsAPI
    DocumentFilterBar --> TagsCombobox
    useAvailableTags --> documentsAPI
    documentsAPI --> apiClient
```

**Architecture Integration**:
- **Selected pattern**: Page Composition with Hook Extraction — `DocumentsPage` orchestrates layout; `useDocumentList` owns all data/filter/pagination state
- **Domain boundaries**: Fetch logic separated from presentation; `DocumentList` becomes purely a display component
- **Existing patterns preserved**: `useIsMobile` for responsive, `useRole` for RBAC, `isApiError` for error handling, `sonner` toasts
- **New components rationale**: `useDocumentList` isolates filter state to avoid prop threading; `DocumentFilterBar` keeps filter UI cohesive and independently testable

### Technology Stack

| Layer | Choice / Version | Role in Feature | Notes |
|-------|------------------|-----------------|-------|
| UI Components | shadcn/ui (existing) | Filter inputs, pagination buttons, Dialog wrapper | `Dialog` already used in `DocumentList` |
| State | `useState` (React 19) | Filter state, pagination, panel open/close | Page-scoped; no Zustand needed |
| HTTP | `documentsAPI` via `apiClient` | Fetch document list with filters | Extended to accept `DocumentListParams` |
| Responsive | `useIsMobile` hook | Branch split vs. Dialog for creation | Breakpoint: 767px |
| Tags | `TagsCombobox` + `useAvailableTags` | Tag multi-select filter | Reused without modification |
| Notifications | `sonner` | Upload error toasts | Consistent with existing patterns |

---

## System Flows

### Filter + Fetch Flow

```mermaid
sequenceDiagram
    participant User
    participant FilterBar as DocumentFilterBar
    participant Page as DocumentsPage
    participant Hook as useDocumentList
    participant API as documentsAPI.list

    User->>FilterBar: changes filter (filename / format / tags / date)
    FilterBar->>Page: onChange(patch)
    Page->>Hook: setFilter(patch)
    Hook->>Hook: reset page to 1
    Hook->>API: list(params with filters)
    API-->>Hook: DocumentListResponse { items, total, page, page_size }
    Hook-->>Page: { docs, total, page, loading }
    Page->>DocumentList: updated props
```

Key decisions: filter changes always reset `page` to 1 before fetching; debounce (300ms) applied only to filename text input; all other filter changes fetch immediately on change.

### Responsive Creation Flow

```mermaid
sequenceDiagram
    participant User
    participant Page as DocumentsPage
    participant Mobile as useIsMobile
    participant Panel as NewMarkdownPanel

    User->>Page: clicks "New Markdown File"
    Page->>Mobile: isMobile?
    alt Desktop
        Page->>Page: setIsCreating(true)
        Page->>Panel: render in split layout
    else Mobile
        Page->>Page: setIsCreating(true)
        Page->>Panel: render inside Dialog
    end
    Panel-->>Page: onCreated() or onClose()
    Page->>Page: setIsCreating(false)
    Page->>Hook: refresh()
```

---

## Components and Interfaces

### Summary Table

| Component | Domain/Layer | Intent | Req Coverage | Key Dependencies (P0/P1) | Contracts |
|-----------|--------------|--------|--------------|--------------------------|-----------|
| `useDocumentList` | Data/Hooks | Fetch, filter, pagination state | 1.2, 2.1–2.7, 3.1–3.5 | `documentsAPI.list` (P0) | State |
| `DocumentFilterBar` | UI | Filter controls bar | 2.1–2.7 | `TagsCombobox` (P0), `useAvailableTags` (P1) | — |
| `DocumentList` (modified) | UI | Document table + pagination + retry | 1.3–1.6, 3.1–3.5 | `useDocumentList` results (P0) | — |
| `DocumentsPage` (modified) | UI/Page | Layout orchestration, action buttons | 1.1, 4.1–4.7, 5.1–5.5, 6.1–6.3 | `useDocumentList` (P0), `useIsMobile` (P0), `useRole` (P0) | — |
| `documentsAPI.list` (modified) | API | Extended filter params | 1.2, 2.1–2.5 | `apiClient` (P0) | API |
| `DocumentListResponse` (modified) | Types | Add `total: number` | 3.1, 3.4, 3.5 | — | — |

---

### Data / Hooks Layer

#### `useDocumentList`

| Field | Detail |
|-------|--------|
| Intent | Owns all document list state: filter params, pagination, fetch lifecycle |
| Requirements | 1.2, 2.1–2.7, 3.1–3.5 |

**Responsibilities & Constraints**
- Single source of truth for filter state and fetched data
- Resets `page` to 1 on any filter change before fetching
- Applies `AbortController` for cleanup on unmount / filter change
- Handles 401 via `isApiError` + `handle401()`

**Dependencies**
- Outbound: `documentsAPI.list(params)` — document fetching (P0)
- External: `apiClient` error handling conventions (P0)

**Contracts**: State [x]

##### State Management

```typescript
interface DocumentFilter {
  filename: string
  format: string
  tags: string[]
  tagMode: 'any' | 'all'
  ingestedAfter: string   // ISO 8601 or empty
  ingestedBefore: string  // ISO 8601 or empty
}

const DEFAULT_FILTER: DocumentFilter = {
  filename: '',
  format: '',
  tags: [],
  tagMode: 'any',
  ingestedAfter: '',
  ingestedBefore: '',
}

interface UseDocumentListResult {
  docs: DocumentRecord[]
  total: number
  page: number
  pageSize: number
  loading: boolean
  error: string | null
  filter: DocumentFilter
  setFilter: (patch: Partial<DocumentFilter>) => void
  clearFilters: () => void
  goToPage: (page: number) => void
  refresh: () => void
}
```

- **State model**: `filter`, `page` (1-indexed, matching API), `docs`, `total`, `loading`, `error` in local `useState`
- **Persistence**: None — state is page-scoped; resets on unmount
- **Concurrency strategy**: Each filter/page change creates a new `AbortController`; previous in-flight request is aborted

**Implementation Notes**
- Integration: Debounce `filter.filename` changes by 300ms before triggering fetch; all other filter fields fetch immediately
- Validation: Skip fetch if `ingestedAfter` is set, non-empty, but not a valid ISO 8601 datetime
- Risks: If `total` is 0 and items exist (API bug), pagination controls show 0; treat as no-op

---

### API Layer

#### `documentsAPI.list` (modified)

| Field | Detail |
|-------|--------|
| Intent | Extended to accept full filter parameter set for `GET /v1/documents` |
| Requirements | 1.2, 2.1–2.5 |

**Contracts**: API [x]

##### API Contract

| Method | Endpoint | Request | Response | Errors |
|--------|----------|---------|----------|--------|
| GET | /v1/documents | `DocumentListParams` query params | `DocumentListResponse` | 401, 422, 500 |

```typescript
interface DocumentListParams {
  page?: number          // 1-indexed, default 1
  pageSize?: number      // default 50
  tags?: string[]
  tagMode?: 'any' | 'all'
  filename?: string
  format?: string
  ingestedAfter?: string   // ISO 8601
  ingestedBefore?: string  // ISO 8601
}
```

**Implementation Notes**
- Integration: Build `URLSearchParams`, appending `tags` as multiple entries (`params.append('tags', t)` per tag) — same pattern as `updateTags`
- Omit empty/undefined params from query string to keep URLs clean
- Risks: API treats absent `tags` as empty array (no filter); verify `tag_mode` is sent only when tags are present

---

### UI Layer

#### `DocumentFilterBar`

| Field | Detail |
|-------|--------|
| Intent | Renders all filter controls; delegates state changes to parent hook |
| Requirements | 2.1–2.7 |

**Responsibilities & Constraints**
- Purely presentational — owns no fetch state
- Debounce is applied externally (in `useDocumentList`); `onChange` is called immediately

**Dependencies**
- Inbound: `filter: DocumentFilter`, `availableTags: string[]`, `tagsLoading: boolean` from `DocumentsPage` (P0)
- External: `TagsCombobox` for tag multi-select (P0)

**Contracts**: — (presentation only)

```typescript
interface DocumentFilterBarProps {
  filter: DocumentFilter
  availableTags: string[]
  tagsLoading: boolean
  onChange: (patch: Partial<DocumentFilter>) => void
  onClear: () => void
}
```

**Implementation Notes**
- Format options: static list `['pdf', 'md', 'html', 'txt', 'docx']` rendered as a `<select>` or shadcn `Select`
- Tag mode toggle: radio-like pair of buttons or a shadcn `Switch` labeled "Match all tags"; **visible/enabled only when `filter.tags.length > 0`** — hidden otherwise (per Req 2.4)
- Date inputs: native `<input type="date">` converted to ISO 8601 datetime strings (append `T00:00:00Z` / `T23:59:59Z`)
- "Clear filters" button visible only when any filter is non-default

---

#### `DocumentList` (modified)

| Field | Detail |
|-------|--------|
| Intent | Presents the document table and pagination controls; delegates fetch and page state to props |
| Requirements | 1.3–1.6, 3.1–3.5 |

**Responsibilities & Constraints**
- All data comes via props; no internal fetch
- Retains internal delete confirmation dialog and delete action (local UI concern)
- Calls `onPageChange` and `onDeleted` to notify parent

**Dependencies**
- Inbound: `docs`, `total`, `page`, `pageSize`, `loading`, `error`, `onPageChange`, `onDeleted` from `DocumentsPage` (P0)
- External: `documentsAPI.delete` — delete action (P1)

**Contracts**: — (presentation + local delete action)

```typescript
interface DocumentListProps {
  docs: DocumentRecord[]
  total: number
  page: number
  pageSize: number
  loading: boolean
  error: string | null
  onPageChange: (page: number) => void
  onRetry: () => void
  onDeleted: () => void
}
```

**Implementation Notes**
- Table row: display `shortenFileName(doc.filename)`, `doc.format` as Badge, `format(new Date(doc.ingested_at), 'dd MMM yyyy')`, `doc.chunk_count`, `doc.tags` as Badge list
- Pagination: "Previous" disabled when `page === 1`; "Next" disabled when `page * pageSize >= total`; on next-page click, scroll the list container to `scrollTop = 0`
- Display: `Showing {docs.length} of {total} documents`
- Error state: inline error banner with a "Retry" button that calls `onRetry()` (wired to `useDocumentList.refresh()` in `DocumentsPage`) — distinct from `onPageChange` to guarantee a fresh fetch even when page hasn't changed
- Risks: existing `key` bug in `docs.map` (React fragment without key) should be fixed — wrap `<tr>` and error row in `<React.Fragment key={doc.doc_id}>` instead of `<>`

---

#### `DocumentsPage` (modified)

| Field | Detail |
|-------|--------|
| Intent | Route-level orchestration: composes filter bar, list, upload panel, and Markdown editor with responsive layout |
| Requirements | 1.1, 4.1–4.7, 5.1–5.5, 6.1–6.3 |

**Responsibilities & Constraints**
- Owns `isCreating` and `isUploading` UI state
- Conditionally renders split layout (desktop) or Dialog (mobile) for Markdown creation
- Does not own fetch state — delegates to `useDocumentList`

**Dependencies**
- Inbound: `useDocumentList` results (P0)
- Inbound: `useAvailableTags(true)` — fetches tag list once on mount; `availableTags` and `tagsLoading` passed as props to `DocumentFilterBar` (P1)
- Inbound: `useIsMobile()` for layout branching (P0)
- Inbound: `useRole()` for admin gating (P0)
- Outbound: `NewMarkdownPanel` — editor (P0)
- Outbound: `FileUpload` — upload panel (P0)

**Contracts**: — (page orchestration)

##### Desktop layout (isCreating = true)

```
<div class="flex flex-row h-full">
  <div class="flex-1 min-w-0 overflow-auto">        ← list panel
    <header> title + action buttons </header>
    <DocumentFilterBar />
    <DocumentList />
  </div>
  <div class="w-[480px] border-l shrink-0">          ← editor panel
    <NewMarkdownPanel onCreated={...} onClose={...} />
  </div>
</div>
```

##### Mobile layout (isCreating = true)

```
<Dialog open={isCreating} onOpenChange={handleDialogClose}>
  <DialogContent class="h-[90dvh] flex flex-col p-0">
    <NewMarkdownPanel onCreated={...} onClose={...} />
  </DialogContent>
</Dialog>
```

**Implementation Notes**
- The `DialogContent` `onOpenChange` must respect the discard-guard inside `NewMarkdownPanel` — call `onClose()` on `NewMarkdownPanel` rather than directly closing the dialog, so the discard dialog fires correctly
- `isUploading` toggles a `FileUpload` section inline below the action header. The section header includes a close/dismiss button (`×`) that sets `isUploading(false)` — this satisfies Req 5.5 (cancel without refresh). `FileUpload` itself has no internal cancel; the panel-level close button serves this role
- Pass `onRetry={refresh}` from `useDocumentList` to `DocumentList` — this guarantees the retry always calls `refresh()` directly rather than re-firing `onPageChange` with an unchanged page value
- On `onCreated` or `onUploaded`: call `useDocumentList.refresh()` and reset `isCreating`/`isUploading` to false
- Risks: `NewMarkdownPanel` must be unmounted when `isCreating` is false to reset its internal state for the next creation session

---

## Data Models

### Type Changes

```typescript
// src/types/index.ts — add `total` field
interface DocumentListResponse {
  items: DocumentRecord[]
  page: number
  page_size: number
  total: number   // ← added; was missing from interface but returned by API
}
```

`DocumentRecord` and `DocumentFilter` are defined in the Components section above. `DocumentFilter` lives in the `useDocumentList` hook file or in `src/types/index.ts` if reused across modules.

---

## Error Handling

### Error Strategy

Follow the existing project pattern: `isApiError(err)` to narrow, `err.detail` for user-facing messages, `sonner` toasts for transient feedback.

### Error Categories

| Category | Source | Response |
|----------|--------|----------|
| 401 Unauthorized | `GET /v1/documents` | `apiClient` calls `handle401()` → redirect to `/login` |
| 422 Validation | Invalid filter params (e.g., bad datetime format) | Toast error; retain filter state so user can correct |
| 5xx / Network | Fetch failure | `useDocumentList` sets `error` string; `DocumentList` renders error banner with retry |
| Upload failure | `documentsAPI.ingest` | `FileUpload` shows per-file error; upload panel stays open (5.4) |
| Delete failure | `documentsAPI.delete` | Inline row error in `DocumentList` (existing pattern) |

### Monitoring
No new monitoring requirements. Errors surface via `sonner` toasts and inline states consistent with existing pages.

---

## Testing Strategy

### Unit Tests (hook)
- `useDocumentList`: verify `setFilter` resets page to 1; verify `clearFilters` restores defaults; verify fetch is called with correct query params; verify abort on unmount
- `documentsAPI.list`: verify `URLSearchParams` construction for all filter combinations, including multi-tag and empty params

### Component Tests
- `DocumentFilterBar`: renders all controls; `onChange` called on each filter type; "Clear" button hidden when filter is default, visible when active
- `DocumentList` (modified): renders loading spinner, empty state, error banner, document rows; pagination buttons disabled/enabled correctly; `onPageChange` called with correct page number
- `DocumentsPage` (desktop): when `isCreating=true` and `isMobile=false`, renders split layout with `NewMarkdownPanel` beside list
- `DocumentsPage` (mobile): when `isCreating=true` and `isMobile=true`, renders `NewMarkdownPanel` inside Dialog
- `DocumentsPage` RBAC: upload and new-markdown buttons absent for non-admin users

### E2E / UI Tests
- Full filter flow: set filename → list updates; clear filters → full list returns
- Pagination: navigate to page 2, previous returns to page 0
- Admin: new markdown creation (desktop split, save, list refreshes)
- Admin: upload document (panel opens, file uploaded, list refreshes)

---

## Security Considerations

- Admin-only buttons are gated by `useRole().isAdmin` on the client and enforced server-side by the RAG API (401/403 responses). Client gating is UX only.
- No new sensitive data surfaces; `storage_path` is displayed in the existing `DocumentRecord` type but not linked (no change from current behavior).
