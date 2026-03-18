# Design Document — retrieval-options

## Overview

**Purpose**: This feature exposes two RAG server retrieval parameters — `top_k` and `tags` — directly in the chat UI, giving users per-message control over how many chunks are retrieved and which tagged documents are searched.

**Users**: Chat users will utilize the collapsible options panel to narrow retrieval scope before sending a message, without interrupting the default zero-configuration flow.

**Impact**: Extends the existing `MessageInput → ChatPanel → useSSEStream → agentAPI` prop chain with an optional `RetrievalOptions` payload. All changes are additive; existing behaviour is fully preserved when the panel is left closed or empty.

### Goals
- Add a collapsible options panel inside `MessageInput` exposing `top_k` (number input) and `tags` (combobox).
- Forward options through `ChatPanel` → `useSSEStream` → `agentAPI` as part of every `ChatRequest`.
- Provide a `TagsCombobox` with inline badge display, autocomplete filtering, and create-new-tag support.

### Non-Goals
- Persisting options across sessions or page reloads (in-scope for a future enhancement).
- Implementing a custom dropdown — shadcn `Popover` + `Command` are used instead.
- Server-side tag management (create/delete at ingest level) — out of scope.

---

## Architecture

### Existing Architecture Analysis

The current data flow is a straight vertical chain:

```
MessageInput.onSend(query)
  → ChatPanel.handleSend(query)
    → useSSEStream.startStream(sessionId, query)
      → agentAPI.stream({ session_id, query })
        → POST /v1/agent/stream  (SSE)
```

Each layer passes only `sessionId` and `query`. The `ChatRequest` type in `types/index.ts` mirrors the server schema exactly.

### Architecture Pattern & Boundary Map

```mermaid
graph TB
    subgraph MessageInput
        OptionsToggle[Options Toggle Button]
        OptionsPanel[Options Panel]
        TopKInput[top_k Number Input]
        TagsCombobox[TagsCombobox]
        Textarea[Textarea]
    end

    subgraph ChatPanel
        HandleSend[handleSend]
        LastOptions[lastOptions state]
        RetryBlock[Retry Block]
    end

    subgraph useSSEStream
        StartStream[startStream]
        OptionsRef[optionsRef]
    end

    subgraph AgentAPI
        StreamCall[agentAPI.stream]
    end

    subgraph DocumentsAPI
        TagsFetch[documentsAPI.tags]
    end

    RAGServer[RAG Server POST agent/stream]
    TagsEndpoint[RAG Server GET documents/tags]

    TagsCombobox -->|fetch on first open| TagsFetch
    TagsFetch --> TagsEndpoint

    OptionsToggle --> OptionsPanel
    OptionsPanel --> TopKInput
    OptionsPanel --> TagsCombobox

    MessageInput -->|onSend query + RetrievalOptions| HandleSend
    HandleSend --> LastOptions
    HandleSend -->|startStream sessionId query options| StartStream
    RetryBlock -->|startStream sessionId query lastOptions| StartStream
    StartStream --> OptionsRef
    StartStream -->|ChatRequest with top_k and tags| StreamCall
    StreamCall --> RAGServer
```

**Key decisions**:
- `RetrievalOptions` state lives in `MessageInput`; `ChatPanel` captures it in `lastOptions` for retry.
- `TagsCombobox` fetches available tags lazily (on first panel open) via `documentsAPI.tags()` and caches the result in local state.
- `TagsCombobox` built on shadcn `Popover` + `Command` — portal rendering, cmdk keyboard navigation, consistent with the project's Radix UI stack.

### Technology Stack

| Layer | Choice | Role in Feature | Notes |
|-------|--------|-----------------|-------|
| UI Components | React + Tailwind CSS (existing) | Options panel, top_k input, TagsCombobox | — |
| Combobox Dropdown | shadcn `Popover` + `Command` (new) | Portal-rendered dropdown with search, filtering, keyboard nav | Install: `pnpm dlx shadcn@latest add popover command`; adds `cmdk` + `@radix-ui/react-popover` |
| Icons | lucide-react (existing) | Options toggle (`SlidersHorizontal`), remove tag (`X`) | Already a project dependency |
| Badges | shadcn `Badge` (existing) | Selected tag display inside combobox trigger and dropdown items | `variant="secondary"` |
| HTTP Client | `apiClient.get<T>()` (existing) | Fetch `GET /documents/tags` | Auth headers already handled |
| Type System | TypeScript (existing) | `RetrievalOptions`, `ChatRequest` extension, `TagListResponse` | No `any` types |

---

## System Flows

### Message Send with Options

```mermaid
sequenceDiagram
    participant User
    participant MessageInput
    participant ChatPanel
    participant useSSEStream
    participant agentAPI

    User->>MessageInput: clicks Send
    MessageInput->>ChatPanel: onSend(query, RetrievalOptions)
    ChatPanel->>ChatPanel: setLastOptions(options)
    ChatPanel->>useSSEStream: startStream(sessionId, query, options)
    useSSEStream->>useSSEStream: store options in optionsRef
    useSSEStream->>agentAPI: stream(ChatRequest)
    agentAPI-->>useSSEStream: SSE events
```

### Tag Fetch Flow

```mermaid
sequenceDiagram
    participant User
    participant MessageInput
    participant TagsCombobox
    participant documentsAPI
    participant RAGServer

    User->>MessageInput: opens options panel
    MessageInput->>TagsCombobox: renders with fetchTags trigger
    TagsCombobox->>TagsCombobox: check cache (first open only)
    TagsCombobox->>documentsAPI: tags()
    documentsAPI->>RAGServer: GET /v1/documents/tags
    RAGServer-->>documentsAPI: TagListResponse
    documentsAPI-->>TagsCombobox: string[]
    TagsCombobox->>TagsCombobox: cache in availableTags state
    TagsCombobox-->>User: dropdown shows available tags
```

---

## Requirements Traceability

| Requirement | Summary | Components | Interfaces | Flows |
|-------------|---------|------------|------------|-------|
| 1.1–1.5 | Collapsible options panel | `MessageInput` | `MessageInputProps.onSend` | — |
| 2.1–2.5 | top_k number input | `MessageInput` (options panel) | `RetrievalOptions.topK` | Send flow |
| 3.1–3.5 | Inline badge display + removal | `TagsCombobox` | `TagsComboboxProps` | — |
| 4.1–4.6 | Dropdown, autocomplete, filtering | `TagsCombobox` | `TagsComboboxProps` | Tag fetch flow |
| 5.1–5.4 | Create new tag | `TagsCombobox` | `TagsComboboxProps` | — |
| 6.1–6.5 | Server tag fetch + caching | `useAvailableTags`, `documentsAPI` | `useAvailableTags`, `documentsAPI.tags()`, `TagListResponse` | Tag fetch flow |
| 7.1–7.6 | ChatRequest integration + retry | `ChatPanel`, `useSSEStream`, `agentAPI`, `types` | `ChatRequest`, `UseSSEStreamResult` | Send flow |

---

## Components and Interfaces

### Summary Table

| Component | Layer | Intent | Req Coverage | Key Dependencies | Contracts |
|-----------|-------|--------|--------------|------------------|-----------|
| `TagsCombobox` | UI | Combobox for tag selection with inline badges, autocomplete, and create-new | 3, 4, 5, 6 | `Badge` (P1) | State |
| `MessageInput` | UI | Extends existing input with collapsible options panel | 1, 2, 3–6 (via TagsCombobox) | `TagsCombobox` (P0), `useAvailableTags` (P0) | State |
| `useAvailableTags` | Hook | Lazy-fetches and caches the server tag list; owns loading and error state | 6.1–6.5 | `documentsAPI` (P0) | Service |
| `useSSEStream` | Hook | Extends `startStream` with optional `RetrievalOptions`; stores for retry | 7.5, 7.6 | `agentAPI` (P0) | Service |
| `ChatPanel` | Orchestrator | Captures options from `onSend`; forwards to stream; stores for retry | 7.1–7.4 | `useSSEStream` (P0) | — |
| `documentsAPI` | API Client | Adds `tags()` method for `GET /documents/tags` | 6.1–6.5 | `apiClient` (P0) | API |
| `types/index.ts` | Types | Extends `ChatRequest`; adds `RetrievalOptions`, `TagListResponse` | 7.1, 6.5 | — | — |

---

### UI Layer

#### `TagsCombobox`

| Field | Detail |
|-------|--------|
| Intent | Combobox that renders selected tags as inline removable badges, shows a filtered dropdown of server-fetched tags, and supports creating new tags |
| Requirements | 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.1, 5.2, 5.3, 5.4, 6.1, 6.2, 6.3, 6.4, 6.5 |

**Responsibilities & Constraints**
- Renders a flex-wrap container styled as an input (border, focus-ring) containing selected tag badges and a bare text input.
- Built on shadcn `Popover` (open/close, portal rendering) + `Command` (search input, list, items, empty state, keyboard navigation via cmdk).
- `PopoverTrigger` renders the badge+display area; `PopoverContent` wraps the `Command` panel.
- `CommandInput` drives the search; `CommandList` renders filtered items and `CommandEmpty`.
- Filtering is case-insensitive substring match against `availableTags`, excluding already-selected tags — delegated to cmdk's built-in filtering via `CommandItem value` prop.
- "Create 'x'" option rendered as a separate `CommandGroup` below available tags when `inputValue.trim()` is non-empty and has no exact case-insensitive match.
- Fetches available tags once (lazy, on first render) via `onFetchTags` callback and caches them for the component lifetime.

**Dependencies**
- Inbound: `MessageInput` — renders and controls via props (P0)
- External: `Popover`, `PopoverTrigger`, `PopoverContent` (shadcn/radix) — dropdown portal (P0)
- External: `Command`, `CommandInput`, `CommandList`, `CommandItem`, `CommandEmpty`, `CommandGroup` (shadcn/cmdk) — search and list (P0)
- External: `Badge` (shadcn), `X` icon (lucide-react) — badge and remove button rendering (P1)

**Contracts**: State [x]

##### Props Interface
```typescript
interface TagsComboboxProps {
  value: string[]
  onChange: (tags: string[]) => void
  disabled?: boolean
  availableTags: string[]
  loading: boolean
  fetchError: boolean
}
```

##### State Management
- `inputValue: string` — current search/type-ahead text; reset to `''` after a tag is added.
- `open: boolean` — controlled via `Popover`'s `open` / `onOpenChange` props; click-outside and Escape handling are provided by Radix UI automatically.

**Implementation Notes**
- Keyboard navigation (arrow keys, Enter, Escape) is handled by cmdk's `Command` primitive — no manual implementation needed.
- `Backspace` on empty `CommandInput` removes the last selected tag — this is a custom `onKeyDown` handler on `CommandInput`.
- `TagsCombobox` has no direct API dependency; it receives `availableTags`, `loading`, and `fetchError` as props from `MessageInput` (which obtains them from `useAvailableTags`).
- Portal rendering by `Popover` eliminates z-index and overflow-clipping risks.

---

#### `MessageInput` (modified)

| Field | Detail |
|-------|--------|
| Intent | Extends the existing message input with a toggleable options panel containing `top_k` and `TagsCombobox` |
| Requirements | 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5 |

**Responsibilities & Constraints**
- Owns `showOptions: boolean`, `topK: string`, `tags: string[]` state.
- Consumes `useAvailableTags(showOptions)` to obtain `availableTags`, `loading`, and `fetchError` — no direct API dependency.
- Calls `onSend(query, { topK: topK ? Number(topK) : undefined, tags })` on send; omits `topK` field when blank.
- Options inputs are disabled while `isStreaming`.

**Dependencies**
- Inbound: `ChatPanel` — controlled via props (P0)
- Outbound: `TagsCombobox` — renders combobox (P0)
- Outbound: `useAvailableTags` hook — provides tag list, loading, and error state (P0)

**Contracts**: State [x]

##### Updated Props Interface
```typescript
interface RetrievalOptions {
  topK?: number
  tags?: string[]
}

interface MessageInputProps {
  value: string
  onValueChange: (value: string) => void
  status: StreamStatus
  sessionExpired: boolean
  onSend: (query: string, options: RetrievalOptions) => void
  onStop: () => void
  selectionMode: boolean
  onToggleSelectionMode: () => void
  textareaRef?: React.RefObject<HTMLTextAreaElement>
}
```

**Implementation Notes**
- Options panel is rendered inside the existing bordered container (`rounded-2xl border`), above the textarea, as a `<div>` that conditionally mounts (not `visibility: hidden`) to avoid layout shift when hidden.
- `top_k` input: `<input type="number" min="1" step="1">` with `parseInt` validation on change; store as `string` to handle blank/intermediate states cleanly.
- Toggle button: `SlidersHorizontal` icon from lucide-react; applies `bg-primary/10 text-primary` when active, matching the existing `ListChecks` pattern.

---

### Hook Layer

#### `useAvailableTags` (new)

| Field | Detail |
|-------|--------|
| Intent | Lazy-fetches the server tag list on first enable, caches the result, and exposes loading and error state |
| Requirements | 6.1, 6.2, 6.3, 6.4, 6.5 |

**Responsibilities & Constraints**
- Accepts an `enabled: boolean` parameter; triggers the fetch the first time `enabled` becomes `true`.
- Caches the result in a ref so subsequent enable/disable cycles do not re-fetch.
- Exposes `availableTags: string[]`, `loading: boolean`, `fetchError: boolean`.

**Dependencies**
- Outbound: `documentsAPI.tags()` — single GET call to retrieve the tag list (P0)

**Contracts**: Service [x]

##### Service Interface
```typescript
interface UseAvailableTagsResult {
  availableTags: string[]
  loading: boolean
  fetchError: boolean
}

function useAvailableTags(enabled: boolean): UseAvailableTagsResult
```
- Preconditions: `enabled` is controlled by `MessageInput` toggling `showOptions`.
- Postconditions: once fetched successfully, `availableTags` is stable for the component lifetime.
- Invariants: fetch is attempted at most once per mount; errors do not block the combobox from accepting manual input.

---

#### `useSSEStream` (modified)

| Field | Detail |
|-------|--------|
| Intent | Extends `startStream` to accept and forward optional `RetrievalOptions`; stores options in a ref for retry |
| Requirements | 7.5, 7.6 |

**Responsibilities & Constraints**
- Stores `options` in `optionsRef` alongside the existing abort controller so retries use the same payload.
- Maps `topK → top_k` and passes `tags` directly when building `ChatRequest`.

**Dependencies**
- Outbound: `agentAPI.stream(ChatRequest)` — streams SSE (P0)

**Contracts**: Service [x]

##### Updated Service Interface
```typescript
interface UseSSEStreamResult {
  status: StreamStatus
  thinkingDetail: string | null
  partialContent: string
  retryCount: number
  error: string | null
  startStream(sessionId: string, query: string, options?: RetrievalOptions): void
  stopStream(): void
}
```

**Implementation Notes**
- `optionsRef` stores the last `RetrievalOptions` value; the existing `run(attempt)` recursive retry reads from this ref, not from a stale closure.
- `ChatRequest` is constructed as `{ session_id: sessionId, query, ...(options?.topK && { top_k: options.topK }), ...(options?.tags?.length ? { tags: options.tags } : {}) }`.

---

### Orchestration Layer

#### `ChatPanel` (modified)
Summary-only — no new boundary introduced.

Updated `handleSend` stores `options` in `lastOptions` state:
```typescript
const [lastOptions, setLastOptions] = useState<RetrievalOptions>({})

function handleSend(query: string, options: RetrievalOptions) {
  if (!activeSessionId || sessionExpired) return
  setLastOptions(options)
  appendMessage(...)
  clearSelection()
  setInputValue('')
  stream.startStream(activeSessionId, query, options)
}
```

Retry block uses `lastOptions`:
```typescript
stream.startStream(activeSessionId, lastUser.content, lastOptions)
```

---

### API Layer

#### `documentsAPI.tags()` (addition)
Summary-only — follows the existing `apiClient.get<T>()` pattern.

```typescript
tags(): Promise<TagListResponse> {
  return apiClient.get<TagListResponse>('/documents/tags')
}
```

##### API Contract
| Method | Endpoint | Request | Response | Errors |
|--------|----------|---------|----------|--------|
| GET | /v1/documents/tags | — (auth header) | `{ tags: string[] }` | 401 (handled by apiClient) |

---

## Data Models

### Domain Model
`RetrievalOptions` is a value object — no identity, no persistence. It exists only for the duration of a single chat turn.

### Data Contracts & Integration

**Extended `ChatRequest`**:
```typescript
interface ChatRequest {
  session_id: string
  query: string
  top_k?: number    // omitted when blank; server default applies
  tags?: string[]   // omitted when empty; no filter applied
}
```

**New `TagListResponse`**:
```typescript
interface TagListResponse {
  tags: string[]
}
```

**`RetrievalOptions` (shared value type)**:
```typescript
interface RetrievalOptions {
  topK?: number
  tags?: string[]
}
```

`RetrievalOptions` uses camelCase; the mapping to snake_case (`top_k`) happens at the `useSSEStream` → `agentAPI` boundary, keeping UI components free of API naming conventions.

---

## Error Handling

### Error Categories and Responses

**User Errors (input validation)**:
- `top_k` value < 1 or non-integer: `MessageInput` prevents the value from being submitted; field shows a visual invalid state (red border via Tailwind `border-destructive`).
- Duplicate tag creation: `TagsCombobox` silently ignores adding a tag already in the selected list.

**System Errors (tag fetch)**:
- `documentsAPI.tags()` failure: `TagsCombobox` shows a `fetchError` state — "Failed to load tags. Type to add manually." The user can still type and create tags (requirement 6.4).
- Empty tag list: `TagsCombobox` shows "No tags available" in the dropdown; the combobox remains functional for creating new tags.

**Stream errors**: Unchanged from existing error handling in `useSSEStream`; options do not affect retry behaviour.

---

## Testing Strategy

### Unit Tests
- `TagsCombobox`: filtering logic — given `availableTags` and `inputValue`, verify correct dropdown items rendered.
- `TagsCombobox`: create-new logic — verify "Create 'x'" option appears iff no exact match; verify it does not appear on exact match.
- `TagsCombobox`: badge removal — clicking × on a badge removes it from `value`.
- `MessageInput`: `top_k` validation — non-integer or <1 value is rejected on submit.
- `useSSEStream`: `startStream` with options — verifies `ChatRequest` includes `top_k` and `tags` when provided; omits them when not provided.

### Integration Tests
- `ChatPanel` → `useSSEStream` → `agentAPI`: send a message with `topK=5, tags=["legal"]`; verify the mocked `agentAPI.stream` receives `{ top_k: 5, tags: ["legal"] }`.
- `ChatPanel` retry: after a failed stream, verify retry invokes `startStream` with the same `RetrievalOptions` used in the original call.
- `documentsAPI.tags()`: mock `apiClient.get` to return `{ tags: ["legal", "hr"] }`; verify the resolved value matches.

### E2E / UI Tests
- Open options panel → set `top_k=3` → type "le" → select "legal" → send → verify request body contains `top_k: 3, tags: ["legal"]`.
- Create a new tag "custom" (not in server list) → verify it appears as a badge and is included in the request.
- Close and reopen options panel → verify `top_k` and `tags` are preserved.
