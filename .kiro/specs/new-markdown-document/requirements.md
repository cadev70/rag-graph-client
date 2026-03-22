# Requirements Document

## Project Description (Input)
Add New Markdown File feature in Document page

## Introduction
This feature adds the ability for admin users to create a new Markdown document directly within the Documents page, without requiring an external file. Users compose markdown content in a live-preview editor (a single editor that renders formatted output inline as the user types), optionally assign tags, then save with a filename provided inline in the panel header before the document is submitted to the server using the existing `POST /documents` ingest endpoint. The creation panel replaces the Documents page entirely, mirroring the document viewer's edit-mode layout (header bar + tags section + editor body).

## Requirements

### Requirement 1: New Markdown Document Entry Point
**Objective:** As an admin user, I want a clearly accessible action to start creating a new markdown document, so that I can add knowledge-base content without needing an external editor.

#### Acceptance Criteria
1. The Documents Page shall display a "New Markdown" button in the admin-only section alongside the existing "Upload Documents" area.
2. The Documents Page shall only render the "New Markdown" button when the current user has the admin role.
3. When the user clicks the "New Markdown" button, the Documents Page shall replace its content with the markdown creation panel.
4. When the creation panel is open, the "New Markdown" button and the upload/list sections shall not be visible.

### Requirement 2: Inline Filename in the Creation Panel Header
**Objective:** As an admin user, I want to set the filename directly in the panel header before saving, so that I can see and adjust it at any time while authoring.

#### Acceptance Criteria
1. The creation panel shall display an editable filename input in the header bar, pre-filled with `untitled.md`.
2. The filename input shall be visible and editable at all times while the panel is open.
3. When the user clicks "Save", the Documents Page shall automatically append the `.md` extension if the user omits it.
4. If the filename is empty or consists only of `.md` when Save is clicked, the panel shall display an inline validation error beneath the filename input and not make any server request.
5. The Documents Page shall trim leading and trailing whitespace from the filename before submission.

### Requirement 3: Markdown Content Authoring with Live Preview
**Objective:** As an admin user, I want to write markdown in a single editor that renders a formatted preview in real time, so that I can see the output as I type without switching panes.

#### Acceptance Criteria
1. When the creation panel opens, the Documents Page shall render a single markdown editor initialized with empty content.
2. While authoring, the editor shall render a formatted preview inline in real time as the user types, reflecting headings, lists, code blocks, and inline formatting.
3. The editor shall support standard text editing operations including undo/redo via keyboard shortcuts (Ctrl+Z / Cmd+Z, Ctrl+Shift+Z / Cmd+Shift+Z).
4. The editor shall preserve whitespace, newlines, and special characters exactly as typed.
5. The Documents Page shall allow submitting the document with empty content (an empty markdown file is valid).

### Requirement 4: Save New Document to Server
**Objective:** As an admin user, I want to save the composed document to the server, so that it is ingested into the RAG knowledge base.

#### Acceptance Criteria
1. When the user clicks "Save" with a valid filename, the Documents Page shall send the markdown content to the server via the existing `POST /documents` endpoint, packaging the content as a `multipart/form-data` file using the provided filename.
2. While the save request is in-flight, the Documents Page shall disable the "Save" and "Cancel" buttons and display a loading indicator.
3. When the save request succeeds, the Documents Page shall close the creation panel and refresh the document list to include the newly created document.
4. When the save request succeeds, the Documents Page shall display a success toast notification confirming the document was created.
5. If the save request fails, the Documents Page shall keep the creation panel open, preserve the authored content, and display an error toast notification with the failure reason.
6. If the save request fails, the Documents Page shall re-enable the "Save" and "Cancel" buttons so the user can retry or cancel.

### Requirement 5: Cancel and Discard New Document
**Objective:** As an admin user, I want to cancel the creation flow and discard the draft, so that I can exit without unintentionally leaving orphaned state.

#### Acceptance Criteria
1. When the user clicks "Cancel" with no content entered (empty raw markdown), the Documents Page shall immediately close the creation panel without a confirmation dialog.
2. When the user clicks "Cancel" with any non-empty content, the Documents Page shall display a discard confirmation dialog before closing.
3. When the user confirms discard, the Documents Page shall close the creation panel and discard all draft content.
4. When the user dismisses the discard confirmation dialog, the Documents Page shall keep the creation panel open with all draft content intact.

### Requirement 6: Tag Assignment Before Save
**Objective:** As an admin user, I want to assign tags to the new document before saving, so that it is discoverable through the same tag-based filtering as existing documents.

#### Acceptance Criteria
1. The creation panel shall display a tags input section below the header bar, allowing the admin to select zero or more tags from the available tag list.
2. When the save request succeeds, the Documents Page shall apply the selected tags to the newly created document via the existing tag update endpoint.
3. If the tag update request fails after a successful ingest, the document shall still be created and the panel shall close; the tag failure shall not prevent the creation success flow.
4. If no tags are selected, the Documents Page shall skip the tag update request entirely.
