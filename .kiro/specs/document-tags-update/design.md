# Design Document — document-tags-update

## Overview

This feature extends the document viewer panel to allow admin users to view and update document tags in-place. Currently `DocumentViewerPanel` renders only document content with download/expand/close controls; there is no visibility into which tags a document carries and no way to change them without re-uploading.

**Purpose**: Deliver tag visibility to all users and tag editing capability to admins directly within the viewer panel, by wiring the existing `PATCH /v1/documents/{doc_id}` server endpoint to a new `DocumentTagsSection` sub-component.

**Users**: All authenticated users gain read-only tag display. Admin users additionally gain an inline edit flow using the existing `TagsCombobox` and `useAvailableTags` patterns already present in `MessageInput`.

**Impact**: Three existing files are extended (`types/index.ts`, `api/apiClient.ts`, `api/documentsAPI.ts`) and one new sub-component is introduced (`document-viewer/DocumentTagsSection.tsx`). The existing `DocumentViewerPanel` layout receives a single insertion point between header and body.

### Goals

- Surface document tags as read-only badges for all authenticated users.
- Allow admins to edit tags without re-uploading or navigating away.
- Reuse `TagsCombobox`, `useAvailableTags`, `useRole`, and `sonner` toast — zero new dependencies.
- Leave all existing header controls and content rendering unchanged.

### Non-Goals

- Tag editing for non-admin users.
- Bulk tag updates across multiple documents.
- Real-time synchronisation with concurrent admin edits.
- Caching or deduplication of `documentsAPI.get` calls across components.

---

## Requirements Traceability

| Requirement | Summary | Components | Interfaces | Flows |
|-------------|---------|------------|------------|-------|
| 1.1 | Extend `DocumentRecord` with `tags?: string[]` | `TypeDefinitions` | `DocumentRecord` | — |
| 1.2 | `documentsAPI.get` exposes `tags` | `DocumentsAPIClient` | `documentsAPI.get` | — |
| 1.3 | `documentsAPI.updateTags` sends PATCH with query params | `DocumentsAPIClient` | `documentsAPI.updateTags` | Tag Update Flow |
| 1.4–1.5 | 404 / 403 surfaced as typed `ApiError` | `APIClient` | `apiClient.patch` | Tag Update Flow |
| 1.6 | `TagUpdateResponse` type | `TypeDefinitions` | `TagUpdateResponse` | — |
| 2.1–2.5 | Tag display in viewer panel | `DocumentTagsSection` | `DocumentTagsSectionProps` | Tag Fetch Flow |
| 3.1–3.6 | Admin-only tag editing UI | `DocumentTagsSection` | `useRole`, `TagsCombobox` | — |
| 4.1–4.6 | Tag update submission with feedback | `DocumentTagsSection` | `documentsAPI.updateTags` | Tag Update Flow |
| 5.1–5.4 | Available tags population | `DocumentTagsSection` | `useAvailableTags` | — |
| 6.1–6.4 | Layout integration | `DocumentViewerPanel` | — | — |

---

## Architecture

### Existing Architecture Analysis

`DocumentViewerPanel` is a two-component module: the exported `DocumentViewerPanel` guards visibility, and the internal `DocumentViewerContent` renders the header, body, and mobile/desktop layout split. Sub-components live in `src/components/document-viewer/`. The viewer is driven by `useDocumentViewerStore` (Zustand) and fetches content via `documentViewerAPI.getContent`. All API calls go through `apiClient` which injects auth headers and parses errors uniformly.

### Architecture Pattern & Boundary Map

```mermaid
graph TB
    subgraph UI
        DVP[DocumentViewerPanel]
        DVC[DocumentViewerContent]
        DTS[DocumentTagsSection]
        TC[TagsCombobox]
    end

    subgraph Hooks
        UAT[useAvailableTags]
        UR[useRole]
    end

    subgraph API
        DAPI[documentsAPI]
        AC[apiClient]
    end

    subgraph Types
        DR[DocumentRecord]
        TUR[TagUpdateResponse]
    end

    DVP --> DVC
    DVC --> DTS
    DTS --> TC
    DTS --> UAT
    DTS --> UR
    DTS --> DAPI
    DAPI --> AC
    DAPI --> DR
    DAPI --> TUR
```

**Key decisions**:
- `DocumentTagsSection` is a new sub-component (not state inlined into `DocumentViewerContent`) — follows the existing `document-viewer/` sub-component pattern and keeps the parent unchanged except for one insertion point.
- `apiClient.patch<T>` is a body-less PATCH delegating to the internal `request` helper — consistent with `apiClient.delete`; tags are encoded as query parameters by the caller.
- Tag metadata (`documentsAPI.get`) is fetched inside `DocumentTagsSection` keyed on `docId`, keeping fetch colocation and allowing silent suppression without affecting the content fetch path.

### Technology Stack

| Layer | Choice / Version | Role in Feature | Notes |
|-------|-----------------|-----------------|-------|
| UI components | React (existing) + shadcn/ui `Badge`, `Button` | Read-only tag display and action buttons | No new UI library |
| Tag combobox | `TagsCombobox` (existing) | Edit-mode tag selection | Props interface unchanged |
| State management | React local state (`useState`) | Edit mode, save status, current tags | No Zustand extension needed |
| API client | `apiClient` (existing) + new `patch<T>` method | PATCH /v1/documents/{docId} | One method added |
| Toast notifications | `sonner` (existing) | Success feedback on save | `toast.success` / `toast.error` |
| Auth / role | `useRole` hook (existing) | Admin gate | No change |

---

## System Flows

### Tag Fetch Flow (on document open)

```mermaid
sequenceDiagram
    participant Store as documentViewerStore
    participant DTS as DocumentTagsSection
    participant API as documentsAPI

    Store->>DTS: activeDocId changes
    DTS->>API: get(docId)
    alt success
        API-->>DTS: DocumentRecord with tags
        DTS->>DTS: set currentTags, metaStatus=ready
    else failure
        API-->>DTS: ApiError
        DTS->>DTS: set metaStatus=error (tags section suppressed)
    end
```

### Tag Update Flow (admin saves)

```mermaid
sequenceDiagram
    participant Admin as Admin User
    participant DTS as DocumentTagsSection
    participant API as documentsAPI
    participant Toast as sonner

    Admin->>DTS: click Save
    DTS->>DTS: saveStatus=saving, disable buttons
    DTS->>API: updateTags(docId, editingTags)
    alt success
        API-->>DTS: TagUpdateResponse
        DTS->>DTS: currentTags=response.tags, isEditing=false, saveStatus=idle
        DTS->>Toast: toast.success("Tags saved.")
    else 403
        API-->>DTS: ApiError status=403
        DTS->>DTS: saveStatus=error, saveError="Permission denied.", re-enable buttons
    else other error
        API-->>DTS: ApiError
        DTS->>DTS: saveStatus=error, saveError=err.detail, re-enable buttons
    end
```

---

## Components and Interfaces

### Summary Table

| Component | Layer | Intent | Req Coverage | Key Dependencies | Contracts |
|-----------|-------|--------|--------------|------------------|-----------|
| `TypeDefinitions` | Types | Add `tags?` to `DocumentRecord`; add `TagUpdateResponse` | 1.1, 1.6 | — | State |
| `APIClient` | API | Add `patch<T>` method | 1.4, 1.5 | `request` helper (internal) | Service |
| `DocumentsAPIClient` | API | Add `updateTags`; `get` returns tags | 1.2, 1.3 | `apiClient` | Service, API |
| `DocumentTagsSection` | UI | Tag display + admin edit flow | 2.1–2.5, 3.1–3.6, 4.1–4.6, 5.1–5.4, 6.1–6.3 | `documentsAPI`, `useRole`, `useAvailableTags`, `TagsCombobox` | State |
| `DocumentViewerPanel` | UI | Insert `DocumentTagsSection` between header and body | 6.1, 6.2, 6.4 | `DocumentTagsSection` | — |

---

### Types Layer

#### TypeDefinitions

| Field | Detail |
|-------|--------|
| Intent | Extend existing types and add `TagUpdateResponse` to fully type the tags API surface |
| Requirements | 1.1, 1.6 |

**Contracts**: State [x]

##### State Management

```typescript
// src/types/index.ts

// Extend existing DocumentRecord
export interface DocumentRecord {
  doc_id: string
  filename: string
  format: string
  storage_path: string
  ingested_at: string
  chunk_count: number
  tags?: string[]          // added: may be absent on legacy records
}

// New type for PATCH /v1/documents/{docId} response
export interface TagUpdateResponse {
  doc_id: string
  filename: string
  tags: string[]
}
```

- Preconditions: `tags` is optional (`string[] | undefined`) so existing callers that destructure `DocumentRecord` without `tags` compile without change.
- Invariants: `TagUpdateResponse.tags` is always a fully normalised list (server guarantees deduplication and whitespace-stripping).

---

### API Layer

#### APIClient

| Field | Detail |
|-------|--------|
| Intent | Expose a body-less PATCH method consistent with existing `apiClient` conventions |
| Requirements | 1.4, 1.5 |

**Dependencies**
- Inbound: `DocumentsAPIClient` — calls `apiClient.patch` (P0)
- Internal: `request<T>` helper — auth header injection and uniform error parsing (P0)

**Contracts**: Service [x]

##### Service Interface

```typescript
// Addition to src/api/apiClient.ts
export const apiClient = {
  // ... existing methods ...
  patch<T>(path: string): Promise<T>
}
```

- Preconditions: `path` includes any required query parameters (built by the caller).
- Postconditions: On non-2xx response, throws a typed `ApiError`; 401 triggers `handle401()`.
- Invariants: No request body is sent; `Content-Type` header is omitted.

**Implementation Notes**
- Integration: Delegates to `request<T>(path, { method: 'PATCH' })` — identical to `delete` except for the HTTP verb.
- Risks: Server must accept PATCH with no body; confirmed by server-side spec (tags arrive via query params only).

---

#### DocumentsAPIClient

| Field | Detail |
|-------|--------|
| Intent | Add `updateTags` method and ensure `get` response carries `tags` via updated `DocumentRecord` type |
| Requirements | 1.2, 1.3 |

**Dependencies**
- Inbound: `DocumentTagsSection` — calls `get` and `updateTags` (P0)
- Outbound: `apiClient.get`, `apiClient.patch` (P0)
- External: `PATCH /v1/documents/{docId}?tags=…` server endpoint (P0)

**Contracts**: Service [x], API [x]

##### Service Interface

```typescript
// Addition to src/api/documentsAPI.ts
export const documentsAPI = {
  // ... existing methods ...
  updateTags(docId: string, tags: string[]): Promise<TagUpdateResponse>
}
```

- Preconditions: `docId` is a non-empty string; `tags` may be an empty array (removes all tags).
- Postconditions: Returns `TagUpdateResponse` on success; throws `ApiError` with `status: 403` or `status: 404` on respective server errors.
- Invariants: Tags are encoded as repeated `tags` query parameters via `URLSearchParams`.

##### API Contract

| Method | Endpoint | Request | Response | Errors |
|--------|----------|---------|----------|--------|
| PATCH | `/v1/documents/{docId}?tags=a&tags=b` | No body; tags in query string | `TagUpdateResponse` | 401, 403, 404 |

**Implementation Notes**
- Integration: `const params = new URLSearchParams(); tags.forEach(t => params.append('tags', t)); return apiClient.patch<TagUpdateResponse>(\`/documents/${docId}?${params.toString()}\`)`
- Validation: Empty array → zero `tags` params → server replaces tags with empty list (fully documented server behaviour).
- Risks: None beyond standard network failure, handled by `apiClient`.

---

### UI Layer

#### DocumentTagsSection

| Field | Detail |
|-------|--------|
| Intent | Self-contained sub-component managing tag display and admin edit flow within the document viewer panel |
| Requirements | 2.1–2.5, 3.1–3.6, 4.1–4.6, 5.1–5.4, 6.1–6.3 |

**Dependencies**
- Inbound: `DocumentViewerContent` — provides `docId` prop (P0)
- Outbound: `documentsAPI.get` — fetch current tags on mount/docId change (P0)
- Outbound: `documentsAPI.updateTags` — persist tag changes on Save (P0)
- Outbound: `useRole` — determine admin gating (P0)
- Outbound: `useAvailableTags` — populate combobox suggestions (P1)
- Outbound: `TagsCombobox` — edit-mode tag selection UI (P1)
- External: `sonner` `toast` — success/error notification (P1)

**Contracts**: State [x]

##### State Management

```typescript
// src/components/document-viewer/DocumentTagsSection.tsx

interface DocumentTagsSectionProps {
  docId: string
}

// Internal state shape (not exported)
type MetaStatus = 'loading' | 'ready' | 'error'
type SaveStatus = 'idle' | 'saving' | 'error'

// Component-local state:
// currentTags: string[]      — authoritative tags from last server response
// editingTags: string[]      — working copy while isEditing === true
// isEditing: boolean         — toggles read-only / edit mode
// metaStatus: MetaStatus     — tracks documentsAPI.get lifecycle
// saveStatus: SaveStatus     — tracks updateTags lifecycle
// saveError: string | null   — inline error message when saveStatus === 'error'
```

- State model: All state is local to `DocumentTagsSection`; no Zustand store extension.
- Persistence: `currentTags` is refreshed from `TagUpdateResponse.tags` on successful save, ensuring the view reflects server state.
- Concurrency: A new `activeDocId` resets all local state (via `useEffect` dependency on `docId`) — prevents stale edit state when switching documents.

**Implementation Notes**
- Integration:
  - `useEffect` keyed on `docId` fetches `documentsAPI.get(docId)`, sets `currentTags` and `metaStatus`; on error, sets `metaStatus = 'error'` (tags section hidden per 2.5).
  - `useAvailableTags(isEditing)` is called unconditionally but only fetches on first edit-mode entry.
  - On Cancel, `editingTags` is reset to `currentTags` and `isEditing` is set to `false`.
  - On Save success, `currentTags` is set to `response.tags`, `isEditing` is set to `false`, and `toast.success('Tags saved.')` is called.
  - On Save error with `err.status === 403`, `saveError` is set to `'You do not have permission to update tags.'`; otherwise `saveError = err.detail`.
- Validation: Tags passed to `updateTags` are already normalised by `TagsCombobox` (trim, deduplicate); no additional client-side normalisation required.
- Risks: If `documentsAPI.get` is slow, the tags section renders nothing until `metaStatus` transitions from `loading` to `ready` — acceptable per requirement 2.3.

#### DocumentViewerPanel (modification)

| Field | Detail |
|-------|--------|
| Intent | Insert `DocumentTagsSection` between the existing header and body in `DocumentViewerContent` |
| Requirements | 6.1, 6.2, 6.4 |

**Implementation Notes**
- `DocumentViewerContent` receives no new props; it reads `activeDocId` from `useDocumentViewerStore` and passes it to `<DocumentTagsSection docId={activeDocId} />`.
- The section is rendered regardless of `status` (loading/ready/error) so tag display is independent of content loading.
- Mobile layout: `DocumentTagsSection` renders in the same vertical stack naturally; no layout change required (per 6.3).
- No existing header controls (`Download`, `Expand`, `Close`) are touched.

---

## Data Models

### Domain Model

No new aggregate roots or domain events. `tags` is a value object on the `Document` aggregate — an ordered-set of normalised strings. Ordering is determined by the server; the client treats the array as opaque and renders it as-received.

### Data Contracts & Integration

**API Data Transfer**

`PATCH /v1/documents/{docId}` request:
- No body; tags encoded as repeated query parameters: `?tags=finance&tags=q1-2026`
- Empty tag list: no `tags` params (removes all tags on the server side)

`TagUpdateResponse` (JSON):
```
{
  "doc_id": "string",
  "filename": "string",
  "tags": ["string"]
}
```

`DocumentRecord` (JSON — `GET /v1/documents/{docId}`):
```
{
  "doc_id": "string",
  "filename": "string",
  "format": "string",
  "storage_path": "string",
  "ingested_at": "string",
  "chunk_count": number,
  "tags": ["string"]    // may be absent on legacy records
}
```

---

## Error Handling

### Error Strategy

Tag errors are isolated from content rendering: a failure in `documentsAPI.get` hides the tags section without affecting the document content display. A failure in `updateTags` keeps the user in edit mode with an actionable inline message.

### Error Categories and Responses

| Scenario | Source | UI Behaviour |
|----------|--------|--------------|
| `documentsAPI.get` fails (any status) | Tag fetch | `metaStatus = 'error'`; tags section not rendered; no toast |
| `updateTags` fails — 403 | PATCH | Inline error: "You do not have permission to update tags."; Save/Cancel re-enabled |
| `updateTags` fails — 404 | PATCH | Inline error: server `detail`; Save/Cancel re-enabled |
| `updateTags` fails — network / 5xx | PATCH | Inline error: server `detail` or fallback; Save/Cancel re-enabled |
| `updateTags` succeeds | PATCH | Exit edit mode; `currentTags` updated; `toast.success('Tags saved.')` |

### Monitoring

No dedicated monitoring beyond existing `apiClient` error propagation. Errors are surfaced in-UI; network failures are visible in browser DevTools.

---

## Testing Strategy

### Unit Tests

- `documentsAPI.updateTags`: verify correct URL construction for multiple tags, single tag, and empty array.
- `apiClient.patch`: verify HTTP method is PATCH and no body is sent.
- `DocumentTagsSection` — read-only mode: renders tag badges when `documentsAPI.get` resolves with tags; renders placeholder when tags array is empty; hides section when fetch fails.
- `DocumentTagsSection` — edit mode (admin): Edit button present for admin role; absent for user role; Cancel restores original tags without API call.
- `DocumentTagsSection` — save flow: Save calls `updateTags`; success exits edit mode and updates displayed tags; 403 shows permission error message; other errors show inline error.

### Integration Tests

- Full save round-trip: mock `documentsAPI.updateTags` resolving → assert combobox exits, badges reflect new tags, toast is shown.
- Error recovery: mock rejection → assert inline error visible, Save and Cancel buttons re-enabled.
- Document switch: open document A, enter edit mode, switch to document B → assert edit mode is exited and tags reload for document B.

---

## Security Considerations

- Tag editing UI is gated behind `useRole().isAdmin` — non-admin users see no edit control and cannot submit a PATCH request through the UI.
- `documentsAPI.updateTags` sends the JWT Bearer token via `apiClient` auth headers; the server enforces 403 for non-admin tokens as a second enforcement layer.
- Tag strings are rendered as text content inside `Badge` components — no `dangerouslySetInnerHTML` involved; XSS risk is negligible.
