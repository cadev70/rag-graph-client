# Requirements Document

## Project Description (Input)
Add delete document feature on document viewer

## Introduction
This feature adds the ability for admin users to delete a document directly from the document viewer panel, and ensures all users see a clear, graceful error when clicking a link to a document that no longer exists. Currently, document deletion is only available from the `DocumentList` admin view, and the viewer has no specific handling for 404 responses. This feature closes both gaps: admins get a contextual delete action, and all users get a meaningful error state instead of a broken viewer.

## Requirements

### Requirement 1: Delete Action Availability
**Objective:** As an admin user, I want a delete button visible in the document viewer panel, so that I can delete the currently viewed document without leaving the viewer.

#### Acceptance Criteria
1. When a document is open in the document viewer and the authenticated user has the `admin` role, the Document Viewer shall display a delete button in the viewer header or toolbar.
2. While the authenticated user does not have the `admin` role, the Document Viewer shall not render the delete button.
3. The Document Viewer shall display the delete button only when a document is actively loaded (i.e., `activeDocId` is set and content has been fetched).

---

### Requirement 2: Delete Confirmation Dialog
**Objective:** As an admin user, I want a confirmation dialog before deletion is executed, so that accidental deletions are prevented.

#### Acceptance Criteria
1. When the admin user clicks the delete button, the Document Viewer shall display a confirmation dialog describing the irreversible nature of the action.
2. The confirmation dialog shall display the document filename so the user can verify which document will be deleted.
3. When the user clicks "Cancel" in the confirmation dialog, the Document Viewer shall close the dialog and take no further action.
4. When the user clicks "Delete" in the confirmation dialog, the Document Viewer shall initiate the delete API call.
5. While the delete API call is in progress, the Document Viewer shall disable the "Delete" button in the dialog to prevent duplicate submissions.

---

### Requirement 3: Successful Deletion Behavior
**Objective:** As an admin user, I want the UI to reflect a successful deletion immediately, so that I have clear feedback and am not left viewing a deleted document.

#### Acceptance Criteria
1. When the delete API call succeeds, the Document Viewer shall close the viewer panel automatically.
2. When the delete API call succeeds, the Document Viewer shall display a success toast notification confirming the document was deleted.
3. When the delete API call succeeds, the Document Viewer shall reset its internal state (clear `activeDocId` and `activeFilename`).

---

### Requirement 4: Deletion Error Handling
**Objective:** As an admin user, I want clear error feedback when deletion fails, so that I understand what happened and can retry or take corrective action.

#### Acceptance Criteria
1. If the delete API call returns a server error (5xx), the Document Viewer shall display an error toast notification informing the user that deletion failed.
2. If the delete API call returns a forbidden error (403), the Document Viewer shall display an error message indicating the user lacks permission to delete the document.
3. If the delete API call fails for any reason, the Document Viewer shall keep the viewer panel open so the user can retry or navigate away manually.
4. If the delete API call fails for any reason, the Document Viewer shall re-enable the "Delete" button in the confirmation dialog so the user can retry.

---

### Requirement 5: Access Control
**Objective:** As a system owner, I want deletion to be restricted to admin users at both the UI and API level, so that unauthorized users cannot delete documents.

#### Acceptance Criteria
1. The Document Viewer shall only render the delete affordance when `useRole().isAdmin` returns `true`.
2. When a non-admin user directly calls the delete endpoint, the backend API shall return a 403 Forbidden response (existing backend behavior; the UI shall handle this gracefully per Requirement 4.2).
3. The Document Viewer shall not expose any delete functionality to unauthenticated users.

---

### Requirement 6: Non-Existent Document Handling
**Objective:** As a user, I want the system to handle a missing document gracefully when I click a file link that no longer exists, so that I receive a clear explanation instead of a broken or empty viewer.

#### Acceptance Criteria
1. When a user clicks a source citation or file link and the content API returns a 404 Not Found response, the Document Viewer shall display an inline error message indicating the document no longer exists.
2. If the document content fetch returns a 404 error, the Document Viewer shall not display a spinner indefinitely or leave the viewer in a blank/broken state.
3. If the document content fetch returns a 404 error, the Document Viewer shall still display a close button so the user can dismiss the viewer.
4. If the document content fetch returns a 404 error and the authenticated user has the `admin` role, the Document Viewer shall display a contextual message suggesting the document may have been deleted.
5. When the document content fetch returns a 404 error, the Document Viewer shall not render the download button or the delete button (they shall be hidden, not merely disabled), as there is no valid document to act on.
