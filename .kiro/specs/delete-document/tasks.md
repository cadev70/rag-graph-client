# Implementation Plan

- [x] 1. Create the DocumentDeleteButton sub-component
- [x] 1.1 Add an admin-gated delete trigger button
  - Create a new component file in the `document-viewer/` sub-component directory
  - Render a Trash2 icon button only when the current user has the admin role
  - Import and use the role hook to check `isAdmin`; return nothing for non-admin users
  - Apply the same ghost/icon-size button styling as the existing header toolbar buttons (h-7 w-7)
  - Accept `docId` and `filename` as typed props; never use `any`
  - _Requirements: 1.1, 1.2, 5.1, 5.3_

- [x] 1.2 Build the confirmation dialog with filename display and cancel/confirm actions
  - Track dialog open/close state and an in-flight deletion guard as local component state
  - Open the Radix UI Dialog when the delete button is clicked
  - Display the document `filename` prop inside the dialog body so the admin can verify the target
  - Include a descriptive message explaining the action is irreversible
  - Provide a "Cancel" action that closes the dialog and resets state without taking any further action
  - Disable the "Delete" confirm button while the deletion request is in progress
  - _Requirements: 2.1, 2.2, 2.3, 2.5_

- [x] 1.3 Implement the delete API call with full error handling
  - On confirm, call the existing `documentsAPI.delete(docId)` and set the in-flight guard before the call
  - On success (200): call `closeDocument()` from the viewer store to reset all viewer state, then show a success toast
  - Treat a 404 response as a soft success (document already gone): follow the same close + success toast path
  - On 403: show an error toast with a permission-denied message; keep the dialog open and re-enable the confirm button
  - On any other error (5xx, network): show an error toast with a retry suggestion; keep the dialog open and re-enable the confirm button
  - Parse errors using the existing `isApiError()` type guard and check `err.status` for specific codes
  - _Requirements: 2.4, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4, 5.2_

- [x] 2. (P) Enhance the 404 error experience in the document viewer
  - Add the role hook to `DocumentViewerContent` to obtain the `isAdmin` flag
  - In the existing error render branch, add a conditional check for `errorStatus === 404`
  - When 404: display "This document no longer exists." as the primary error message instead of the generic API error detail
  - When 404 and `isAdmin`: append a contextual hint such as "It may have been deleted by another administrator."
  - The Retry button is already suppressed for 404 (existing behavior) — verify this remains intact
  - The download button is already disabled when `status !== 'ready'` — verify it remains naturally suppressed during error states
  - This task modifies only the error body section of `DocumentViewerContent`; the header section is untouched
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [x] 3. Wire the delete button into the viewer header
  - Import `DocumentDeleteButton` into `DocumentViewerPanel.tsx`
  - Mount `<DocumentDeleteButton docId={activeDocId} filename={activeFilename} />` in the header toolbar, positioned between the Download button and the Expand/Collapse button
  - Only render `DocumentDeleteButton` when `status === 'ready'`; since `activeDocId` and `activeFilename` are typed `string | null` in the store, use a type guard or non-null assertion inside the `status === 'ready'` branch where both are guaranteed non-null
  - Change the Download button's render condition from `disabled={status !== 'ready'}` to a conditional render (only rendered when `status === 'ready'`), so it is hidden rather than just disabled on 404 error states
  - Confirm `DocumentDeleteButton` and the updated Download button are included in both the desktop aside layout and the mobile Dialog layout (both use the same `header` variable)
  - Depends on Task 1 (component must exist); run after Task 2 to avoid merge conflicts on the same file
  - _Requirements: 1.1, 1.3, 6.5_

- [x] 4. Write tests
- [x] 4.1 Unit test the DocumentDeleteButton component
  - Verify the component renders nothing when the user is not an admin
  - Verify the delete button is visible and the dialog is initially closed when the user is an admin
  - Verify the confirmation dialog opens when the delete button is clicked
  - Verify the filename is displayed inside the confirmation dialog
  - Verify the confirm button is disabled while the deletion request is in progress
  - Verify that on API success the viewer store's `closeDocument` is called and a success toast is shown
  - Verify that a 404 API response is treated as success (same close + toast behavior)
  - Verify that a 403 API response shows a permission error toast and the dialog remains open with the button re-enabled
  - Verify that a 5xx API response shows a generic error toast and the dialog remains open with the button re-enabled
  - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4, 5.1, 5.2, 5.3_

- [ ]* 4.2 Integration and E2E test the full delete and 404 flows
  - Integration: admin opens the viewer, clicks delete, confirms — verify the viewer closes and the document is absent from the list
  - Integration: admin clicks delete, API returns 5xx — verify the viewer stays open, the dialog is re-enabled, and the error toast appears
  - Integration: non-admin opens the viewer — verify no delete button is rendered
  - E2E: simulate a stale source link (document removed from backend) — verify the viewer shows "This document no longer exists." with no action buttons
  - E2E: admin clicks a stale source link — verify the admin-specific hint is visible in the error state
  - _Requirements: 1.1, 1.2, 3.1, 4.3, 6.1, 6.4, 6.5_
