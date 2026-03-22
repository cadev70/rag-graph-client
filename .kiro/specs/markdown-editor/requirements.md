# Requirements Document

## Project Description (Input)
Add edit markdown file feature and update document to server

## Introduction
This feature adds inline editing capability to the existing `DocumentViewerPanel` for markdown (`.md`) documents. Users will be able to switch from read-only view mode into an edit mode, modify markdown content in a text editor, and save the updated file back to the server using the existing `PUT /documents/{docId}` API endpoint. The feature targets the `MarkdownRenderer` component pathway within the existing document viewer infrastructure.

## Requirements

### Requirement 1: Edit Mode Toggle for Markdown Documents
**Objective:** As a user, I want to toggle between view and edit mode for a markdown document, so that I can make changes without leaving the document viewer.

#### Acceptance Criteria
1. When a markdown document is open in the DocumentViewerPanel and the current user has the admin role, the Markdown Editor shall display an "Edit" button in the viewer toolbar.
2. When the user clicks the "Edit" button, the Markdown Editor shall replace the read-only markdown renderer with a WYSIWYG editor pre-populated with the current markdown content.
3. When the edit mode is active, the Markdown Editor shall display a "Save" button and a "Cancel" button in the toolbar in place of the "Edit" button.
4. The Markdown Editor shall only show the "Edit" button for documents with `format === 'md'`; other formats (pdf, html, txt) shall not have this button.
5. While the document content is loading, the Markdown Editor shall disable the "Edit" button until content is fully fetched.

### Requirement 2: Markdown Text Editing
**Objective:** As a user, I want to edit the raw markdown text in a dedicated editor area, so that I have full control over document formatting and content.

#### Acceptance Criteria
1. When edit mode is active, the Markdown Editor shall render an editor component that fills the content area of the DocumentViewerPanel.
2. The Markdown Editor shall initialize the editor content with the exact raw markdown string fetched from the server.
3. While in edit mode, the Markdown Editor shall reflect every keystroke change in the editor state without delay.
4. The Markdown Editor shall support standard text editing operations including undo/redo via keyboard shortcuts (Ctrl+Z / Cmd+Z, Ctrl+Shift+Z / Cmd+Shift+Z).
5. The Markdown Editor shall preserve whitespace, newlines, and special characters exactly as typed.
6. While in edit mode, the Markdown Editor shall render formatted markdown output in real time as the user types, providing a live visual preview of headings, lists, code blocks, and inline formatting.

### Requirement 3: Save Document to Server
**Objective:** As a user, I want to save edited markdown content back to the server, so that changes are persisted and the document is updated in the RAG system.

#### Acceptance Criteria
1. When the user clicks "Save", the Markdown Editor shall send the edited content to the server via the existing `PUT /documents/{docId}` endpoint, packaging the content as a `multipart/form-data` file with the original filename.
2. While the save request is in-flight, the Markdown Editor shall disable the "Save" and "Cancel" buttons and show a loading indicator.
3. When the save request succeeds, the Markdown Editor shall transition back to view mode and display the updated markdown content.
4. When the save request succeeds, the Markdown Editor shall show a success toast notification confirming the document was saved.
5. If the save request fails, the Markdown Editor shall remain in edit mode, preserve all unsaved changes, and display an error toast notification with the failure reason.
6. If the save request fails, the Markdown Editor shall re-enable the "Save" and "Cancel" buttons so the user can retry or cancel.

### Requirement 4: Cancel and Discard Changes
**Objective:** As a user, I want to cancel editing and discard unsaved changes, so that I can safely exit edit mode without altering the original document.

#### Acceptance Criteria
1. When the user clicks "Cancel" with no unsaved changes, the Markdown Editor shall immediately return to view mode.
2. When the user clicks "Cancel" with unsaved changes present, the Markdown Editor shall display a confirmation dialog asking the user to confirm discarding changes.
3. When the user confirms discarding changes, the Markdown Editor shall exit edit mode and restore the original document content in the viewer.
4. When the user dismisses the confirmation dialog, the Markdown Editor shall keep edit mode active with all changes intact.
5. When the user attempts to close the DocumentViewerPanel while unsaved changes exist, the Markdown Editor shall display the same discard confirmation dialog before allowing the panel to close.

### Requirement 5: Edit State Management
**Objective:** As a user, I want the editor to track unsaved changes accurately, so that I am never at risk of accidentally losing work.

#### Acceptance Criteria
1. The Markdown Editor shall track a "dirty" state flag that becomes true as soon as the editor content differs from the originally loaded content.
2. While the "dirty" flag is false, the Markdown Editor shall not show the discard confirmation dialog on cancel or panel close.
3. When the document is successfully saved, the Markdown Editor shall reset the "dirty" flag to false.
4. When edit mode is entered, the Markdown Editor shall capture a snapshot of the original content to use as the baseline for dirty-state comparison.
