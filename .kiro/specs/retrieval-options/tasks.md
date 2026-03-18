# Implementation Plan

## Tasks

- [x] 1. Install shadcn Popover and Command primitives
  - Run `pnpm dlx shadcn@latest add popover command` to scaffold both component files
  - Confirm `src/components/ui/popover.tsx` and `src/components/ui/command.tsx` are created
  - Verify `cmdk` and `@radix-ui/react-popover` appear in `package.json`
  - _Requirements: 4.1, 4.2_

- [x] 2. Extend shared types and the documents API client
- [x] 2.1 Add the shared retrieval types and extend the chat request shape
  - Add a `RetrievalOptions` value type with optional `topK` (number) and `tags` (string array) fields
  - Extend `ChatRequest` with optional `top_k` (number) and `tags` (string array), matching the server schema exactly
  - Add `TagListResponse` with a `tags` string array field to cover the `GET /documents/tags` response
  - _Requirements: 7.1_

- [x] 2.2 Add a tag-list fetch method to the documents API client
  - Add a `tags()` method that calls `GET /documents/tags` and returns the tag list
  - Follow the existing `apiClient.get<T>()` pattern so auth headers and error handling are applied automatically
  - _Requirements: 6.1, 6.5_

- [x] 3. (P) Extend the streaming hook to forward retrieval options
  - Update `startStream` to accept an optional `RetrievalOptions` parameter after `query`
  - Store the options in an internal ref alongside session and query so the retry loop can replay the same request
  - Build the outgoing `ChatRequest` with `top_k` only when a valid positive integer is present and `tags` only when the array is non-empty
  - Ensure the public hook result type reflects the updated `startStream` signature
  - _Requirements: 7.5, 7.6_

- [x] 4. (P) Build the TagsCombobox component
- [x] 4.1 Render the combobox trigger with inline selected-tag badges
  - Create a `TagsCombobox` component that accepts `value`, `onChange`, `disabled`, `availableTags`, `loading`, `fetchError`, and `onFetchTags` props
  - Render a flex-wrap container styled as an input field: show each selected tag as a `Badge` (secondary variant) with an `X` remove button, followed by a display span showing the placeholder when no tags are selected
  - Wire the `X` button to remove the corresponding tag from the selected list
  - Apply disabled styling when the `disabled` prop is true
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 4.2 Add the dropdown with search input and filtered tag list
  - Wrap the trigger in a `Popover` with controlled `open` / `onOpenChange`; render the search and list inside `PopoverContent`
  - Place a `Command` inside `PopoverContent` containing `CommandInput` for search and `CommandList` for results
  - Render each available tag (excluding already-selected ones) as a `CommandItem` styled with a `Badge`; use the tag name as the cmdk `value` prop so built-in filtering applies
  - Wire item selection to add the tag to the selected list and clear the search input
  - Show `CommandEmpty` with "No tags available" when the fetched list is empty and no search text is present
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

- [x] 4.3 Implement the create-new-tag option
  - When the search input is non-empty and no fetched tag is an exact case-insensitive match, render a separate `CommandGroup` at the bottom with a `CommandItem` labelled `Create "x"`
  - Selecting this item adds the typed value as a new tag and clears the search input
  - Treat the newly created tag identically to fetched tags for removal and request inclusion
  - When an exact match exists, suppress the create option
  - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [x] 4.4 Build the useAvailableTags hook and wire loading and error states into TagsCombobox
  - Create a `useAvailableTags(enabled)` hook that triggers `documentsAPI.tags()` the first time `enabled` is `true`, caches the result, and returns `availableTags`, `loading`, and `fetchError`
  - The fetch must fire at most once per mount; subsequent enable/disable cycles use the cached result
  - Pass `availableTags`, `loading`, and `fetchError` as props into `TagsCombobox` (no direct API call inside the component)
  - While `loading` is true, render a loading indicator inside `CommandList`
  - When `fetchError` is true, show an error message ("Failed to load tags — type to add manually") and keep the combobox functional for manual entry and create-new-tag
  - When `availableTags` is an empty array and there is no error, show "No tags available" via `CommandEmpty`
  - Add a `Backspace` handler on `CommandInput`: when the input is empty, remove the last selected tag
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [x] 5. Add the retrieval options panel to MessageInput
- [x] 5.1 Add the options toggle button and collapsible panel
  - Add a `SlidersHorizontal` icon button to the existing button row, styled consistently with the `ListChecks` selection-mode button (active highlight when `showOptions` is true)
  - Conditionally render the options panel inside the bordered container, above the textarea, when `showOptions` is true
  - Preserve `topK` and `tags` state when the panel is collapsed and restored when reopened
  - Disable all option inputs while `isStreaming` is true
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 5.2 Add the top_k number input to the options panel
  - Render a labelled number input inside the options panel; store value as a string to handle blank and intermediate states
  - Accept only positive integers (minimum 1); display a red border when the current value is invalid
  - Leave the field blank by default; blank value signals "use server default" and omits `top_k` from the request
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 5.3 Integrate TagsCombobox and useAvailableTags into the options panel
  - Call `useAvailableTags(showOptions)` inside `MessageInput` to obtain `availableTags`, `loading`, and `fetchError`
  - Render `TagsCombobox` in the options panel, passing `tags`, `onChange`, `disabled`, `availableTags`, `loading`, and `fetchError`
  - `MessageInput` has no direct import of `documentsAPI` — all fetch logic is encapsulated in the hook
  - _Requirements: 6.1, 6.5_

- [x] 5.4 Update the send callback to include retrieval options
  - Change the `onSend` prop signature to pass both the query string and a `RetrievalOptions` object containing the current `topK` (as a number, omitted if blank or invalid) and `tags` (omitted if empty)
  - Ensure the send and keyboard-submit paths both use the updated callback
  - _Requirements: 7.2, 7.3, 7.4_

- [x] 6. Wire retrieval options through ChatPanel to the stream
- [x] 6.1 Update ChatPanel to capture and forward options on send
  - Update `handleSend` to accept the `RetrievalOptions` argument from the updated `onSend` callback
  - Store the options in a `lastOptions` state variable and pass them to `startStream`
  - _Requirements: 7.2, 7.3, 7.4_

- [x] 6.2 Preserve options for the retry path
  - Update the retry button handler to pass `lastOptions` to `startStream` so failed requests are replayed with the same `top_k` and `tags`
  - _Requirements: 7.6_

- [x] 7. Add automated tests
- [x] 7.1 (P) Write unit tests for TagsCombobox behaviour
  - Test that the filtered list excludes already-selected tags and matches substrings case-insensitively
  - Test that the "Create" option appears only when no exact match exists and disappears on an exact match
  - Test that clicking the `X` badge removes the tag from the selected list
  - Test that `Backspace` on an empty input removes the last selected tag
  - _Requirements: 3.4, 4.3, 4.4, 5.1, 5.4_

- [x] 7.2 (P) Write unit tests for top_k validation and integration tests for the options flow
  - Test that a blank `top_k` omits the field from the outgoing request
  - Test that a valid integer includes `top_k` in the request; test that a non-integer or value < 1 is rejected
  - Test that `startStream` includes `top_k` and `tags` in the `ChatRequest` when provided, and omits them when not
  - Test that `ChatPanel` retry passes `lastOptions` to `startStream`
  - _Requirements: 2.3, 2.4, 2.5, 7.2, 7.3, 7.4, 7.5, 7.6_
