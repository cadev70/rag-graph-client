# Requirements Document

## Project Description (Input)
Add retrieval options (top_k and tags) to the message input component. top_k is a number input. Tags is a combobox with search input, badge-style dropdown items, selected tags shown as removable badges inline in the input, autocomplete filtering, create new tag if not found. Options are sent with each chat request to the RAG server's top_k and tags parameters.

## Introduction
This feature adds a collapsible retrieval options panel to the message input component. It exposes two server-side retrieval parameters — `top_k` (maximum number of retrieved chunks) and `tags` (filter retrieval to chunks tagged with any of the selected values) — directly in the chat UI. The tags input is a custom combobox that fetches available tags from the server, supports filtering/autocomplete, and allows users to create new tags on the fly. Both options are forwarded to the RAG server with each chat request.

## Requirements

### Requirement 1: Collapsible Options Panel
**Objective:** As a user, I want to expand and collapse retrieval options in the message input, so that the default UI remains uncluttered while advanced options are accessible on demand.

#### Acceptance Criteria
1. The MessageInput component shall render a toggle button (distinct icon) alongside the existing send and selection-mode buttons.
2. When the user clicks the toggle button, the MessageInput component shall show the options panel above the textarea within the same bordered container.
3. When the user clicks the toggle button again, the MessageInput component shall hide the options panel.
4. While the options panel is hidden, the MessageInput component shall preserve the current top_k and tags values so they are not lost on collapse.
5. While the streaming is active, the MessageInput component shall disable all options inputs to prevent changes mid-stream.

---

### Requirement 2: top_k Number Input
**Objective:** As a user, I want to set the number of retrieved chunks per query, so that I can control how much context the RAG system uses when answering.

#### Acceptance Criteria
1. The options panel shall include a labeled number input for `top_k`.
2. The top_k input shall accept only positive integers (minimum value: 1).
3. When the top_k input is left blank, the Chat Panel shall omit the `top_k` field from the request, letting the server apply its default.
4. When the top_k input contains a valid positive integer, the Chat Panel shall include `top_k` in the chat request payload sent to the server.
5. If the user enters a non-integer or value less than 1, the MessageInput component shall prevent the invalid value from being submitted.

---

### Requirement 3: Tags Combobox — Layout and Selected State
**Objective:** As a user, I want to see my selected tags as removable badges inside the input field, so that I have a clear, compact view of the active tag filters.

#### Acceptance Criteria
1. The tags combobox shall render as a single interactive field that displays selected tags as inline badges followed by a search input.
2. The tags combobox shall use a placeholder text (e.g., "Search for one or more tags…") when no tags are selected and the input is empty.
3. When a tag is selected, the tags combobox shall display it as a badge inside the input field.
4. When the user clicks the × on a tag badge, the tags combobox shall remove that tag from the selected list.
5. The tags combobox shall support selecting multiple tags simultaneously.

---

### Requirement 4: Tags Combobox — Dropdown and Autocomplete
**Objective:** As a user, I want a dropdown list of available tags that filters as I type, so that I can quickly find and select relevant tags without memorizing them.

#### Acceptance Criteria
1. When the tags input is focused, the tags combobox shall open a dropdown displaying available tags fetched from `GET /v1/documents/tags`.
2. The dropdown shall render each available tag as a styled badge-like item (consistent with the reference design).
3. When the user types in the search input, the tags combobox shall filter the dropdown list to show only tags whose names contain the typed string (case-insensitive).
4. Tags already selected shall not appear in the dropdown list.
5. When the user clicks a tag in the dropdown, the tags combobox shall add it to the selected list and clear the search input.
6. When the user clicks outside the dropdown, the tags combobox shall close the dropdown.

---

### Requirement 5: Tags Combobox — Create New Tag
**Objective:** As a user, I want to create a new tag that does not exist in the server list, so that I can filter by custom tags introduced after the available list was fetched.

#### Acceptance Criteria
1. When the typed search value does not exactly match any available tag and is non-empty, the tags combobox shall display a "Create '[value]'" option at the top of the dropdown.
2. When the user selects the "Create '[value]'" option, the tags combobox shall add the typed value as a new selected tag and clear the search input.
3. The newly created tag shall be treated identically to server-fetched tags for filtering and removal purposes.
4. If the typed search value exactly matches an existing available tag (case-insensitive), the tags combobox shall not show the "Create" option.

---

### Requirement 6: Tags Combobox — Server Tag Fetching
**Objective:** As a user, I want the available tag list to be loaded from the server automatically, so that I see real indexed tags without manual configuration.

#### Acceptance Criteria
1. When the options panel is opened for the first time in a session, the tags combobox shall fetch available tags from `GET /v1/documents/tags`.
2. While the tag list is loading, the tags combobox shall show a loading indicator inside the dropdown.
3. If the fetch succeeds with an empty list, the tags combobox shall show an empty state message in the dropdown (e.g., "No tags available").
4. If the fetch fails, the tags combobox shall show an error state in the dropdown and allow the user to continue entering tags manually.
5. The tags combobox shall not re-fetch the tag list on subsequent open/close cycles within the same session (cached after first load).

---

### Requirement 7: Chat Request Integration
**Objective:** As a user, I want the selected top_k and tags options to be automatically included in every chat request I send, so that the RAG server applies my filters without extra steps.

#### Acceptance Criteria
1. The Chat Panel shall extend the `ChatRequest` payload to support optional `top_k` (number) and `tags` (string array) fields, matching the server schema.
2. When the user sends a message, the Chat Panel shall include the current `top_k` value in the request only if a valid positive integer is set.
3. When the user sends a message, the Chat Panel shall include the current `tags` array in the request only if at least one tag is selected.
4. When no options are set, the Chat Panel shall send the request with only `session_id` and `query`, preserving existing behavior.
5. The `useSSEStream` hook shall accept optional `top_k` and `tags` parameters in its `startStream` function and forward them to the streaming API call.
6. The existing retry mechanism shall re-use the same `top_k` and `tags` values from the original failed request.
