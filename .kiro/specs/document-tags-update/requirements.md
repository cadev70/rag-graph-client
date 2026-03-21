# Requirements Document

## Project Description (Input)
Add update tags feature to the document viewer panel in the rag-graph-client. The document viewer currently shows document details and source citations inline. We need to add a UI for admins to update document tags in-place without re-uploading. This corresponds to a new PATCH /v1/documents/{doc_id} API endpoint on the server that accepts query parameters for tags. The update tags UI should integrate cleanly into the existing document viewer panel.

## Introduction

This feature extends the document viewer panel to allow admin users to view and update document tags in-place. Currently the panel only renders document content; there is no way to inspect or modify a document's tags from within the viewer. The PATCH `/v1/documents/{doc_id}` endpoint already exists on the server. The client must expose it through a tag editing UI gated behind the existing `isAdmin` role check, reusing the existing `TagsCombobox` component and `useRole` hook patterns already established in `DocumentList` and `DocumentsPage`.

---

## Requirements

### Requirement 1: Document Tags API Integration

**Objective:** As a frontend developer, I want the documents API client and type system to support tag retrieval and tag updates, so that the document viewer can display and mutate tags through typed, consistent API calls.

#### Acceptance Criteria

1. The Document Viewer UI shall extend `DocumentRecord` with an optional `tags?: string[]` field to represent tag data returned by the server.
2. When `documentsAPI.get(docId)` returns a response, the Document Viewer UI shall parse and expose the `tags` array from the response payload.
3. The Document Viewer UI shall expose a `updateTags(docId: string, tags: string[])` method on `documentsAPI` that sends `PATCH /v1/documents/{docId}` with tags passed as repeated `tags` query parameters.
4. If the server returns a 404, the Document Viewer UI shall surface a typed API error with `status: 404` to the caller.
5. If the server returns a 403, the Document Viewer UI shall surface a typed API error with `status: 403` to the caller.
6. The Document Viewer UI shall expose a `TagUpdateResponse` type with fields `doc_id: string`, `filename: string`, and `tags: string[]` to represent the successful PATCH response.

---

### Requirement 2: Tag Display in Document Viewer Panel

**Objective:** As a user, I want to see the current tags assigned to an open document, so that I can understand what tags are associated with it before deciding to edit them.

#### Acceptance Criteria

1. When a document is opened in the viewer panel and the document record includes a non-empty `tags` array, the Document Viewer UI shall render each tag as a read-only badge below the document header.
2. When a document is opened in the viewer panel and the document record has no tags (i.e., the `tags` field is absent or an empty array), the Document Viewer UI shall render a placeholder text indicating no tags are assigned.
3. While a document record is being fetched, the Document Viewer UI shall not render the tags section until data is available.
4. The Document Viewer UI shall fetch document metadata (including tags) via `documentsAPI.get(docId)` each time a new `activeDocId` is set in the viewer store.
5. If the `documentsAPI.get(docId)` call fails, the Document Viewer UI shall silently suppress the tags section rather than blocking the document content display.

---

### Requirement 3: Admin-Only Tag Editing UI

**Objective:** As an admin user, I want to edit document tags directly from the document viewer panel, so that I can update tag assignments without leaving the viewer or re-uploading the file.

#### Acceptance Criteria

1. Where the authenticated user has `role === 'admin'`, the Document Viewer UI shall render an edit button or inline control alongside the tags display to enter tag editing mode.
2. Where the authenticated user does not have `role === 'admin'`, the Document Viewer UI shall not render any tag editing control.
3. When an admin activates tag editing mode, the Document Viewer UI shall replace the read-only tag badges with the existing `TagsCombobox` component pre-populated with the document's current tags.
4. While in tag editing mode, the Document Viewer UI shall display a Save button and a Cancel button.
5. When the admin clicks Cancel in tag editing mode, the Document Viewer UI shall discard changes and restore the read-only tags display without calling the API.
6. The Document Viewer UI shall use the `useRole()` hook to determine admin status, consistent with the pattern used in `DocumentList` and `DocumentsPage`.

---

### Requirement 4: Tag Update Submission

**Objective:** As an admin user, I want to save updated tags for a document, so that the changes are persisted on the server and immediately reflected in the viewer.

#### Acceptance Criteria

1. When an admin clicks Save in tag editing mode, the Document Viewer UI shall call `documentsAPI.updateTags(docId, tags)` with the current tag selection.
2. While the tag update request is in-flight, the Document Viewer UI shall disable the Save and Cancel buttons and display a loading indicator on the Save button.
3. When the tag update request succeeds, the Document Viewer UI shall exit editing mode and display the updated tags returned in the server response.
4. When the tag update request succeeds, the Document Viewer UI shall display a brief success notification (e.g., toast) confirming the tags were saved.
5. If the tag update request fails with any error, the Document Viewer UI shall remain in editing mode, display an inline error message, and re-enable the Save and Cancel buttons.
6. If the tag update request fails with a 403 error, the Document Viewer UI shall display a message indicating the user does not have permission to update tags.

---

### Requirement 5: Available Tags Population

**Objective:** As an admin user editing tags, I want the tag combobox to offer existing tags as suggestions, so that I can apply consistent tags without having to type them from scratch.

#### Acceptance Criteria

1. When the admin enters tag editing mode, the Document Viewer UI shall load the list of available tags via the existing `useAvailableTags` hook.
2. While available tags are loading, the Document Viewer UI shall render the `TagsCombobox` in a functional state and show a loading indicator within the combobox.
3. The Document Viewer UI shall allow the admin to create and apply a custom tag string not present in the available tags list, consistent with the existing `TagsCombobox` behavior.
4. The Document Viewer UI shall pass the available tags to `TagsCombobox` using the same props interface used in `MessageInput`.

---

### Requirement 6: Integration with Existing Document Viewer Layout

**Objective:** As a user, I want the tag display and editing controls to fit naturally within the document viewer panel, so that the panel remains clean and consistent with its existing design.

#### Acceptance Criteria

1. The Document Viewer UI shall render the tags section between the panel header (filename / action buttons) and the document content body.
2. The Document Viewer UI shall not alter the behaviour of the existing header controls (download, expand/collapse, close) when the tags section is present.
3. While the viewer is in the mobile modal layout, the Document Viewer UI shall render the tags section in a vertically stacked arrangement appropriate for the narrower viewport.
4. The Document Viewer UI shall use existing shadcn/ui primitives (`Badge`, `Button`, `Combobox`) and Tailwind utility classes consistent with the rest of the panel, without introducing new third-party dependencies.
