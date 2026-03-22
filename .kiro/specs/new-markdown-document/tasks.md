# Implementation Plan

- [x] 1. (P) Build the markdown creation panel
- [x] 1.1 Implement the panel shell with document-viewer-style layout
  - Render a full-height flex column with a header bar, tags section, and editor body — matching the document viewer edit-mode layout
  - Header bar: inline filename input (pre-filled `untitled.md`, always visible) on the left; Save and Cancel ghost buttons with icons on the right
  - Tags section below header: `TagsCombobox` always in edit mode, backed by local `selectedTags` state; available tags loaded via `useAvailableTags`
  - Editor body: `MarkdownEditorPanel` filling remaining height, initialized with empty content
  - Gate Save and Cancel buttons with `isSaving` flag
  - _Requirements: 1.3, 1.4, 2.1, 2.2, 3.1, 3.2, 3.4, 3.5, 6.1_

- [x] 1.2 Implement filename normalization and inline validation
  - On Save: trim whitespace, show inline validation error beneath the filename input when trimmed value is empty or equals `.md`, and stop without making a server request
  - Append `.md` when the user omits the extension
  - Clear the validation error as soon as the user edits the filename
  - Write unit tests covering: empty input rejection, `.md`-only rejection, whitespace trimming, missing-extension append, valid filename passes through
  - _Requirements: 2.3, 2.4, 2.5_

- [x] 1.3 Implement the save flow with ingest and tag assignment
  - On valid filename: construct a markdown `File` object from editor content and normalized filename, call `documentsAPI.ingest`, disable buttons and show spinner while in-flight
  - On ingest success: if `selectedTags` is non-empty call `documentsAPI.updateTags(doc_id, selectedTags)`; then show success toast, invoke `onCreated`, invoke `onClose`
  - On ingest failure: show error toast with failure reason, re-enable buttons, keep panel open with all content intact
  - Write unit tests covering: correct `File` construction and `ingest` call, `updateTags` called with selected tags on success, `onCreated`+`onClose` invoked on success, buttons re-enabled and error toast on failure, `onClose` not called on failure
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 6.2, 6.3, 6.4_

- [x] 1.4 Implement the cancel flow with optional discard confirmation
  - When the user clicks Cancel with an empty editor, call `onClose` immediately without showing any confirmation dialog
  - When the user clicks Cancel with non-empty content, open the `DiscardChangesDialog`
  - When the user confirms discarding, call `onClose` to close the panel
  - When the user dismisses the dialog, keep the panel open with all draft content intact
  - Write unit tests covering: immediate close on empty content, dialog shown on non-empty content, `onClose` called after confirm-discard, panel stays open after dismiss-discard
  - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [x] 2. Wire the creation feature into the Documents page
  - Add `isCreating` boolean state to `DocumentsPage`
  - When `isCreating` is true, return `<NewMarkdownPanel>` directly (early return, no wrapper) so the panel fills the full content frame — upload section and document list are not rendered
  - Add a "New Markdown" button in the Upload Documents header, visible only to admin users; clicking sets `isCreating` to true
  - Pass `onCreated` (increments `refreshKey`) and `onClose` (sets `isCreating` to false) to `NewMarkdownPanel`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 4.3_

- [x] 3. Integration tests for the full creation flow
- [x] 3.1 Test the end-to-end save flow from DocumentsPage
  - Open creation panel, type content, set filename, click Save, verify `documentsAPI.ingest` called with correctly constructed file
  - Verify success toast shown, panel closes, and document list is visible again
  - Mock `ingest` to reject: verify error toast shown, buttons re-enabled, panel stays open
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 2.1_

- [x] 3.2 Test the cancel and discard flows from DocumentsPage
  - Verify cancelling with empty editor closes panel immediately, returning to Documents view
  - Verify cancelling with non-empty content shows discard dialog; confirming discard returns to Documents view
  - Verify dismissing discard dialog keeps creation panel open with draft preserved
  - _Requirements: 5.1, 5.2, 5.3, 5.4_
