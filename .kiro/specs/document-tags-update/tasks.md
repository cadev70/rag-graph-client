# Implementation Plan

- [x] 1. Foundation — type definitions and API layer
- [x] 1.1 (P) Extend type definitions to carry tag data
  - Add an optional `tags` field (`string[]`) to the existing document record type so the field returned by the server is captured rather than discarded
  - Add a new `TagUpdateResponse` type with `doc_id`, `filename`, and `tags` fields to represent the successful PATCH response
  - Verify that existing callers of the document record type compile without change (optional field must not be breaking)
  - This covers req 1.2 as well: no code change is needed in `documentsAPI.get` itself — updating the return type is sufficient for the response to carry tags
  - _Requirements: 1.1, 1.2, 1.6_

- [x] 1.2 (P) Add PATCH support to the API client
  - Extend the shared API client with a body-less `patch` method that follows the same auth-header injection and error-parsing pattern used by the existing `delete` method
  - Confirm the method propagates 401, 403, and 404 as typed errors consistent with other API client methods
  - Does not depend on Task 1.1 — operates on separate file with no type overlap
  - _Requirements: 1.4, 1.5_

- [x] 1.3 Add a tag update method to the documents API
  - Implement `updateTags` on the documents API that encodes the provided tag array as repeated query parameters and calls the new PATCH method from Task 1.2
  - Ensure the empty-array case (zero query params) is handled — it is a valid server call that removes all tags
  - Depends on Tasks 1.1 (TagUpdateResponse type) and 1.2 (patch method) before this can be wired up
  - _Requirements: 1.3_

- [x] 2. Build read-only tag display in DocumentTagsSection
  - Create the new `DocumentTagsSection` sub-component in the `document-viewer/` directory, accepting a `docId` prop
  - On mount and whenever `docId` changes, fetch the document metadata and extract the tags array; reset all local state on each new `docId` to prevent stale data when switching documents
  - Render each tag as a read-only badge when tags are present; render a "No tags" placeholder when the array is empty
  - Suppress the entire tags section (render nothing) when the metadata fetch fails — content display must not be blocked
  - Do not render the tags section while the fetch is in progress
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 3. Add admin-only tag editing mode
- [x] 3.1 Implement the admin-gated edit control and mode toggle
  - Use the existing role hook to check admin status; render an edit button alongside the tag badges only for admin users; non-admin users see no editing control
  - Entering edit mode switches the display from read-only badges to an editable state pre-populated with the document's current tags
  - Render Save and Cancel buttons when in edit mode; both are visible only during edit mode and hidden in read-only mode (Save is disabled with a loading indicator during the save request — wired in Task 4)
  - Cancelling edit mode discards all changes and restores the original tag display without making any API call
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 3.2 Integrate the tag combobox and available-tags hook in edit mode
  - Mount the existing `TagsCombobox` component in edit mode, wired to the working-copy tag state
  - Trigger the available-tags fetch only when the admin enters edit mode for the first time (lazy load)
  - Pass the available tags, loading flag, and fetch-error flag to the combobox using the same props interface used in `MessageInput`
  - Allow the admin to create and apply a custom tag not present in the suggestions, consistent with existing combobox behaviour
  - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [x] 4. Implement the tag save submission flow
  - When the admin submits, call the tag update API with the current combobox selection; disable the Save and Cancel buttons and show a loading indicator on Save while the request is in-flight
  - On success, exit edit mode and update the displayed tags from the value returned by the server response (not from local state), then show a success toast
  - On any failure, stay in edit mode, re-enable both buttons, and display an inline error message; use a specific "permission denied" message for 403 errors
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

- [x] 5. Wire DocumentTagsSection into the document viewer panel
  - Insert the new tags section between the existing header controls and the document content body in `DocumentViewerContent`, passing the active document ID as the only prop
  - Wrap the insertion with a null-check guard (`{activeDocId && <DocumentTagsSection docId={activeDocId} />}`) — `activeDocId` is `string | null` in `DocumentViewerContent` even though the outer panel guard makes null impossible at runtime
  - Render the section regardless of the content-loading status so tag display and content loading are independent
  - Verify that download, expand/collapse, and close controls continue to behave identically with the section present
  - Confirm the section renders correctly in the mobile modal layout without requiring explicit layout changes
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [x] 6. Tests
- [x] 6.1 (P) Unit tests for the API layer changes
  - Test that `updateTags` builds the correct query string for multiple tags, a single tag, and an empty array
  - Test that the PATCH method on the API client sends the correct HTTP verb with no request body
  - Test that 403 and 404 responses are surfaced as typed errors with the correct status codes
  - _Requirements: 1.2, 1.3, 1.4, 1.5_

- [x] 6.2 (P) Component tests for DocumentTagsSection
  - Test read-only mode: badges render for a document with tags; placeholder renders for a document with no tags; section is absent while fetching and when fetch fails
  - Test admin gate: edit button is present for admin role and absent for non-admin role
  - Test edit mode: Cancel restores original tags and makes no API call; combobox is pre-populated with current tags on edit entry
  - Can be implemented independently of Task 6.1 as it operates on a separate component with mocked API calls
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 6.3 Integration tests for the complete tag update flow
  - Verify the full save round-trip: edit mode opens, tags are changed, Save is clicked, API mock resolves, edit mode closes, updated badges are shown, success toast appears
  - Verify error recovery: API mock rejects, inline error is displayed, Save and Cancel are re-enabled, edit mode remains active
  - Verify document-switch behaviour: enter edit mode on document A, switch to document B, confirm edit mode is exited and tags reload for the new document
  - Depends on both 6.1 and 6.2 being complete to avoid shared mock conflicts
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.1, 5.2, 5.3, 5.4_
