# Technical Design: New Markdown Document

## Overview

This feature enables admin users to compose a new Markdown document directly within the Documents page and submit it to the RAG knowledge base without needing an external editor. The creation panel replaces the Documents page entirely, mirroring the document viewer's edit-mode layout: a header bar with an inline filename input and Save/Cancel buttons, a tags section always open for tag selection, and the live-preview editor filling the remaining height.

The feature is a pure frontend extension. No new API endpoints are required — the existing `POST /documents` ingest endpoint handles creation, and `PATCH /documents/{id}` handles tag assignment after ingest. All new UI integrates into `DocumentsPage`.

### Goals
- Allow admins to create a `.md` document from the Documents page in-browser.
- Match the document viewer edit-mode layout for visual consistency.
- Reuse `MarkdownEditorPanel`, `DiscardChangesDialog`, and `TagsCombobox` unchanged.
- Apply tags immediately after successful ingest using the returned `doc_id`.

### Non-Goals
- Editing existing documents (covered by the `markdown-editor` spec).
- Non-markdown formats (PDF, DOCX, HTML, TXT).
- Autosave or draft persistence across page reloads.

## Requirements Traceability

| Requirement | Summary | Components | Interfaces | Flows |
|-------------|---------|------------|------------|-------|
| 1.1–1.4 | "New Markdown" button, admin-only; clicking replaces page with creation panel | `DocumentsPage`, `NewMarkdownPanel` | `NewMarkdownPanelProps` | Page switch |
| 2.1–2.5 | Inline filename input in header, pre-filled `untitled.md`, normalized on save | `NewMarkdownPanel` | — | Save flow |
| 3.1–3.5 | Single live-preview editor, initialized empty, undo/redo via Lexical built-in | `MarkdownEditorPanel` (reused) | `MarkdownEditorPanelProps` | — |
| 4.1–4.6 | Ingest via `POST /documents`, loading state, toast, list refresh | `NewMarkdownPanel`, `documentsAPI.ingest` | `NewMarkdownPanelProps.onCreated` | Save flow |
| 5.1–5.4 | Cancel with discard confirmation when content non-empty | `NewMarkdownPanel`, `DiscardChangesDialog` (reused) | `DiscardChangesDialogProps` | Cancel flow |
| 6.1–6.4 | Tags combobox always open; `updateTags` called after ingest if tags selected | `NewMarkdownPanel`, `TagsCombobox` (reused), `documentsAPI.updateTags` | — | Save flow |

## Architecture

### Existing Architecture Analysis

`DocumentsPage` is an admin-gated page with two inline `<section>` blocks: **Upload Documents** (`FileUpload`) and **Knowledge Base** (`DocumentList`). It holds a `refreshKey` state that triggers document list reloads when incremented.

`MarkdownEditorPanel` wraps `@mdxeditor/editor` with live-preview plugins and exposes `{ value, onChange }`. Undo/redo is provided by Lexical's built-in history — no additional plugin is needed.

`DiscardChangesDialog` exposes `{ open, onConfirm, onDismiss }`.

`TagsCombobox` exposes `{ value, onChange, availableTags, loading, fetchError, disabled }` and is used in `DocumentTagsSection`'s edit mode. It is reused here always-open (no toggle) since the new document has no existing tags.

### Architecture Pattern & Boundary Map

```mermaid
graph TB
    DocumentsPage -->|isCreating=true, early return| NewMarkdownPanel
    NewMarkdownPanel --> MarkdownEditorPanel
    NewMarkdownPanel --> TagsCombobox
    NewMarkdownPanel --> DiscardChangesDialog
    NewMarkdownPanel --> documentsAPI
    documentsAPI --> Ingest[POST /documents]
    documentsAPI --> Tags[PATCH /documents/:id]
```

- **Pattern**: Page replacement — when `isCreating` is true, `DocumentsPage` returns `<NewMarkdownPanel>` directly (early return), hiding the upload section and document list entirely.
- **`DocumentsPage`** gains `isCreating: boolean` state; passes `onCreated` and `onClose` callbacks to `NewMarkdownPanel`. No padding wrapper is applied — `NewMarkdownPanel` fills the full content frame.
- **`NewMarkdownPanel`** owns all creation state: filename, editor content, selected tags, saving flag, discard dialog visibility.
- **Reused unchanged**: `MarkdownEditorPanel`, `DiscardChangesDialog`, `TagsCombobox`.

### Technology Stack

| Layer | Choice / Version | Role in Feature |
|-------|-----------------|-----------------|
| UI framework | React 19 | Component tree for all new components |
| Markdown editor | `@mdxeditor/editor ^3.52.5` | Live-preview editor (already installed) |
| Tags combobox | `TagsCombobox` (internal) | Tag selection in always-open edit mode |
| API client | `documentsAPI.ingest`, `documentsAPI.updateTags` | Submit document and apply tags |
| Notifications | `sonner` toast | Success/error feedback |

## System Flows

### Save Flow

```mermaid
sequenceDiagram
    participant User
    participant NewMarkdownPanel
    participant documentsAPI

    User->>NewMarkdownPanel: clicks Save
    NewMarkdownPanel->>NewMarkdownPanel: validate filename (trim, append .md, check empty)
    alt filename invalid
        NewMarkdownPanel->>User: inline validation error, no request
    else filename valid
        NewMarkdownPanel->>NewMarkdownPanel: disable buttons, show spinner
        NewMarkdownPanel->>documentsAPI: ingest(File)
        alt ingest success
            documentsAPI-->>NewMarkdownPanel: IngestResponse (doc_id)
            opt selectedTags.length > 0
                NewMarkdownPanel->>documentsAPI: updateTags(doc_id, selectedTags)
            end
            NewMarkdownPanel->>User: toast success
            NewMarkdownPanel->>DocumentsPage: onCreated(), onClose()
        else ingest failure
            documentsAPI-->>NewMarkdownPanel: ApiError
            NewMarkdownPanel->>User: toast error
            NewMarkdownPanel->>NewMarkdownPanel: re-enable buttons
        end
    end
```

### Cancel Flow

```mermaid
sequenceDiagram
    participant User
    participant NewMarkdownPanel
    participant DiscardChangesDialog

    User->>NewMarkdownPanel: clicks Cancel
    alt content is empty
        NewMarkdownPanel->>DocumentsPage: onClose()
    else content is non-empty
        NewMarkdownPanel->>DiscardChangesDialog: open=true
        alt user confirms discard
            DiscardChangesDialog-->>NewMarkdownPanel: onConfirm()
            NewMarkdownPanel->>DocumentsPage: onClose()
        else user dismisses
            DiscardChangesDialog-->>NewMarkdownPanel: onDismiss()
            NewMarkdownPanel->>NewMarkdownPanel: remain open
        end
    end
```

## Components and Interfaces

### Summary

| Component | Layer | Intent | Req Coverage | Key Dependencies | Contracts |
|-----------|-------|--------|--------------|-----------------|-----------|
| `DocumentsPage` | Page | "New Markdown" button; page-replace with `NewMarkdownPanel` when creating | 1.1–1.4 | `NewMarkdownPanel` | State |
| `NewMarkdownPanel` | Feature | Orchestrates creation: inline filename, editor, tags, save, cancel | 2.1–2.5, 3.1–3.5, 4.1–4.6, 5.1–5.4, 6.1–6.4 | `MarkdownEditorPanel`, `TagsCombobox`, `DiscardChangesDialog`, `documentsAPI` | Service, State |
| `MarkdownEditorPanel` | UI | Live-preview markdown editor (reused unchanged) | 3.1–3.5 | `@mdxeditor/editor` | — |
| `TagsCombobox` | UI | Tag multi-select combobox (reused unchanged) | 6.1 | internal | — |
| `DiscardChangesDialog` | UI | Discard confirmation dialog (reused unchanged) | 5.2–5.4 | `@radix-ui/react-dialog` | — |

---

### Page Layer

#### DocumentsPage

| Field | Detail |
|-------|--------|
| Intent | Add "New Markdown" button; replace page with creation panel while creating |
| Requirements | 1.1, 1.2, 1.3, 1.4 |

**Responsibilities & Constraints**
- Renders "New Markdown" button only when `isAdmin === true`, placed alongside the Upload Documents heading.
- Maintains `isCreating: boolean` state. When true, returns `<NewMarkdownPanel>` directly (early return) — upload section and document list are not rendered.
- Passes `onCreated` (increments `refreshKey`) and `onClose` (sets `isCreating` to false) to `NewMarkdownPanel`.

**State Management**
- `isCreating: boolean` — controls page-level view switch.
- `refreshKey: number` — existing mechanism; incremented by both upload and creation success.

---

### Feature Layer

#### NewMarkdownPanel

| Field | Detail |
|-------|--------|
| Intent | Full-height creation panel matching document viewer edit-mode layout |
| Requirements | 2.1–2.5, 3.1–3.5, 4.1–4.6, 5.1–5.4, 6.1–6.4 |

**Layout** (top to bottom, mirroring `DocumentViewerPanel` edit mode):
1. **Header bar** (`border-b px-3 py-2`): inline filename `<input>` (flex-1) + Save/Cancel ghost buttons with icons (shrink-0).
2. **Tags section** (`border-b px-3 py-2`): `TagsCombobox` always in edit mode.
3. **Editor body** (`flex-1 overflow-hidden`): `MarkdownEditorPanel`.

**Responsibilities & Constraints**
- Owns `filename: string` (pre-filled `'untitled.md'`), `filenameError: string | null`, `content: string`, `selectedTags: string[]`, `isSaving: boolean`, `showDiscardDialog: boolean`.
- On Save: normalizes filename (trim → validate → append `.md`); on invalid shows `filenameError` and stops. On valid: constructs `File`, calls `documentsAPI.ingest`, then `documentsAPI.updateTags` if `selectedTags.length > 0`.
- On success: calls `onCreated()` then `onClose()`.
- On failure: preserves content, re-enables buttons, shows error toast. Tag update failure does not block panel close.
- On cancel: checks `content !== ''`; if dirty shows `DiscardChangesDialog`, else calls `onClose()`.
- `isSaving` gates both Save and Cancel buttons.

**Service Interface**

```typescript
interface NewMarkdownPanelProps {
  onCreated: () => void
  onClose: () => void
}
```

**State**

```typescript
interface NewMarkdownPanelState {
  filename: string          // editable in header; normalized on save
  filenameError: string | null
  content: string           // editor content; non-empty = dirty
  selectedTags: string[]    // applied via updateTags after ingest
  isSaving: boolean
  showDiscardDialog: boolean
}
```

---

## Error Handling

| Category | Trigger | Response |
|----------|---------|----------|
| Validation (client) | Empty or `.md`-only filename on Save | Inline error beneath filename input; no server request |
| API error (4xx/5xx) | `documentsAPI.ingest` rejects | Error toast with `ApiError.detail`; panel stays open, buttons re-enabled |
| Tag update failure | `documentsAPI.updateTags` rejects after successful ingest | Document is already created; panel closes normally (ingest success takes precedence) |

## Testing Strategy

### Unit Tests
- `NewMarkdownPanel`: filename normalization (trim, `.md` append, empty rejection, `.md`-only rejection).
- `NewMarkdownPanel`: dirty-check logic (`content !== ''` triggers discard dialog; empty content closes immediately).
- `NewMarkdownPanel`: save flow — constructs correct `File`, calls `documentsAPI.ingest`, calls `updateTags` with selected tags, invokes `onCreated`+`onClose` on success.
- `NewMarkdownPanel`: buttons re-enabled and error toast shown on ingest failure; `onClose` not called.

### Integration Tests
- Save flow: open panel → type content → set filename → click Save → verify `documentsAPI.ingest` called with correct `File`; verify `onCreated` called and panel closes.
- Save failure: mock `ingest` to reject → verify error toast, buttons re-enabled, panel stays open.
- Cancel with dirty content: type content → cancel → confirm discard → verify `onClose` called.
- Cancel with clean content: no typing → cancel → verify `onClose` called immediately, no discard dialog.

## Security Considerations

- The "New Markdown" button and `NewMarkdownPanel` are rendered only for admin users (role check via `useRole()`), consistent with the existing admin-gating pattern in `DocumentsPage`.
- Filename input is sanitized (trim only); no path traversal risk since the server controls storage path derivation.
