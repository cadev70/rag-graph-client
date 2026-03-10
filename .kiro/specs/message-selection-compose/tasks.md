# Implementation Plan

- [x] 1. Implement the message selection hook
- [x] 1.1 Build selection mode and ordered message tracking logic
  - Create a dedicated hook that manages whether selection mode is on or off
  - Track which messages have been selected and in what order (a stable ordered list by selection time)
  - Implement toggle logic: selecting a message adds it to the end of the list; selecting it again removes it and the remaining entries preserve their relative order
  - Expose a helper that returns a 1-based position number for a given message ID, or undefined if not selected
  - Turning selection mode off must also clear all selections
  - _Requirements: 1.1, 1.4, 1.5, 2.1, 2.2, 4.2, 4.3_

- [x] 1.2 Implement the compose text function
  - Add a pure function to the hook that accepts the full message history array and returns a single string
  - Filter the history to only the selected messages, preserving the selection order (not the original message order)
  - Join each message's content with a blank line (`\n\n`) as separator
  - Return an empty string when nothing is selected
  - _Requirements: 3.1, 3.4_

- [x] 2. Build the ComposeBar component (P)
  - Create a new presentational component that renders a compact action bar
  - Accept the count of currently selected messages, a compose callback, and a clear callback as props
  - Display the selected message count clearly (e.g. "2 selected")
  - Render a "Compose" button that triggers the compose callback
  - Render a clear/cancel button (×) that triggers the clear callback
  - Return null (render nothing) when selected count is zero — this is how the bar shows and hides
  - _Requirements: 4.4, 4.5, 4.6, 5.1, 5.2_

- [x] 3. Extend MessageBubble with selection UI (P)
  - Add optional selection-related props to the bubble: whether selection mode is active, the bubble's current selection order number (1-based, undefined if not selected), and a callback to notify the parent when the bubble is clicked
  - When selection mode is active, make the whole bubble clickable and show a pointer cursor
  - When the bubble is selected (order number is defined), display the order number as a numeric badge overlaid on the bubble and apply a visible highlight ring or border
  - When selection mode is active but the bubble is not selected, render a subtle visual cue (e.g. dimmed or outlined) so the user knows it is selectable
  - Clicking a bubble in selection mode calls the parent callback with the message ID; clicking outside selection mode has no new effect
  - Existing copy button behaviour must remain unchanged
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.3_

- [x] 4. Extend MessageInput with controlled value and selection toggle button (P)
  - Remove the internally-owned textarea value state; accept `value` and `onValueChange` as props so the parent can read and write the textarea content
  - Accept `selectionMode` (boolean) and `onToggleSelectionMode` (callback) as new props
  - Add a toggle button between the textarea and the send/stop button
  - Style the toggle button with an active/highlighted appearance when selection mode is on, and a default appearance when off
  - Auto-resize and keyboard handling must continue to work correctly with the now-controlled value
  - Expose or forward a ref for the textarea so the parent can call focus on it after a compose action
  - _Requirements: 3.5, 4.1, 4.2_

- [x] 5. Wire the selection feature together in ChatPanel
- [x] 5.1 Lift textarea value state and integrate the selection hook
  - Move textarea value state (`value`, `setValue`) from `MessageInput` up to `ChatPanel`
  - Instantiate the selection hook and destructure all its returned values
  - Update `handleSend` to read from the lifted value and call `clearSelection` after dispatching the message, so in-flight selections are discarded on send
  - Pass `value`, `onValueChange`, `selectionMode`, and `onToggleSelectionMode` down to `MessageInput`
  - _Requirements: 3.2, 3.3, 5.3_

- [x] 5.2 Connect bubble selection to each MessageBubble
  - Thread `selectionMode`, `selectionIndex` (looked up via `getSelectionIndex`), and `onSelect` (wrapped in a stable callback) down to each rendered `MessageBubble`
  - Ensure `onSelect` calls `toggleMessage` with the message ID
  - Memoize the callback appropriately so `MessageBubble`'s existing `memo` wrapper is not defeated
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 5.3 Add ComposeBar and implement the compose action
  - Render `ComposeBar` between the message list scroll area and `MessageInput`, passing `selectedIds.length`, an `onCompose` handler, and an `onClear` handler
  - `onCompose`: call the hook's compose function with the current history, then append the result to the textarea value (prefix with `\n\n` when the textarea already has text), call `clearSelection`, and focus the textarea
  - `onClear`: call `clearSelection`
  - The bar naturally appears and disappears based on the count, driven by `ComposeBar`'s own null-return logic
  - _Requirements: 3.2, 3.3, 3.4, 3.5, 4.4, 4.5, 4.6, 5.1, 5.2_

- [x] 6. Add unit and integration tests
- [x] 6.1 (P) Unit-test the selection hook
  - Cover `toggleMessage`: adds a new ID, removes an existing ID, and preserves relative order of remaining IDs after removal
  - Cover `toggleSelectionMode`: activating sets mode on; deactivating sets mode off and clears selection
  - Cover `getSelectionIndex`: returns the correct 1-based position, returns undefined for an unselected ID
  - Cover `composeText`: correct order, correct `\n\n` separator, empty string when nothing selected
  - _Requirements: 1.4, 1.5, 2.1, 2.2, 3.1_

- [x] 6.2 (P) Unit-test ComposeBar
  - Renders null when `selectedCount` is 0
  - Renders count label, compose button, and clear button when `selectedCount` > 0
  - Clicking compose invokes `onCompose`; clicking clear invokes `onClear`
  - _Requirements: 4.4, 4.6, 5.1, 5.2_

- [x]* 6.3 (P) Integration-test the full compose flow via ChatPanel
  - Activate selection mode → select two bubbles → click compose → verify textarea contains both contents joined by `\n\n`
  - Compose with pre-existing textarea text → verify result is appended with `\n\n` separator, not overwritten
  - Send a message while selections exist → verify all selections are cleared after send
  - Toggle selection mode off → verify selections cleared and compose bar hidden
  - _Requirements: 3.2, 3.3, 3.4, 3.5, 5.3_
