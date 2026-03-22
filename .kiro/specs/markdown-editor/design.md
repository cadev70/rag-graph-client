# Design Document — Markdown Editor

## Overview

**Purpose**: This feature delivers inline markdown document editing to users of the RAG graph client, allowing them to modify document content without leaving the document viewer panel.

**Users**: Administrators will use this to correct, update, or augment markdown documents already ingested into the RAG knowledge base, directly from the chat or documents view.

**Impact**: Extends the existing `DocumentViewerPanel` read-only viewer with an edit mode that swaps the `MarkdownRenderer` for a text editor and adds Save/Cancel controls to the existing toolbar. The `PUT /documents/{docId}` API endpoint is already present; no backend changes are required.

### Goals
- Allow admins to edit and persist markdown document content from within the DocumentViewerPanel.
- Provide a live WYSIWYG preview so formatted output is visible as the user types.
- Prevent accidental data loss with dirty-state tracking and discard confirmation dialogs.
- Reuse all existing infrastructure (API, UI components, toast, dialog); one new dependency (`@mdxeditor/editor`) is added for the editor surface.

### Non-Goals
- Markdown formatting toolbar (toolbar plugins are available but excluded from current scope).
- Editing non-markdown formats (pdf, html, txt).
- Concurrent edit conflict detection or document versioning.
- Non-admin (regular user) edit access.

## Requirements Traceability

| Requirement | Summary | Components | Interfaces | Flows |
|-------------|---------|------------|------------|-------|
| 1.1 | Edit button shown for md documents | `DocumentViewerContent` header | `MarkdownEditorPanelProps` | Edit Mode Toggle |
| 1.2 | Edit button activates editor | `DocumentViewerContent`, `MarkdownEditorPanel` | `MarkdownEditorPanelProps` | Edit Mode Toggle |
| 1.3 | Toolbar shows Save/Cancel in edit mode | `DocumentViewerContent` header | — | Edit Mode Toggle |
| 1.4 | Edit button only for `format === 'md'` | `DocumentViewerContent` header | — | — |
| 1.5 | Edit button disabled while loading | `DocumentViewerContent` header | — | — |
| 2.1 | Editor fills content area | `MarkdownEditorPanel` | `MarkdownEditorPanelProps` | — |
| 2.2 | Editor pre-populated with fetched content | `DocumentViewerContent` state | — | Edit Mode Toggle |
| 2.3 | Keystroke reflected without delay | `MarkdownEditorPanel` (MDXEditor onChange) | `MarkdownEditorPanelProps.onChange` | — |
| 2.4 | Undo/redo via keyboard shortcuts | `MarkdownEditorPanel` (MDXEditor ProseMirror history) | — | — |
| 2.5 | Whitespace/special chars preserved | `MarkdownEditorPanel` (MDXEditor) | — | — |
| 2.6 | Live formatted preview while typing | `MarkdownEditorPanel` (MDXEditor WYSIWYG) | `MarkdownEditorPanelProps` | — |
| 3.1 | Save sends PUT with FormData | `DocumentViewerContent` save handler | `documentsAPI.update()` | Save Flow |
| 3.2 | Buttons disabled and spinner shown while saving | `DocumentViewerContent` state | — | Save Flow |
| 3.3 | Success returns to view mode | `DocumentViewerContent` state | — | Save Flow |
| 3.4 | Success toast shown | `DocumentViewerContent` save handler | `sonner.toast` | Save Flow |
| 3.5 | Save failure preserves edit mode and content | `DocumentViewerContent` error handler | — | Save Flow |
| 3.6 | Save failure re-enables buttons | `DocumentViewerContent` error handler | — | Save Flow |
| 4.1 | Cancel with no dirty state exits edit mode immediately | `DocumentViewerContent` cancel handler | — | Cancel Flow |
| 4.2 | Cancel with dirty state shows discard dialog | `DocumentViewerContent` discard dialog | `DiscardChangesDialogProps` | Cancel Flow |
| 4.3 | Confirm discard exits edit mode and restores content | `DocumentViewerContent` discard confirm handler | — | Cancel Flow |
| 4.4 | Dismiss discard keeps edit mode active | `DocumentViewerContent` discard dismiss handler | — | Cancel Flow |
| 4.5 | Panel close with dirty state shows same discard dialog | `DocumentViewerContent` close handler | `DiscardChangesDialogProps` | Cancel Flow |
| 5.1 | Dirty flag tracks content divergence | `DocumentViewerContent` derived state | — | — |
| 5.2 | Clean state skips discard dialog | `DocumentViewerContent` cancel/close handler | — | — |
| 5.3 | Successful save resets dirty flag | `DocumentViewerContent` save handler | — | — |
| 5.4 | Edit entry captures content snapshot | `DocumentViewerContent` edit activation handler | — | — |

## Architecture

### Existing Architecture Analysis

- `DocumentViewerPanel` renders `DocumentViewerContent`, which owns all viewer state (`status`, `content`, `error`) as component-local `useState`.
- The header toolbar section conditionally renders action buttons (Download, Delete, Expand, Close) based on `status` and role.
- `MarkdownRenderer` is invoked in the `body` section when `content.format === 'md'`.
- `DocumentDeleteButton` is the reference pattern for: dialog confirmation, `sonner` toast, admin-role guard, and `documentsAPI` calls.
- `closeDocument` from `useDocumentViewerStore` clears all viewer state; the close button in the header calls it directly (no beforeClose hook exists).

### Architecture Pattern & Boundary Map

```mermaid
graph TB
    subgraph DocumentViewerPanel
        DVC[DocumentViewerContent]
        subgraph Header
            EditBtn[Edit Button]
            SaveBtn[Save Button]
            CancelBtn[Cancel Button]
            CloseBtn[Close Button]
        end
        subgraph Body
            MEP[MarkdownEditorPanel]
            MR[MarkdownRenderer]
        end
        DCD[DiscardChangesDialog]
    end
    DVC --> EditBtn
    DVC --> SaveBtn
    DVC --> CancelBtn
    DVC --> CloseBtn
    DVC --> DCD
    DVC -->|isEditMode=true| MEP
    DVC -->|isEditMode=false| MR
    DVC --> documentsAPI
    documentsAPI --> Server[PUT /documents/docId]
```

**Architecture Integration**:
- Selected pattern: Component-local state extension — all edit state is co-located in `DocumentViewerContent` alongside existing `status`/`content` state.
- Domain boundaries: Header toolbar owns all action triggers; body owns rendering; discard dialog is owned by `DocumentViewerContent`.
- Existing patterns preserved: role guard (`useRole().isAdmin`), toast (`sonner`), dialog (`@radix-ui/react-dialog`), `documentsAPI` call pattern.
- New components: `MarkdownEditorPanel` (wraps MDXEditor for WYSIWYG live preview), `DiscardChangesDialog` (shared confirmation dialog).
- New dependency: `@mdxeditor/editor` ^3.x — WYSIWYG markdown editor with plugin architecture; toolbar plugins excluded from this scope.
- Steering compliance: Follows existing file/component structure under `src/components/document-viewer/`.

### Technology Stack

| Layer | Choice / Version | Role in Feature | Notes |
|-------|------------------|-----------------|-------|
| Frontend | React 19, TypeScript 5.8 | Component and state management | Existing |
| UI Components | @radix-ui/react-dialog ^1.1, lucide-react ^0.469, sonner ^2.0 | Discard dialog, toolbar icons, toast notifications | Existing — no additions |
| API | `documentsAPI.update()` (PUT /documents/{docId}) | Save edited markdown to server | Existing |
| State | React `useState` | Edit mode, dirty flag, save status, discard dialog | Component-local; no Zustand changes |
| Editor Surface | `@mdxeditor/editor` ^3.x | WYSIWYG markdown editing with live preview | New dependency; ~200KB tree-shakeable; React 19 compatible; toolbar plugins opt-in |

## System Flows

### Edit Mode Toggle
```mermaid
sequenceDiagram
    actor User
    participant Header
    participant DVC as DocumentViewerContent
    participant MEP as MarkdownEditorPanel

    User->>Header: Click Edit button
    Header->>DVC: handleEditStart()
    DVC->>DVC: setOriginalContent(content.text)
    DVC->>DVC: setEditContent(content.text)
    DVC->>DVC: setIsEditMode(true)
    DVC->>MEP: render with value=editContent
```

### Save Flow
```mermaid
sequenceDiagram
    actor User
    participant Header
    participant DVC as DocumentViewerContent
    participant API as documentsAPI

    User->>Header: Click Save button
    Header->>DVC: handleSave()
    DVC->>DVC: setIsSaving(true)
    DVC->>API: update(docId, File(editContent, filename))
    alt success
        API-->>DVC: IngestResponse
        DVC->>DVC: setContent({ ...content, text: editContent })
        DVC->>DVC: setOriginalContent(editContent)
        DVC->>DVC: setIsEditMode(false), setIsSaving(false)
        DVC->>User: toast.success(...)
    else failure
        API-->>DVC: ApiError
        DVC->>DVC: setIsSaving(false)
        DVC->>User: toast.error(detail)
    end
```

### Cancel / Close with Dirty State
```mermaid
sequenceDiagram
    actor User
    participant Header
    participant DVC as DocumentViewerContent
    participant DCD as DiscardChangesDialog

    User->>Header: Click Cancel or Close (while dirty)
    Header->>DVC: handleCancelRequest() or handleCloseRequest()
    DVC->>DVC: setDiscardTarget('cancel' | 'close')
    DVC->>DCD: open=true
    alt User confirms discard
        DCD->>DVC: onConfirm()
        DVC->>DVC: setIsEditMode(false), setEditContent(originalContent)
        alt target=close
            DVC->>DVC: closeDocument()
        end
    else User dismisses
        DCD->>DVC: onDismiss()
        DVC->>DVC: setShowDiscardDialog(false)
    end
```

## Components and Interfaces

### Summary

| Component | Domain/Layer | Intent | Req Coverage | Key Dependencies | Contracts |
|-----------|--------------|--------|--------------|-----------------|-----------|
| `DocumentViewerContent` (modified) | UI / Viewer Container | Orchestrates edit state, toolbar controls, discard dialog, and save API call | 1.1–1.5, 2.2, 3.1–3.6, 4.1–4.5, 5.1–5.4 | `documentsAPI` (P0), `useRole` (P0), `useDocumentViewerStore` (P0), `sonner` (P1) | State, API |
| `MarkdownEditorPanel` (new) | UI / document-viewer | MDXEditor wrapper providing WYSIWYG live-preview editing | 2.1, 2.3, 2.4, 2.5, 2.6 | `DocumentViewerContent` (P0), `@mdxeditor/editor` (P0) | State |
| `DiscardChangesDialog` (new) | UI / document-viewer | Reusable confirmation dialog for discarding unsaved changes | 4.2, 4.3, 4.4, 4.5 | `@radix-ui/react-dialog` (P0) | Service |

---

### UI / Viewer Container

#### DocumentViewerContent (modified)

| Field | Detail |
|-------|--------|
| Intent | Orchestrates document fetch, edit state, toolbar rendering, save call, and discard dialog |
| Requirements | 1.1, 1.2, 1.3, 1.4, 1.5, 2.2, 3.1–3.6, 4.1–4.5, 5.1–5.4 |

**Responsibilities & Constraints**
- Owns all edit-related local state alongside existing `status`/`content`/`error` state.
- Computes `isDirty` as a derived value: `editContent !== originalContent`.
- Intercepts the Close button click when `isEditMode && isDirty` to trigger the discard dialog instead of calling `closeDocument()` directly.
- Constructs the `File` object from the edited string for `documentsAPI.update()`.
- Admin-role guard: Edit button rendered only when `isAdmin === true`.

**New State Fields**

```typescript
// Added to DocumentViewerContent local state
const [isEditMode, setIsEditMode]         = useState<boolean>(false)
const [editContent, setEditContent]       = useState<string>('')
const [originalContent, setOriginalContent] = useState<string>('')
const [isSaving, setIsSaving]             = useState<boolean>(false)
const [showDiscardDialog, setShowDiscardDialog] = useState<boolean>(false)
const [discardTarget, setDiscardTarget]   = useState<'cancel' | 'close'>('cancel')
const [editSessionKey, setEditSessionKey] = useState<number>(0)

const isDirty = editContent !== originalContent
```

**Handler Contracts**

```typescript
function handleEditStart(): void
// Pre:  status === 'ready' && content.format === 'md' && isAdmin
// Post: isEditMode=true, originalContent=content.text, editContent=content.text, editSessionKey+=1

function handleSave(): Promise<void>
// Pre:  isEditMode && !isSaving && activeDocId && activeFilename
// Post (success): isEditMode=false, isSaving=false, content.text=editContent, originalContent=editContent, toast.success shown
// Post (failure): isSaving=false, isEditMode unchanged, editContent unchanged, toast.error shown

function handleCancelRequest(): void
// Pre:  isEditMode
// Post: if !isDirty → isEditMode=false; else → showDiscardDialog=true, discardTarget='cancel'

function handleCloseRequest(): void
// Pre:  always (replaces direct closeDocument() call on Close button)
// Post: if !isEditMode → closeDocument(); elif !isDirty → isEditMode=false + closeDocument(); else → showDiscardDialog=true, discardTarget='close'

function handleDiscardConfirm(): void
// Pre:  showDiscardDialog
// Post: isEditMode=false, editContent=originalContent, showDiscardDialog=false
//       if discardTarget==='close' → closeDocument()

function handleDiscardDismiss(): void
// Pre:  showDiscardDialog
// Post: showDiscardDialog=false (isEditMode unchanged)
```

**Dependencies**
- Inbound: `useRole()` — admin guard (P0)
- Outbound: `documentsAPI.update(docId, file)` — save call (P0)
- Outbound: `useDocumentViewerStore.closeDocument()` — panel close (P0)
- Outbound: `sonner.toast` — success/error notifications (P1)

**Contracts**: State [x] / API [x]

**Implementation Notes**
- Integration: The mobile `Dialog` `onOpenChange` callback must also call `handleCloseRequest()` instead of `closeDocument()` directly to intercept dirty-state close.
- Validation: Before calling `documentsAPI.update()`, verify `activeDocId` and `activeFilename` are non-null (TypeScript narrowing is sufficient — these are already guaranteed by `DocumentViewerPanel`'s guard).
- MDXEditor normalisation: MDXEditor may call `onChange` immediately after mount with a ProseMirror-serialised version of the markdown that differs slightly from the raw input (e.g., normalised blank lines). This would set `editContent !== originalContent` immediately, making `isDirty = true` before the user types anything. Mitigation: after calling `setIsEditMode(true)`, set `originalContent` to the first value received from MDXEditor's `onChange` (captured via a `useRef` initialisation flag), or compare normalised versions. Confirm during integration testing whether MDXEditor fires an initial `onChange`; if it does not, no action is needed.
- Risks: If `closeDocument()` is called imperatively from elsewhere (e.g., `DocumentDeleteButton` already calls `useDocumentViewerStore.getState().closeDocument()` directly), edit state is abandoned without confirmation. Acceptable: delete is a destructive action that supersedes edit state.

---

### UI / document-viewer

#### MarkdownEditorPanel (new)

| Field | Detail |
|-------|--------|
| Intent | MDXEditor WYSIWYG wrapper — live-preview editor that fills the viewer body and exposes value/onChange |
| Requirements | 2.1, 2.3, 2.4, 2.5, 2.6 |

**Responsibilities & Constraints**
- Thin wrapper around `MDXEditor` from `@mdxeditor/editor`; carries no state of its own.
- Must fill 100% of the available body height (`h-full`).
- `onChange` fires with the updated markdown string on every editor change; the string must be passed to the parent unmodified.
- No toolbar plugins are mounted (toolbar is excluded from scope); only content plugins (headings, lists, code blocks, quotes, links, markdown shortcuts) are included.
- MDXEditor manages its own internal ProseMirror document state; the `markdown` prop initialises content at mount time only. Content reset (on discard) is handled by remounting via a `key` prop change, not by updating the `markdown` prop in place.

**Dependencies**
- Inbound: `DocumentViewerContent` provides `value` and `onChange` (P0)
- External: `@mdxeditor/editor` ^3.x — WYSIWYG editor primitive (P0)

**Contracts**: State [x]

##### State Management

```typescript
interface MarkdownEditorPanelProps {
  value: string              // initial markdown; used only at mount (MDXEditor init)
  onChange: (value: string) => void  // called on every editor change with updated markdown string
}
```

- State model: Stateless wrapper; ProseMirror state is internal to MDXEditor.
- The parent controls content reset by unmounting/remounting the component (changing its `key`).
- MDXEditor's built-in undo/redo (Ctrl+Z / Cmd+Z) operates on its ProseMirror history stack.

**Implementation Notes**
- Integration: Rendered in place of `<MarkdownRenderer>` when `isEditMode && content.format === 'md'`. The parent must pass `key={editSessionKey}` (incremented each time edit mode is entered) to ensure MDXEditor re-initialises with fresh `originalContent` on each new edit session.
- The MDXEditor CSS (`@mdxeditor/editor/style.css`) must be imported once in the component or at the app level; theming overrides may be needed to match dark mode (`dark:prose-invert` equivalent).
- Risks: MDXEditor may normalise markdown on round-trip (e.g., collapsing blank lines, reordering list markers). Verify output fidelity during integration testing; if normalisation is unacceptable, add a raw-source toggle via `DiffSourcePlugin`.

---

#### DiscardChangesDialog (new)

| Field | Detail |
|-------|--------|
| Intent | Reusable confirmation dialog shown before discarding unsaved markdown edits |
| Requirements | 4.2, 4.3, 4.4, 4.5 |

**Responsibilities & Constraints**
- Stateless; `open`, `onConfirm`, and `onDismiss` are controlled by the parent.
- Used for both Cancel-triggered and Close-triggered discard flows (same dialog, requirement 4.5).

**Dependencies**
- External: `@radix-ui/react-dialog` — dialog primitive (P0)

**Contracts**: Service [x]

##### Service Interface

```typescript
interface DiscardChangesDialogProps {
  open: boolean
  onConfirm: () => void
  onDismiss: () => void
}
```

- Preconditions: `open` is controlled by `DocumentViewerContent`.
- Postconditions: Calls `onConfirm` when the user clicks "Discard Changes"; calls `onDismiss` when the user clicks "Keep Editing" or closes the dialog.
- Invariants: Does not modify any state itself.

**Implementation Notes**
- Integration: Rendered inside `DocumentViewerContent` JSX; visibility controlled by `showDiscardDialog` state.
- The dialog's `onOpenChange` callback should call `onDismiss` when `open` becomes false (covers Escape key and overlay click).

## Data Models

### Domain Model
- No new persistent entities. The feature operates on the existing `DocumentContent` union type (specifically the `{ format: 'md'; text: string }` variant).
- Edit state (`editContent`, `originalContent`, `isDirty`) is ephemeral UI state — not persisted and discarded on panel close.

### Data Contracts & Integration

**Save Request** — `PUT /documents/{docId}` (existing endpoint):
| Field | Type | Source | Notes |
|-------|------|--------|-------|
| `file` (FormData) | `File` | `new File([editContent], activeFilename, { type: 'text/markdown' })` | Content-type must be `text/markdown` |

**Save Response** — `IngestResponse` (existing type):
```typescript
interface IngestResponse {
  doc_id: string
  filename: string
  chunk_count: number
  status: 'created' | 'already_indexed'
}
```
The response is used only to confirm success; the client updates local state from `editContent`, not from the response body.

## Error Handling

### Error Strategy
Fail-fast on client-side guards (format check, admin check, loading state check). Display user-actionable error toasts on server failures. Preserve edit state on all recoverable errors.

### Error Categories and Responses

| Error | HTTP Status | Handling |
|-------|-------------|---------|
| Save rejected (auth) | 403 | `toast.error('You do not have permission to edit this document.')` |
| Save rejected (not found) | 404 | `toast.error('Document not found. It may have been deleted.')` |
| Save server error | 500 | `toast.error(apiError.detail ?? 'Failed to save document. Please try again.')` |
| Network failure | — (no status) | `toast.error('Failed to save document. Please try again.')` |

All save errors: `isSaving` reset to `false`; `isEditMode` remains `true`; Save and Cancel buttons re-enabled. Edit content is preserved in all cases (requirement 3.5, 3.6).

### Monitoring
- No dedicated monitoring beyond what `sonner` toast provides to the user. Server-side error logging is handled by the backend (out of scope).

## Testing Strategy

### Unit Tests
1. `isDirty` computation: equals `false` when `editContent === originalContent`, `true` when they differ.
2. `handleSave` success path: verifies `documentsAPI.update` called with correct `File` name and content; state transitions to `isEditMode=false` and `isSaving=false`.
3. `handleSave` failure path: verifies `isSaving=false`, `isEditMode` remains `true`, and `editContent` unchanged.
4. `handleCancelRequest`: verifies no dialog shown when `!isDirty`; verifies dialog shown when `isDirty`.
5. `handleCloseRequest`: verifies `closeDocument()` called directly when `!isEditMode`; verifies discard dialog shown when `isEditMode && isDirty`.

### Integration Tests
1. Edit → type changes → Save → verify viewer returns to read-mode showing updated text.
2. Edit → type changes → Cancel → confirm discard → verify original content restored.
3. Edit → type changes → Close panel → confirm discard → verify panel closes.
4. Edit → Save → API returns 403 → verify edit mode active and error toast visible.
5. Edit → no changes → Cancel → verify no dialog shown and view mode restored immediately.

### E2E / UI Tests
1. Open markdown document → click Edit → MDXEditor WYSIWYG surface visible with correct formatted content.
2. Edit content → click Save → success toast displayed → read-mode shows new content.
3. Edit content → click Cancel → discard dialog appears → confirm → original content in viewer.
4. Edit content → close panel → discard dialog appears → dismiss → panel remains open in edit mode.
5. Non-admin user opens markdown document → Edit button not visible.

## Security Considerations
- Edit button is gated behind `isAdmin` (same guard as Delete), preventing regular users from modifying the RAG knowledge base.
- Edited content is submitted as `multipart/form-data` to the existing endpoint; no new attack surface is introduced beyond what document ingest already exposes.
- The server is authoritative for content validation (file type, size limits); the client sends raw text and trusts the server's response.
