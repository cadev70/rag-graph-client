# Design Document: delete-document

## Overview

**Purpose**: This feature delivers two complementary capabilities to the document viewer panel: (1) an admin-only delete action that allows administrators to remove the currently-viewed document without leaving the viewer; and (2) a graceful, informative error state when a user opens a file link pointing to a document that no longer exists.

**Users**: Admin users gain a contextual delete workflow. All users (admin and non-admin) benefit from the improved 404 error experience when clicking stale source citations.

**Impact**: Adds one new sub-component (`DocumentDeleteButton`) to the document viewer; modifies `DocumentViewerContent` to render that component and to display 404-specific messaging. No store, API client, or routing changes are required.

### Goals

- Expose `documentsAPI.delete()` from within the viewer panel, gated to admin users.
- Enforce a confirmation step before irreversible deletion.
- Close the viewer and display a success toast on deletion; keep it open with an error toast on failure.
- Replace the generic fetch-error state with a 404-specific inline message (and an admin hint) when document content is not found.
- Suppress all action buttons (download, delete) when the document cannot be loaded.

### Non-Goals

- Bulk deletion from the viewer.
- Deleting documents from the chat message list or source citation list (only from within the viewer panel).
- Changes to the `DocumentList` admin view's existing delete flow.
- Backend changes — `DELETE /documents/{docId}` already enforces authorization.

---

## Architecture

### Existing Architecture Analysis

`DocumentViewerPanel` is composed of:
- `DocumentViewerPanel` (gate component — renders nothing if `!isOpen || !activeDocId`)
- `DocumentViewerContent` (implementation — renders `header`, `tagsSection`, `body`)
  - `header`: icon toolbar (Download, Expand/Collapse, Close)
  - `tagsSection`: `DocumentTagsSection` sub-component
  - `body`: conditional render by `PanelStatus` (`idle | loading | ready | error`)

The existing `PanelStatus` type and `errorStatus: number | null` state already distinguish 404 content-fetch failures from other errors. The `isAdmin` gate via `useRole()` is already the established pattern (`DocumentTagsSection`). The `documentsAPI.delete()` method and `documentViewerStore.closeDocument()` are both available without modification.

### Architecture Pattern & Boundary Map

```mermaid
graph TB
    subgraph DocumentViewer
        DVP[DocumentViewerPanel]
        DVC[DocumentViewerContent]
        DTS[DocumentTagsSection]
        DDB[DocumentDeleteButton]
    end

    subgraph Stores
        DVS[documentViewerStore]
    end

    subgraph API
        DAPI[documentsAPI]
    end

    subgraph Hooks
        UR[useRole]
    end

    DVP --> DVC
    DVC --> DTS
    DVC --> DDB
    DVC --> UR
    DDB --> UR
    DDB --> DAPI
    DDB --> DVS
```

**Architecture Integration**:
- Selected pattern: Component extension — new sibling sub-component alongside `DocumentTagsSection`
- Domain boundary: `DocumentDeleteButton` owns delete dialog state; `DocumentViewerContent` owns panel layout and 404 messaging
- Existing patterns preserved: `useRole()` admin gate, `isApiError()` error parsing, Radix UI Dialog for confirmations, Sonner toast for feedback
- New component rationale: Self-contained dialog state and async API call warrant extraction; consistent with `DocumentTagsSection` precedent

### Technology Stack

| Layer | Choice / Version | Role in Feature | Notes |
|-------|-----------------|-----------------|-------|
| UI Components | Radix UI Dialog (existing) | Confirmation dialog | Same Dialog primitives used in DocumentList |
| Icons | Lucide React (existing) | Trash2 icon for delete button | No new icons package |
| Toast | Sonner (existing) | Success / error feedback | `toast.success`, `toast.error` |
| State | Zustand `documentViewerStore` (existing) | Close viewer on success | `closeDocument()` via store singleton |
| API | `documentsAPI.delete()` (existing) | DELETE /documents/{docId} | No new API methods |
| Auth | `useRole()` hook (existing) | Admin gate | `isAdmin` boolean |

---

## System Flows

### Delete Document Flow

```mermaid
sequenceDiagram
    participant U as User (Admin)
    participant DDB as DocumentDeleteButton
    participant API as documentsAPI
    participant Store as documentViewerStore

    U->>DDB: Click delete button
    DDB->>DDB: Open confirmation dialog
    U->>DDB: Click "Delete"
    DDB->>DDB: Set isDeleting=true, disable button
    DDB->>API: delete(docId)
    alt Success
        API-->>DDB: void (200)
        DDB->>Store: closeDocument()
        DDB->>U: toast.success("Document deleted.")
    else Server error (5xx)
        API-->>DDB: ApiError (5xx)
        DDB->>DDB: Set isDeleting=false, re-enable button
        DDB->>U: toast.error("Failed to delete document.")
    else Forbidden (403)
        API-->>DDB: ApiError (403)
        DDB->>DDB: Set isDeleting=false, re-enable button
        DDB->>U: toast.error("You do not have permission to delete this document.")
    else Not Found (404) — already deleted
        API-->>DDB: ApiError (404)
        DDB->>Store: closeDocument()
        DDB->>U: toast.success("Document deleted.")
    end
```

### Content Fetch 404 Flow

```mermaid
sequenceDiagram
    participant U as User
    participant DVC as DocumentViewerContent
    participant VAPI as documentViewerAPI

    U->>DVC: Open document link
    DVC->>VAPI: getContent(docId, filename)
    VAPI-->>DVC: ApiError (404)
    DVC->>DVC: status=error, errorStatus=404
    DVC->>U: Show 404-specific inline error (+ admin hint if isAdmin)
    Note over DVC: No Retry button, no Download button, no Delete button
```

---

## Requirements Traceability

| Requirement | Summary | Components | Interfaces | Flows |
|-------------|---------|------------|------------|-------|
| 1.1 | Delete button for admin when document loaded | DocumentDeleteButton, DocumentViewerContent | `DocumentDeleteButtonProps` | — |
| 1.2 | No delete button for non-admin | DocumentDeleteButton | `useRole().isAdmin` | — |
| 1.3 | Delete button only when `status === 'ready'` | DocumentViewerContent | `PanelStatus` | — |
| 2.1 | Confirmation dialog on click | DocumentDeleteButton | Radix Dialog | Delete flow |
| 2.2 | Filename shown in dialog | DocumentDeleteButton | `filename` prop | — |
| 2.3 | Cancel closes dialog, no action | DocumentDeleteButton | dialog `onOpenChange` | — |
| 2.4 | Confirm triggers delete API call | DocumentDeleteButton | `documentsAPI.delete` | Delete flow |
| 2.5 | Delete button disabled during in-flight call | DocumentDeleteButton | `isDeleting` state | — |
| 3.1 | Viewer closes on success | DocumentDeleteButton | `closeDocument()` | Delete flow |
| 3.2 | Success toast on deletion | DocumentDeleteButton | `toast.success` | — |
| 3.3 | Viewer state reset on success | documentViewerStore | `closeDocument()` | — |
| 4.1 | Error toast on 5xx | DocumentDeleteButton | `toast.error` | Delete flow |
| 4.2 | Permission error message on 403 | DocumentDeleteButton | `isApiError`, status check | Delete flow |
| 4.3 | Viewer stays open on error | DocumentDeleteButton | no `closeDocument()` on error | — |
| 4.4 | Delete button re-enabled on error | DocumentDeleteButton | `isDeleting=false` | — |
| 5.1 | UI gated by `isAdmin` | DocumentDeleteButton | `useRole()` | — |
| 5.2 | Backend 403 handled gracefully | DocumentDeleteButton | error handler | Delete flow |
| 5.3 | No delete UI for unauthenticated | DocumentDeleteButton | `useRole()` returns `isAdmin=false` | — |
| 6.1 | 404-specific inline error message | DocumentViewerContent | `errorStatus === 404` branch | 404 flow |
| 6.2 | No indefinite spinner on 404 | DocumentViewerContent | existing `status` state machine | — |
| 6.3 | Close button always accessible | DocumentViewerContent | header always rendered | — |
| 6.4 | Admin hint on 404 | DocumentViewerContent | `useRole().isAdmin` | 404 flow |
| 6.5 | Download and delete suppressed on 404 | DocumentViewerContent, DocumentDeleteButton | `status !== 'ready'` gate | — |

---

## Components and Interfaces

### Summary

| Component | Domain/Layer | Intent | Req Coverage | Key Dependencies | Contracts |
|-----------|-------------|--------|--------------|-----------------|-----------|
| `DocumentDeleteButton` | UI / document-viewer | Admin delete button + confirmation dialog + API call | 1.1–1.3, 2.1–2.5, 3.1–3.3, 4.1–4.4, 5.1–5.3 | `documentsAPI` (P0), `documentViewerStore` (P0), `useRole` (P0), Radix Dialog (P0) | State, Service |
| `DocumentViewerContent` | UI / viewer layout | Mounts `DocumentDeleteButton` in header; renders 404-specific error body | 1.3, 6.1–6.5 | `DocumentDeleteButton` (P0), `useRole` (P1) | State |

---

### UI / document-viewer

#### DocumentDeleteButton

| Field | Detail |
|-------|--------|
| Intent | Renders an admin-only Trash2 icon button; manages confirmation dialog and delete API call lifecycle |
| Requirements | 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4, 5.1, 5.2, 5.3, 6.5 |

**Responsibilities & Constraints**
- Renders nothing when `useRole().isAdmin` is `false`.
- Owns `confirmOpen: boolean` and `isDeleting: boolean` UI state — does not lift state to parent.
- Calls `closeDocument()` via the Zustand store singleton on success; never requires a callback prop.
- Treats a 404 response from `documentsAPI.delete()` as a soft success (document already gone).

**Dependencies**
- Inbound: `DocumentViewerContent` — mounts this component in the header toolbar (P0)
- Outbound: `documentsAPI.delete(docId)` — issues the DELETE request (P0)
- Outbound: `useDocumentViewerStore.getState().closeDocument()` — resets viewer state (P0)
- External: `useRole()` — admin gate (P0)
- External: Radix UI Dialog — confirmation modal (P0)
- External: Sonner `toast` — user feedback (P1)

**Contracts**: State [x] / Service [x]

##### Props Interface

```typescript
interface DocumentDeleteButtonProps {
  docId: string
  filename: string
}
```

##### State Model

```typescript
type DeleteDialogStatus = 'closed' | 'confirming' | 'deleting'
// 'closed'     — button visible, dialog not rendered
// 'confirming' — dialog open, awaiting user choice
// 'deleting'   — dialog open, API call in-flight, confirm button disabled
```

- A single `status: DeleteDialogStatus` field drives all UI state; using a union makes invalid states (e.g. in-flight with dialog hidden) unrepresentable.
- No persistence; state resets when the component unmounts (viewer closes).

##### Service Interface (delete handler)

```typescript
async function handleDelete(docId: string): Promise<void>
// Preconditions:  isDeleting === false
// Postconditions: on success → closeDocument() called, toast.success shown
//                 on 404    → treated as success (same as above)
//                 on error  → isDeleting=false, toast.error shown, dialog remains open
// Invariants:     isDeleting set to true before API call, false after any outcome
```

**Error Resolution**

| Status | Response |
|--------|----------|
| 200 / void | `closeDocument()` + `toast.success("Document deleted.")` |
| 404 | Same as 200 (already deleted) |
| 403 | `toast.error("You do not have permission to delete this document.")` |
| 5xx / network | `toast.error("Failed to delete document. Please try again.")` |

**Implementation Notes**
- Mount location: inside the `header` toolbar of `DocumentViewerContent`, between the Download button and the Expand/Collapse button.
- Gating: `DocumentViewerContent` must render `DocumentDeleteButton` only when `status === 'ready'` — satisfying requirements 1.3 and 6.5 (hidden, not merely disabled, during error/loading/idle states).
- Risk: If `closeDocument()` throws (it is synchronous and non-throwing by design), the toast still fires. No additional guard needed.

---

#### DocumentViewerContent (modified)

| Field | Detail |
|-------|--------|
| Intent | Existing component — extended to mount `DocumentDeleteButton` in the header and to show a 404-specific error body with optional admin hint |
| Requirements | 1.3, 6.1, 6.2, 6.3, 6.4, 6.5 |

**Responsibilities & Constraints**
- Adds `useRole()` call to obtain `isAdmin` for the 404 error hint.
- Conditionally renders `<DocumentDeleteButton>` in the header only when `status === 'ready'`.
- Extends the `status === 'error'` render branch to distinguish `errorStatus === 404` with specific messaging.
- The header (containing the Close button) is always rendered regardless of `status`, satisfying requirement 6.3.

**Dependencies**
- Inbound: `DocumentViewerPanel` — mounts this component (unchanged)
- Outbound: `DocumentDeleteButton` — new child in header (P0)
- External: `useRole()` — new hook consumption for 404 hint (P1)

**Contracts**: State [x]

##### 404 Error Body Branches

```typescript
// Pseudocode — not implementation
if (status === 'error') {
  if (errorStatus === 404) {
    message = "This document no longer exists."
    adminHint = isAdmin ? "It may have been deleted by another administrator." : null
    // No Retry button (already suppressed)
  } else {
    message = error  // existing generic message
    // Retry button rendered (existing)
  }
}
```

**Implementation Notes**
- `useRole()` is already imported by sub-components; adding it to `DocumentViewerContent` does not introduce a new dependency on the module graph.
- The Download button must be conditionally rendered (not just disabled) when `errorStatus === 404` to satisfy requirement 6.5. Change the existing `disabled={status !== 'ready'}` approach to a conditional render: render the Download button only when `status === 'ready'`. `DocumentDeleteButton` is already gated by `status === 'ready'` in the parent, so it is naturally hidden during error states.
- Both the header Close button and the Expand/Collapse button must remain rendered at all times regardless of `errorStatus`.

---

## Error Handling

### Error Strategy

This feature follows the project's established pattern: API errors are parsed via `isApiError()`, user-visible feedback is delivered via Sonner toasts, and the UI remains interactive (re-enabled buttons) after recoverable errors.

### Error Categories and Responses

**Delete API Errors**

| Category | Status | UI Response |
|----------|--------|-------------|
| Success | 200 | Close viewer, `toast.success` |
| Already deleted | 404 | Treat as success — close viewer, `toast.success` |
| Forbidden | 403 | `toast.error` with permission message, dialog stays open |
| Server error | 5xx | `toast.error` with retry suggestion, dialog stays open |
| Network failure | — | `toast.error` with retry suggestion, dialog stays open |

**Content Fetch Errors (404 handling)**

| Category | Status | UI Response |
|----------|--------|-------------|
| Not found | 404 | Inline: "This document no longer exists." + admin hint if `isAdmin`. No Retry button. Download and Delete buttons are **hidden** (not rendered). |
| Other errors | 4xx/5xx | Existing generic inline error + Retry button (unchanged). |

### Monitoring

No new monitoring instrumentation is required. Existing `apiClient` error logging captures failed DELETE requests. 404 content-fetch events are already logged by the existing error handler.

---

## Testing Strategy

### Unit Tests

- `DocumentDeleteButton` — renders nothing for non-admin users
- `DocumentDeleteButton` — opens dialog on button click
- `DocumentDeleteButton` — disables confirm button while `isDeleting === true`
- `DocumentDeleteButton` — calls `closeDocument()` and shows success toast on API success
- `DocumentDeleteButton` — calls `closeDocument()` and shows success toast when API returns 404 (already-deleted path)
- `DocumentDeleteButton` — shows error toast and re-enables button on API 403
- `DocumentDeleteButton` — shows error toast and re-enables button on API 5xx

### Integration Tests

- Admin user: opens viewer → clicks delete → confirms → viewer closes → document removed from list
- Admin user: delete API returns 5xx → viewer stays open, error toast shown, dialog re-enabled
- Non-admin user: opens viewer → no delete button rendered
- Any user: clicks stale source link (404) → viewer shows "document no longer exists" message, no action buttons
- Admin user: clicks stale source link (404) → sees admin-specific hint in error message

### E2E / UI Tests

- Happy path: admin deletes document from viewer; document no longer appears in document list
- 404 path: manually remove a document from the backend; user clicks its citation link → graceful 404 error state shown

---

## Security Considerations

- The delete button is gated by `useRole().isAdmin` on the client, providing UX-level protection. The backend `DELETE /documents/{docId}` endpoint enforces authorization independently — a non-admin token will receive a 403 regardless of client state.
- The 403 response from the delete API is handled with a user-visible error message rather than silently swallowed, ensuring admins are informed if their session role changes mid-session.
- No sensitive data (tokens, internal paths) is exposed in error messages surfaced to the user.
