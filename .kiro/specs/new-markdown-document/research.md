# Research & Design Decisions

---
**Purpose**: Capture discovery findings, architectural investigations, and rationale that inform the technical design.

---

## Summary

- **Feature**: `new-markdown-document`
- **Discovery Scope**: Extension (existing system)
- **Key Findings**:
  - `@mdxeditor/editor` is already installed and in use in `MarkdownEditorPanel`; it provides live-preview editing (renders formatted output inline as you type via `markdownShortcutPlugin`) — directly satisfies Req 3 without any new dependencies.
  - `DiscardChangesDialog` is already a standalone reusable component; the new creation panel can reuse it directly for discard confirmation (Req 5).
  - `documentsAPI.ingest(file, force)` already packages a `File` object as `multipart/form-data` to `POST /documents` — the save flow only needs to construct a `File` from the editor string content and call this existing method.

## Research Log

### Live Preview Editor Selection
- **Context**: Req 3 specifies a single editor with inline live preview (not split-pane, not WYSIWYG-only). Need to identify the right editor mode.
- **Sources Consulted**: Existing `MarkdownEditorPanel.tsx`, `@mdxeditor/editor` package docs.
- **Findings**:
  - `@mdxeditor/editor` with `markdownShortcutPlugin` renders formatted output inline as the user types — this matches the "live preview" model exactly.
  - The editor is already used in the `markdown-editor` spec's `MarkdownEditorPanel` component with the correct plugin set.
- **Implications**: No new library needed. `NewMarkdownPanel` should reuse `MarkdownEditorPanel` directly.

### Ingest API Contract
- **Context**: Verify that the existing ingest API endpoint can be reused for new document creation.
- **Sources Consulted**: `src/api/documentsAPI.ts`, `src/components/FileUpload.tsx`.
- **Findings**:
  - `documentsAPI.ingest(file: File, force = false)` sends `POST /documents` with `multipart/form-data`.
  - `FileUpload` constructs `File` objects from disk; the same pattern applies to constructing a `File` from a string using `new File([content], filename, { type: 'text/markdown' })`.
  - `IngestResponse` returns `doc_id`, `filename`, `chunk_count`, `status`.
- **Implications**: No API changes needed. The save handler in `NewMarkdownPanel` constructs a `File` in memory and delegates to `documentsAPI.ingest`.

### Panel vs Modal for Creation UI
- **Context**: Req 1 says "creation panel or dialog". Assess appropriate UI container.
- **Findings**:
  - A modal dialog is too constrained for a full-height markdown editor.
  - The existing admin section in `DocumentsPage` uses inline `<section>` blocks (FileUpload pattern); an inline panel collapses when closed and expands when opened, which is consistent with the existing page layout.
  - Inline panel keeps the document list visible below, giving spatial context.
- **Implications**: `NewMarkdownPanel` is an inline section, not a Dialog. It is conditionally rendered in `DocumentsPage` controlled by `isCreating` state.

### Filename Dialog Design
- **Context**: Req 2 specifies a filename prompt at save time as a dialog.
- **Findings**:
  - The existing `DiscardChangesDialog` uses `@radix-ui/react-dialog` via `Dialog`, `DialogContent`, `DialogHeader`, `DialogFooter`. This is the established dialog pattern.
  - A new `FilenamePromptDialog` component following the same pattern is the correct approach.
- **Implications**: `FilenamePromptDialog` uses the same Dialog primitive; its internal state (`filename`, `error`) is self-contained.

## Architecture Pattern Evaluation

| Option | Description | Strengths | Risks / Limitations | Notes |
|--------|-------------|-----------|---------------------|-------|
| Inline section panel | `NewMarkdownPanel` rendered inline in `DocumentsPage`, shown/hidden by `isCreating` state | Consistent with existing FileUpload section pattern; no routing changes | Panel takes vertical space on DocumentsPage | Preferred |
| Full-page route | Dedicated route `/documents/new` with its own page | Full screen for editing | Requires router changes, navigation, and new page component | Overkill for this feature |
| Modal dialog | Large dialog containing the editor | Self-contained | Modals are poor UX for full-height editors | Rejected |

## Design Decisions

### Decision: Reuse MarkdownEditorPanel unchanged
- **Context**: The live preview editor already exists in the codebase.
- **Alternatives Considered**:
  1. Create a new editor component — unnecessary duplication.
  2. Reuse `MarkdownEditorPanel` as-is.
- **Selected Approach**: Reuse `MarkdownEditorPanel` directly.
- **Rationale**: Identical requirements (live preview, undo/redo, whitespace preservation). Avoids library churn.
- **Trade-offs**: The `MarkdownEditorPanel` does not expose a ref for programmatic content reset; a `key` prop can be used to remount it after a successful save.
- **Follow-up**: Verify that `MDXEditor` resets correctly on `key` change.

### Decision: FilenamePromptDialog as new component
- **Context**: The filename collection is a distinct interaction (separate dialog at save time, Req 2).
- **Alternatives Considered**:
  1. Inline filename input in `NewMarkdownPanel` — violates Req 2 which specifies prompting at save time.
  2. New `FilenamePromptDialog` component.
- **Selected Approach**: `FilenamePromptDialog` as a standalone component.
- **Rationale**: Keeps separation of concerns clean; the dialog manages its own validation state.
- **Trade-offs**: One additional component file.

### Decision: `.md` extension enforcement in FilenamePromptDialog
- **Context**: Req 2.3 — auto-append `.md` if user omits it; Req 2.6 — trim whitespace.
- **Selected Approach**: Normalize filename on confirm: `trim()` → append `.md` if not ending with `.md`.
- **Follow-up**: Edge case: filename is `.md` only (empty base name) — treated as empty and blocked by Req 2.4 validation.

## Risks & Mitigations

- `MDXEditor` key-based remount on save success may cause a brief flash — acceptable UX trade-off; verify in implementation.
- `new File([content], filename, { type: 'text/markdown' })` is a standard browser API; no polyfill needed for modern browsers targeted by this project.

## References

- `@mdxeditor/editor` — live preview markdown editor already installed at `^3.52.5`
- `src/components/document-viewer/MarkdownEditorPanel.tsx` — existing editor component
- `src/components/document-viewer/DiscardChangesDialog.tsx` — existing discard dialog
- `src/api/documentsAPI.ts` — existing ingest API method
