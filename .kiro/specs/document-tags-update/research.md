# Research & Design Decisions

---
**Purpose**: Capture discovery findings, architectural investigations, and rationale that inform the technical design.

---

## Summary

- **Feature**: `document-tags-update`
- **Discovery Scope**: Extension (existing system — UI panel addition with API layer update)
- **Key Findings**:
  - `apiClient` has no `patch` method; adding a body-less `patch<T>(path: string): Promise<T>` is the minimal change needed to support the PATCH endpoint whose tags are sent as repeated query parameters.
  - `TagsCombobox` has a stable, fully-typed `TagsComboboxProps` interface that can be consumed without modification; the same `useAvailableTags(enabled: boolean)` hook drives it lazily — triggering fetch only on first `enabled = true`.
  - Toast notifications use `sonner` (`import { toast } from 'sonner'`) — already present across the codebase; no new dependency required.

---

## Research Log

### API Client — PATCH Method Gap

- **Context**: The server PATCH endpoint sends tags as repeated query parameters (`?tags=a&tags=b`), not as a JSON body. The existing `apiClient` exposes `get`, `post`, `postForm`, `put`, `putForm`, `delete` but no `patch`.
- **Sources Consulted**: `src/api/apiClient.ts` (reading), server-side spec `design.md`.
- **Findings**:
  - The internal `request<T>(path, init)` helper is reusable; adding `patch<T>(path: string): Promise<T>` follows the exact same pattern as `delete`.
  - Query parameters are built in `documentsAPI.updateTags` using `URLSearchParams`, so `apiClient.patch` needs no body parameter.
  - The empty-array case (remove all tags) must append zero query params; the server handles this as a valid tag replacement (empty list).
- **Implications**: One-line addition to `apiClient`; no impact on existing callers.

### TagsCombobox & useAvailableTags Integration

- **Context**: Requirements 3 and 5 require reusing `TagsCombobox` and `useAvailableTags` inside the new `DocumentTagsSection`.
- **Sources Consulted**: `src/components/TagsCombobox.tsx`, `src/hooks/useAvailableTags.ts`, `src/components/MessageInput.tsx`.
- **Findings**:
  - `TagsComboboxProps`: `{ value: string[], onChange: (tags: string[]) => void, disabled?: boolean, availableTags: string[], loading: boolean, fetchError: boolean }`.
  - `useAvailableTags(enabled: boolean)` fetches on first `enabled = true` and caches result in component lifetime via `fetchedRef`. It returns `{ availableTags, loading, fetchError }`.
  - Both are drop-in reusable — no modifications needed.
- **Implications**: `DocumentTagsSection` sets `enabled = isEditing` to lazy-load tags only when the admin opens edit mode.

### Admin Role Gating Pattern

- **Context**: Requirement 3.1–3.2 restrict tag editing to admin users.
- **Sources Consulted**: `src/hooks/useRole.ts`, `src/components/DocumentList.tsx`, `src/pages/DocumentsPage.tsx`.
- **Findings**:
  - `useRole()` returns `{ isAdmin: boolean, isUser: boolean, role }` sourced from Zustand `authStore`.
  - Pattern throughout codebase: `const { isAdmin } = useRole()` → conditional render `{isAdmin && <EditControl />}`.
- **Implications**: No deviation from existing admin gating pattern.

### Toast Notification Library

- **Context**: Requirement 4.4 requires a success notification after tag save.
- **Sources Consulted**: `src/components/DocumentList.tsx`, `src/pages/DocumentsPage.tsx`, `src/main.tsx`.
- **Findings**:
  - `sonner` is already installed and `<Toaster />` is mounted in `main.tsx`.
  - Usage: `import { toast } from 'sonner'` → `toast.success('...')` or `toast.error('...')`.
- **Implications**: No new dependency; call `toast.success('Tags saved.')` on successful PATCH response.

### DocumentRecord Type — Missing tags Field

- **Context**: Requirement 1.1 requires `DocumentRecord` to carry `tags?: string[]`.
- **Sources Consulted**: `src/types/index.ts`.
- **Findings**:
  - Current `DocumentRecord` has `doc_id, filename, format, storage_path, ingested_at, chunk_count` — no `tags` field.
  - Server-side `DocumentRecord` includes `tags: list[str]` per server spec; the field is therefore already returned by `GET /v1/documents/{docId}` but silently ignored by the client.
- **Implications**: Adding `tags?: string[]` to the TypeScript interface is sufficient; no API contract change needed.

---

## Architecture Pattern Evaluation

| Option | Description | Strengths | Risks / Limitations | Notes |
|--------|-------------|-----------|---------------------|-------|
| Inline tags state in `DocumentViewerContent` | Add editing state directly inside existing component | Minimal files changed | Grows component size; harder to isolate unit tests | Rejected — violates single responsibility |
| New `DocumentTagsSection` sub-component | Encapsulates all tag display + editing logic; receives `docId` prop | Clean boundary; independently testable; matches existing pattern of sub-components in `document-viewer/` directory | One extra file | **Selected** |
| Zustand store slice for tags | Add tag state to `documentViewerStore` | Global access | Overkill for local UI-only state; editing state has no need to be shared | Rejected |

---

## Design Decisions

### Decision: Body-less `patch<T>` on `apiClient`

- **Context**: PATCH endpoint accepts tags via query params, not JSON body.
- **Alternatives Considered**:
  1. Use `post` with method override header — non-standard, would not work with server
  2. Use `fetch` directly in `documentsAPI.updateTags` — bypasses auth and error handling in `apiClient`
  3. Add `patch<T>(path: string): Promise<T>` to `apiClient` — consistent with existing pattern
- **Selected Approach**: Option 3 — `apiClient.patch<T>(path)` delegates to `request<T>(path, { method: 'PATCH' })`.
- **Rationale**: Maintains single auth-header injection point; identical error parsing (403, 404 surfaced as typed `ApiError`); zero duplication.
- **Trade-offs**: Tiny surface addition; no downside given pattern consistency.
- **Follow-up**: Verify server accepts PATCH with empty body (no `Content-Type` header) when tags list is empty.

### Decision: Lazy Tag Metadata Fetch in `DocumentTagsSection`

- **Context**: Requirement 2.4 fetches `documentsAPI.get(docId)` on each `activeDocId` change; Requirement 2.5 silently suppresses failures.
- **Alternatives Considered**:
  1. Fetch in `DocumentViewerContent` and pass `currentTags` as prop — couples parent to child state
  2. Fetch inside `DocumentTagsSection` itself on `docId` prop change — self-contained, follows React data-fetching colocation
- **Selected Approach**: Option 2 — `DocumentTagsSection` owns a local `useEffect` keyed on `docId` to fetch metadata.
- **Rationale**: Colocation of data and UI; parent component stays unchanged except for the insertion of `<DocumentTagsSection docId={activeDocId} />`.
- **Trade-offs**: Two concurrent fetches occur (content + metadata) on document open — both are independent and low-cost.
- **Follow-up**: Confirm `documentsAPI.get` is not rate-limited or expensive; if so, consider caching in a future iteration.

### Decision: Available Tags Loaded Only on Edit Mode Entry

- **Context**: Requirement 5.1 loads available tags via `useAvailableTags` when admin enters edit mode.
- **Selected Approach**: Pass `enabled = isEditing` to `useAvailableTags` so the `GET /documents/tags` call is deferred until the admin clicks Edit.
- **Rationale**: Avoids unnecessary network request for users who open the viewer but never edit tags.

---

## Risks & Mitigations

- **Stale tags after external update**: Another admin could update tags on a different client while this viewer is open. The displayed tags reflect state at document open time. Mitigation: on Save success, tags are refreshed from the server response; no polling added (acceptable for low-concurrency admin scenario).
- **Empty tags PATCH**: Sending `PATCH /documents/{docId}` with no `tags` query params removes all tags. UI must clearly communicate this is intentional when all badges are removed before saving. Mitigation: show "No tags" placeholder in the combobox trigger to make empty state obvious.
- **`documentsAPI.get` exposes more fields than needed**: The full `DocumentRecord` is fetched just to extract `tags`. This is acceptable given the field is already returned; no second-guessing the API design until caching is warranted.

---

## References

- Server-side spec design (rag-graph-server): `/Users/ee709309/Documents/workspaces/rag-graph-server/.kiro/specs/document-tags-update/design.md`
- `TagsComboboxProps` interface: `src/components/TagsCombobox.tsx:15–22`
- `useAvailableTags` hook: `src/hooks/useAvailableTags.ts`
- `apiClient` patterns: `src/api/apiClient.ts`
- sonner toast usage: `src/components/DocumentList.tsx`
