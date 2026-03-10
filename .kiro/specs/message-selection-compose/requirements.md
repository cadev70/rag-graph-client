# Requirements Document

## Project Description (Input)
Create a feature that allow user to select request or response bubble messages, append thoses contents one by one with a new line in between. and put the final result to the message input textarea.

## Introduction
This feature enables users to select one or more message bubbles (user requests or assistant responses) from the chat history, then compose their text contents — appended in selection order, separated by blank lines — into the message input textarea for further editing or reuse.

## Requirements

### Requirement 1: Message Bubble Selection Toggle
**Objective:** As a user, I want to click on a message bubble to select or deselect it, so that I can choose which messages to include in my composed input.

#### Acceptance Criteria
1. While selection mode is active, when the user clicks on a message bubble, the Chat UI shall toggle that message's selected state.
2. The Chat UI shall allow selecting both user (request) and assistant (response) message bubbles while selection mode is active.
3. While one or more messages are selected, the Chat UI shall display a visible selection indicator (e.g., checkmark or highlight) on each selected bubble.
4. When the user clicks an already-selected message bubble, the Chat UI shall deselect it and remove its selection indicator.
5. The Chat UI shall support selecting multiple message bubbles independently in any order.

### Requirement 2: Selection Order Tracking
**Objective:** As a user, I want the selection to remember the order in which I picked messages, so that the composed result reflects my intended sequence.

#### Acceptance Criteria
1. The Chat UI shall record the order in which messages are selected, starting from 1.
2. When the user deselects a message, the Chat UI shall remove it from the ordered sequence and renumber remaining selections accordingly.
3. While messages are selected, the Chat UI shall display the selection order number on each selected bubble.

### Requirement 3: Compose Selected Messages into Textarea
**Objective:** As a user, I want a compose action that appends all selected message contents into the input textarea, so that I can reuse or edit combined message text.

#### Acceptance Criteria
1. When the user triggers the compose action, the Chat UI shall concatenate the content of all selected messages in selection order, separated by a blank line (`\n\n`) between each.
2. When the compose action is triggered, the Chat UI shall place the composed result into the message input textarea.
3. If the message input textarea already contains text, the Chat UI shall append the composed result after the existing text, separated by a blank line.
4. When the compose action is triggered, the Chat UI shall clear all current message selections.
5. When the compose action is triggered, the Chat UI shall focus the message input textarea.

### Requirement 4: Selection Mode Toggle Button
**Objective:** As a user, I want a toggle button in the message input footer to enter and exit selection mode, so that I have a clear and accessible way to activate the feature.

#### Acceptance Criteria
1. The Chat UI shall render a selection mode toggle button in the message input footer, positioned between the textarea and the send button.
2. When the user clicks the toggle button while selection mode is inactive, the Chat UI shall activate selection mode and update the button to an active/highlighted state.
3. When the user clicks the toggle button while selection mode is active, the Chat UI shall deactivate selection mode, clear all selections, and return the button to its default state.
4. While selection mode is active, the Chat UI shall display a compose/append action button (e.g., a floating bar or inline button) that is only visible when one or more messages are selected.
5. When the user clicks the compose action button, the Chat UI shall execute the compose action defined in Requirement 3.
6. The Chat UI shall display the count of currently selected messages in or near the compose action button.

### Requirement 5: Clear All Selections
**Objective:** As a user, I want to cancel my current selection without composing, so that I can start over or exit selection mode.

#### Acceptance Criteria
1. While one or more messages are selected, the Chat UI shall provide a clear/cancel control to deselect all messages at once.
2. When the user activates the clear control, the Chat UI shall deselect all selected messages and hide the compose action bar.
3. If the user sends a new message while messages are selected, the Chat UI shall automatically clear all selections.
