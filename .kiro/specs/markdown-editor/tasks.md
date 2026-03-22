# Implementation Plan

- [x] 1. (P) Build the MarkdownEditorPanel component with live WYSIWYG preview
  - Install `@mdxeditor/editor` as a new project dependency
  - Create a new component under `src/components/document-viewer/` that wraps MDXEditor
  - The component accepts a `value` string (initial markdown) and an `onChange` callback; it owns no internal state
  - Mount content plugins: headings, lists, quotes, code blocks, thematic breaks, links, and markdown keyboard shortcuts — no toolbar plugins
  - Import the MDXEditor stylesheet (`@mdxeditor/editor/style.css`) and apply theme overrides so the editor matches the panel's light/dark background and typography
  - The editor must fill the full height and width of the viewer body area
  - The `onChange` callback must fire on every keystroke with the updated markdown string passed through unmodified
  - MDXEditor's built-in undo/redo (Ctrl+Z / Cmd+Z) operates on its internal history stack and requires no additional wiring
  - The component must accept a `key` prop from the parent so MDXEditor re-initialises with fresh content when the parent changes the key (used for content reset on discard)
  - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6_

- [x] 2. (P) Build the DiscardChangesDialog presentational component
  - Create a new dialog component under `src/components/document-viewer/`
  - The component accepts `open`, `onConfirm`, and `onDismiss` props; it owns no internal state
  - Use the existing Radix UI Dialog primitive, matching the pattern used in DocumentDeleteButton
  - The dialog must have a clear title ("Discard changes?") and a description explaining unsaved edits will be lost
  - Provide two action buttons: "Discard Changes" (destructive/confirm) and "Keep Editing" (cancel/dismiss)
  - Closing the dialog via Escape key or overlay click must invoke `onDismiss`
  - _Requirements: 4.2, 4.3, 4.4, 4.5_

- [x] 3. Add edit state management and activation to DocumentViewerContent
- [x] 3.1 Add edit state variables and define the dirty-state computation
  - Add local state for `isEditMode`, `editContent`, `originalContent`, `isSaving`, `showDiscardDialog`, `discardTarget` ('cancel' | 'close'), and `editSessionKey` (integer, incremented on each edit activation)
  - Derive `isDirty` as a computed boolean: true when `editContent` differs from `originalContent`
  - Implement `handleEditStart`: captures the current markdown text as both the edit content and the original snapshot, increments `editSessionKey`, then activates edit mode
  - Guard `handleEditStart` so it only fires when the document is fully loaded and the format is markdown
  - _Requirements: 1.2, 2.2, 5.1, 5.4_

- [x] 3.2 Add Edit, Save, and Cancel toolbar buttons to the viewer header
  - Render an "Edit" button in the toolbar when the document is ready and the format is markdown and the user is an admin; follow the same admin guard pattern as DocumentDeleteButton
  - Disable the "Edit" button while the document is still loading
  - When edit mode is active, replace the "Edit" button with "Save" and "Cancel" buttons
  - Disable both "Save" and "Cancel" while a save request is in-flight
  - Show a loading spinner next to or inside the "Save" button while saving
  - Swap `MarkdownRenderer` for `MarkdownEditorPanel` in the body section when edit mode is active, passing `editContent` as value, the `editContent` state setter as onChange, and an `editSessionKey` (incremented each time edit mode is entered) as the React `key` prop so MDXEditor re-initialises correctly on each edit session
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 3.3 Implement the save-to-server flow
  - Implement `handleSave`: package `editContent` as a `File` object using the original filename and `text/markdown` MIME type, then call the existing `documentsAPI.update()` method
  - Set `isSaving` to true at the start of the request and always reset it to false when the request settles
  - On success: exit edit mode, update the in-memory document content with the saved text, reset `originalContent` to match (clearing dirty state), and show a success toast
  - On failure: stay in edit mode, preserve `editContent` unchanged, and show an error toast with the server's error detail if available
  - Re-enable Save and Cancel buttons after any failure so the user can retry or cancel
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 5.3_

- [x] 3.4 Implement cancel and panel-close discard protection
  - Implement `handleCancelRequest`: if not dirty, exit edit mode immediately; if dirty, open the discard dialog with target set to 'cancel'
  - Implement `handleCloseRequest`: if not in edit mode, close the panel immediately; if in edit mode and not dirty, exit edit mode then close; if in edit mode and dirty, open the discard dialog with target set to 'close'
  - Wire the Cancel toolbar button to `handleCancelRequest`
  - Wire the Close (X) button to `handleCloseRequest` instead of the direct `closeDocument()` call
  - Wire the mobile Dialog's `onOpenChange` close path to `handleCloseRequest` to cover overlay tap and swipe dismissal
  - Implement `handleDiscardConfirm`: exit edit mode, restore `editContent` to `originalContent`, close the dialog; if target was 'close', also close the panel
  - Implement `handleDiscardDismiss`: close the dialog only, leaving edit mode and content intact
  - Render `DiscardChangesDialog` inside `DocumentViewerContent`, controlled by `showDiscardDialog`
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2_

- [x] 4. Verify edit, save, and cancel behavior with tests
- [x] 4.1 Unit-test the edit state logic in DocumentViewerContent
  - Test that the dirty flag is false when edit content matches the original snapshot
  - Test that the dirty flag becomes true as soon as a single character differs
  - Test that a successful save resets the dirty flag to false
  - Test that `handleCancelRequest` does not open the discard dialog when the dirty flag is false
  - Test that `handleCancelRequest` opens the discard dialog when the dirty flag is true
  - Test that `handleCloseRequest` calls `closeDocument` directly when not in edit mode
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 4.1, 4.2_

- [x] 4.2 Integration-test the full edit, save, cancel, and close flows
  - Test: open a markdown document → click Edit → MDXEditor appears with correct pre-populated formatted content (live preview visible)
  - Test: edit content → click Save → API called with correct docId and file content → viewer returns to read mode showing updated text
  - Test: edit content → API returns error → edit mode stays active, content unchanged, error toast visible, buttons re-enabled
  - Test: edit content → click Cancel → discard dialog appears → confirm → original content shown in read mode
  - Test: edit content → click Cancel → discard dialog appears → dismiss → edit mode remains with changes intact
  - Test: edit content → click Close → discard dialog appears → confirm → panel closes
  - Test: no edits made → click Cancel → no dialog shown, view mode restored immediately
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.6, 3.1, 3.3, 3.4, 3.5, 3.6, 4.1, 4.2, 4.3, 4.4, 4.5_

- [ ]* 4.3 Add E2E tests for critical user paths
  - E2E: open markdown document → Edit button visible only for admin users
  - E2E: full edit → save → success toast → read mode shows updated content
  - E2E: edit → close panel → discard dialog → dismiss → panel stays open in edit mode
  - _Requirements: 1.4, 3.4, 4.5_
