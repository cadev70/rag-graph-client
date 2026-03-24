# Requirements Document

## Project Description (Input)
Document List Page — a full-featured documents listing UI that calls GET /v1/documents with pagination (page, page_size), filtering by tags (multi-select, tag_mode any/all), filename search, format filter, and ingested date range (ingested_after, ingested_before). Response shape: { items: DocumentResponse[], page, page_size, total } where each DocumentResponse has doc_id, filename, format, storage_path, ingested_at, chunk_count, tags[]. The default page of document tab become this document list page. Move New Markdown File button to this page and a new upload document button. After New Markdown File button clicked, editor panel shows up side by side with the document list panel in desktop while a dialog in mobile. Show the full upload document panel for clicking upload document button.

## Introduction

The Document List Page replaces the current default view of the `/documents` route. It provides a searchable, filterable, paginated table of all documents in the RAG knowledge base. Admins can create new Markdown documents and upload new files directly from this page. The page is responsive: creation workflows adapt between a side-by-side panel layout (desktop) and a dialog (mobile).

---

## Requirements

### Requirement 1: Document List Display

**Objective:** As a user, I want to see all documents in the knowledge base in a paginated list, so that I can browse and locate documents efficiently.

#### Acceptance Criteria
1. The Document List Page shall be the default view rendered when navigating to `/documents`.
2. When the page loads, the Document List Page shall call `GET /v1/documents` with default parameters (`page=1`, `page_size=50`) and display the returned items.
3. The Document List Page shall display each document as a row showing: filename (shortened via `shortenFileName()`), format, ingested date (human-readable), chunk count, and tags.
4. While a fetch is in progress, the Document List Page shall display a loading skeleton or spinner in place of the document rows.
5. If the `GET /v1/documents` call fails, the Document List Page shall display an error message with a retry action.
6. When the document list is empty after a successful fetch, the Document List Page shall display an empty-state message indicating no documents were found.

---

### Requirement 2: Filtering and Search

**Objective:** As a user, I want to filter documents by filename, format, tags, and ingestion date range, so that I can quickly narrow the list to relevant documents.

#### Acceptance Criteria
1. The Document List Page shall provide a text input for filename search; when the user types, the page shall debounce and re-call `GET /v1/documents` with the `filename` query parameter.
2. The Document List Page shall provide a format filter (dropdown or select); when a format is selected, the page shall re-call `GET /v1/documents` with the `format` query parameter.
3. The Document List Page shall provide a multi-select tag filter; when tags are selected, the page shall re-call `GET /v1/documents` with the `tags[]` query parameters.
4. When tags are selected, the Document List Page shall provide a toggle for `tag_mode` (`any` / `all`), defaulting to `any`, and include it in the API call.
5. The Document List Page shall provide date-range inputs for ingestion date; when set, the page shall re-call `GET /v1/documents` with `ingested_after` and/or `ingested_before` as ISO 8601 datetime strings.
6. When any filter changes, the Document List Page shall reset pagination to `page=1` before re-fetching.
7. The Document List Page shall provide a "Clear filters" action that resets all active filters and re-fetches the full list.

---

### Requirement 3: Pagination

**Objective:** As a user, I want to navigate through pages of documents, so that I can access all documents without overwhelming the UI.

#### Acceptance Criteria
1. The Document List Page shall display pagination controls (previous page, next page, and current page indicator) using the `total`, `page`, and `page_size` values from the API response.
2. When the user clicks "Next page" and a next page exists, the Document List Page shall increment `page` by 1, re-call `GET /v1/documents`, and scroll the document list to the top.
3. When the user clicks "Previous page" and `page > 0`, the Document List Page shall decrement `page` by 1 and re-call `GET /v1/documents`.
4. While the total number of items is 0 or the current page contains all items, the Document List Page shall disable the pagination controls appropriately.
5. The Document List Page shall display the total document count from the API response.

---

### Requirement 4: New Markdown Document Creation

**Objective:** As an admin, I want to create a new Markdown document from the Document List Page, so that I can author knowledge-base content without leaving the documents section.

#### Acceptance Criteria
1. Where the user has the `admin` role, the Document List Page shall display a "New Markdown File" button.
2. When the "New Markdown File" button is clicked on a desktop viewport, the Document List Page shall render the Markdown editor panel side by side with the document list panel (split layout), without navigating away from the page.
3. When the "New Markdown File" button is clicked on a mobile viewport, the Document List Page shall open the Markdown editor in a dialog overlay.
4. While the Markdown editor panel is open (desktop), the Document List Page shall reduce the width of the document list panel to accommodate the editor panel.
5. When the user saves a new Markdown document successfully, the Document List Page shall close the editor panel/dialog and refresh the document list.
6. When the user discards or cancels from the Markdown editor and there are unsaved changes, the Document List Page shall display a discard-guard confirmation before closing the editor.
7. When the user discards or cancels from the Markdown editor and there are no unsaved changes, the Document List Page shall close the editor immediately without a confirmation dialog.

---

### Requirement 5: Document Upload

**Objective:** As an admin, I want to upload documents to the knowledge base from the Document List Page, so that I can add new content without navigating away.

#### Acceptance Criteria
1. Where the user has the `admin` role, the Document List Page shall display an "Upload Document" button.
2. When the "Upload Document" button is clicked, the Document List Page shall display the upload panel containing a file picker and upload status feedback.
3. When a document is successfully uploaded, the Document List Page shall close the upload panel and refresh the document list.
4. If the upload fails, the Document List Page shall display a toast error message and keep the upload panel open so the user can retry.
5. When the user clicks the close button on the upload panel without uploading, the Document List Page shall close the panel without refreshing the list.

---

### Requirement 6: Role-Based Access Control

**Objective:** As a system, I want document management actions to be restricted to admin users, so that read-only users cannot modify the knowledge base.

#### Acceptance Criteria
1. The Document List Page shall hide the "New Markdown File" and "Upload Document" buttons when the current user does not have the `admin` role.
2. The Document List Page shall display the document list and all filtering/pagination controls to all authenticated users regardless of role.
3. If an unauthenticated request is made to `GET /v1/documents`, the Document List Page shall trigger the auth `handle401()` flow and redirect to `/login`.

---

### Requirement 7: Document Viewer Integration

**Objective:** As a user, I want to open the document viewer by clicking a row in the document list, so that I can read documents without leaving the page.

#### Acceptance Criteria
1. When the user clicks a document row, the Document List Page shall open the Document Viewer Panel in a split layout alongside the list (desktop), or as a modal dialog (mobile), without navigating away.
2. When the user clicks the already-selected row again, the Document List Page shall close the Document Viewer Panel.
3. The selected row shall be visually highlighted to indicate the currently open document.
4. When the Document Viewer Panel is open, the Document List Page shall reduce the width of the list panel to accommodate the viewer panel.

---

### Requirement 8: Live List Refresh After Mutations

**Objective:** As a user, I want the document list to automatically update when a document is deleted, saved, or its tags are changed, so that the list always reflects the current state of the knowledge base.

#### Acceptance Criteria
1. When a document is deleted from the Document Viewer Panel, the Document List Page shall refresh the document list.
2. When a document's Markdown content is saved in the Document Viewer Panel, the Document List Page shall refresh the document list.
3. When a document's tags are updated in the Document Viewer Panel, the Document List Page shall refresh the document list.

---

### Requirement 9: Graceful MDXEditor Error Handling

**Objective:** As a user, I want to be informed when the Markdown editor cannot fully parse the document content, so that I am not silently shown incorrect content.

#### Acceptance Criteria
1. When the MDXEditor encounters a parse error, the editor shall display a non-blocking toast warning message rather than silently failing or logging to the console.

---

### Requirement 10: Chat Page Viewer Panel Default State

**Objective:** As a user, I want the Document Viewer Panel to be hidden by default when I navigate to the Chat page, so that the chat interface is not cluttered by a previously-opened document.

#### Acceptance Criteria
1. When the Chat page mounts, it shall close any open Document Viewer Panel so that no document is shown by default on the Chat page.
