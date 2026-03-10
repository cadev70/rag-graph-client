# Design Document — message-selection-compose

## Overview

**Purpose**: This feature delivers message reuse and composition capabilities to chat users, allowing them to select any combination of historical user and assistant messages and merge their contents into the input textarea for further editing.

**Users**: Chat users will utilize this to quickly reference, combine, or re-submit multiple prior messages without manual copy-paste.

**Impact**: Extends the existing `ChatPanel` orchestration layer and `MessageInput` controlled-input contract with no backend or store changes.

### Goals
- Enable multi-select of any message bubble while in selection mode.
- Preserve selection order and display it visually on each selected bubble.
- Append selected content (newline-separated) into the textarea with a single action.
- Toggle selection mode on/off via a dedicated button in the input footer.

### Non-Goals
- Persisting selection state across sessions or page reloads.
- Selecting streaming/in-progress messages.
- Backend API changes or store persistence.
- Drag-to-reorder selections.

## Requirements Traceability

| Requirement | Summary | Components | Interfaces | Flows |
|-------------|---------|------------|------------|-------|
| 1.1 | Click bubble toggles selection while mode active | `MessageBubble`, `useMessageSelection` | `MessageBubbleProps.onSelect` | Selection toggle flow |
| 1.2 | Both user and assistant bubbles selectable | `MessageBubble` | `MessageBubbleProps.selectionMode` | — |
| 1.3 | Visual indicator on selected bubbles | `MessageBubble` | `MessageBubbleProps.selectionIndex` | — |
| 1.4 | Click selected bubble deselects it | `useMessageSelection` | `toggleMessage(id)` | — |
| 1.5 | Multiple bubbles selectable in any order | `useMessageSelection` | `selectedIds: string[]` | — |
| 2.1 | Selection order recorded from 1 | `useMessageSelection` | `selectedIds` ordered array | — |
| 2.2 | Deselect renumbers remaining selections | `useMessageSelection` | `toggleMessage(id)` | — |
| 2.3 | Order number displayed on bubble | `MessageBubble` | `selectionIndex` prop | — |
| 3.1 | Compose concatenates in order with `\n\n` | `useMessageSelection` | `composeText(messages)` | Compose flow |
| 3.2 | Compose result placed into textarea | `ChatPanel`, `MessageInput` | `value`, `onValueChange` | Compose flow |
| 3.3 | Append to existing textarea text | `ChatPanel` | `value` state | Compose flow |
| 3.4 | Compose clears selections | `useMessageSelection` | `clearSelection()` | Compose flow |
| 3.5 | Compose focuses textarea | `MessageInput` | `textareaRef` (internal) | Compose flow |
| 4.1 | Toggle button in input footer between textarea and send | `MessageInput` | `selectionMode`, `onToggleSelectionMode` | — |
| 4.2 | Toggle activates selection mode | `useMessageSelection` | `toggleSelectionMode()` | — |
| 4.3 | Toggle deactivates mode and clears selection | `useMessageSelection` | `toggleSelectionMode()` | — |
| 4.4 | Compose button visible only when mode active + ≥1 selected | `ComposeBar` | `selectedCount` | — |
| 4.5 | Compose button executes compose action | `ComposeBar` | `onCompose` callback | Compose flow |
| 4.6 | Selected count displayed near compose button | `ComposeBar` | `selectedCount` | — |
| 5.1 | Clear control deselects all | `ComposeBar` | `onClear` callback | — |
| 5.2 | Clear hides compose bar | `ComposeBar`, `ChatPanel` | `selectedIds.length` | — |
| 5.3 | Sending a message auto-clears selections | `ChatPanel` | `clearSelection()` in `handleSend` | — |

## Architecture

### Existing Architecture Analysis
- `ChatPanel` is the orchestrator: it holds stream state, renders `MessageBubble` list, `ThinkingIndicator`, `StreamingMessage`, and `MessageInput`.
- `MessageInput` owns textarea value as local state today.
- `MessageBubble` is a `memo`-wrapped pure display component receiving a single `Message` prop.
- `useSSEStream` hook establishes the pattern: complex feature state encapsulated in a hook, result threaded to children via `ChatPanel`.

### Architecture Pattern & Boundary Map

```mermaid
graph TB
    ChatPanel --> useMessageSelection
    ChatPanel --> MessageBubble
    ChatPanel --> ComposeBar
    ChatPanel --> MessageInput
    useMessageSelection --> ChatPanel
    ComposeBar --> ChatPanel
    MessageInput --> ChatPanel
```

**Key decisions**:
- Selection state lives in `useMessageSelection` hook (mirrors `useSSEStream` pattern).
- `ChatPanel` lifts textarea `value` to allow compose injection — `MessageInput` becomes fully controlled.
- `ComposeBar` is shown above `MessageInput` only when `selectionMode && selectedIds.length > 0`.
- `MessageBubble` receives only primitive props (`selectionMode`, `selectionIndex`) to preserve `memo` effectiveness.

### Technology Stack

| Layer | Choice | Role in Feature | Notes |
|-------|--------|-----------------|-------|
| Frontend | React 18 + TypeScript | Component tree, hooks, controlled inputs | No version change |
| Icons | lucide-react (existing) | Selection toggle, compose, clear icons | `ListChecks`, `X`, `ChevronsDown` |
| Styling | Tailwind CSS (existing) | Selection highlight, badge overlay | No new packages |

## System Flows

### Selection Toggle Flow
```mermaid
sequenceDiagram
    actor User
    participant MI as MessageInput
    participant CP as ChatPanel
    participant UMS as useMessageSelection
    participant MB as MessageBubble

    User->>MI: clicks selection toggle button
    MI->>CP: onToggleSelectionMode()
    CP->>UMS: toggleSelectionMode()
    UMS-->>CP: selectionMode = true
    CP-->>MB: selectionMode = true (re-render)
    User->>MB: clicks a message bubble
    MB->>CP: onSelect(messageId)
    CP->>UMS: toggleMessage(messageId)
    UMS-->>CP: selectedIds updated
    CP-->>MB: selectionIndex = 1 (re-render)
```

### Compose Flow
```mermaid
sequenceDiagram
    actor User
    participant CB as ComposeBar
    participant CP as ChatPanel
    participant UMS as useMessageSelection
    participant MI as MessageInput

    User->>CB: clicks Compose button
    CB->>CP: onCompose()
    CP->>UMS: composeText(history)
    UMS-->>CP: composed string
    CP->>CP: setValue(existing + composed)
    CP->>UMS: clearSelection()
    UMS-->>CP: selectedIds = [], selectionMode unchanged
    CP-->>MI: value updated, focus triggered
```

## Components and Interfaces

### Summary Table

| Component | Layer | Intent | Req Coverage | Key Dependencies | Contracts |
|-----------|-------|--------|--------------|------------------|-----------|
| `useMessageSelection` | Hook | Manages selection mode, ordered IDs, compose logic | 1.1–1.5, 2.1–2.3, 3.1, 3.4, 4.2–4.3 | — | State |
| `ComposeBar` | UI | Shows compose/clear controls when selections exist | 4.4–4.6, 5.1–5.2 | `useMessageSelection` (via props) | — |
| `MessageBubble` (extended) | UI | Renders selection state overlay on existing bubble | 1.1–1.4, 2.3 | `useMessageSelection` (via props) | — |
| `MessageInput` (extended) | UI | Adds selection toggle button; becomes controlled | 4.1, 3.5 | `ChatPanel` value state | State |
| `ChatPanel` (extended) | Orchestrator | Lifts value state; wires hook to children; handles compose | 3.2, 3.3, 5.3 | All components above | — |

---

### Hook Layer

#### `useMessageSelection`

| Field | Detail |
|-------|--------|
| Intent | Encapsulates all selection state and operations; exposes typed result interface |
| Requirements | 1.1, 1.4, 1.5, 2.1, 2.2, 3.1, 3.4, 4.2, 4.3 |

**Responsibilities & Constraints**
- Owns `selectionMode: boolean` and `selectedIds: string[]` (ordered by selection time).
- `toggleMessage` appends to or removes from `selectedIds`; removal re-orders by filter (preserving relative order of remaining IDs).
- `composeText` is a pure function: takes the current `Message[]` array, returns the composed string.
- No async side effects; no store writes.

**Contracts**: State [x]

##### State Management

```typescript
interface UseMessageSelectionResult {
  selectionMode: boolean
  selectedIds: string[]                          // ordered by selection sequence
  toggleSelectionMode: () => void
  toggleMessage: (id: string) => void
  clearSelection: () => void                     // deselects all; preserves selectionMode
  getSelectionIndex: (id: string) => number | undefined  // 1-based; undefined = not selected
  composeText: (messages: Message[]) => string   // joins selected messages with \n\n
}
```

- **State model**: `{ selectionMode: boolean; selectedIds: string[] }`
- **toggleSelectionMode**: flips `selectionMode`; when toggling off, also calls `clearSelection`.
- **composeText**: filters `messages` by `selectedIds` order, maps to `content`, joins with `\n\n`.
- **Concurrency**: synchronous React state only; no concurrency concerns.

**Implementation Notes**
- Follow the `useSSEStream` pattern: single hook file at `src/hooks/useMessageSelection.ts`.
- `getSelectionIndex(id)` returns `selectedIds.indexOf(id) + 1` or `undefined` if not found.
- Risk: if `MessageBubble` is wrapped in `memo`, ensure `onSelect` callback reference is stable (use `useCallback` in `ChatPanel`).

---

### UI Layer

#### `ComposeBar`

| Field | Detail |
|-------|--------|
| Intent | Floating action bar shown above the input when selection mode is active and ≥1 message is selected |
| Requirements | 4.4, 4.5, 4.6, 5.1, 5.2 |

**Responsibilities & Constraints**
- Purely presentational; receives all data and callbacks via props.
- Rendered by `ChatPanel` between the `ScrollArea` and `MessageInput`.
- Hidden (not rendered) when `selectedCount === 0`.

**Contracts**: — (presentational only)

##### Props Interface

```typescript
interface ComposeBarProps {
  selectedCount: number
  onCompose: () => void
  onClear: () => void
}
```

**Implementation Notes**
- Render `null` when `selectedCount === 0`.
- Display "Compose N message(s)" label and a clear (`X`) button.

---

#### `MessageBubble` (extended)

| Field | Detail |
|-------|--------|
| Intent | Extends existing bubble to overlay selection state |
| Requirements | 1.1, 1.2, 1.3, 1.4, 2.3 |

**Contracts**: — (presentational)

##### Extended Props Interface

```typescript
interface MessageBubbleProps {
  message: Message
  // Selection extension
  selectionMode?: boolean
  selectionIndex?: number   // 1-based order; undefined = not selected
  onSelect?: (id: string) => void
}
```

**Implementation Notes**
- When `selectionMode` is `true`, clicking the bubble calls `onSelect(message.id)`.
- When `selectionIndex` is defined, render a numeric badge overlay on the bubble.
- When `selectionMode` is `true` and message is selected, apply a ring/highlight class.
- `memo` remains effective because only primitives are added to props.
- Pointer cursor applied when `selectionMode` is active.

---

#### `MessageInput` (extended)

| Field | Detail |
|-------|--------|
| Intent | Becomes a fully-controlled input; adds selection mode toggle button between textarea and send button |
| Requirements | 4.1, 3.5 |

**Contracts**: State [x]

##### Extended Props Interface

```typescript
interface MessageInputProps {
  value: string                        // lifted from internal state
  onValueChange: (value: string) => void
  status: StreamStatus
  sessionExpired: boolean
  onSend: (query: string) => void
  onStop: () => void
  selectionMode: boolean
  onToggleSelectionMode: () => void
  textareaRef?: React.RefObject<HTMLTextAreaElement>  // forwarded for focus
}
```

**Implementation Notes**
- Remove `useState('')` for value; use `value` prop directly.
- `onInput` auto-resize logic unchanged.
- Selection toggle button rendered between `<textarea>` and send/stop button.
- Button uses `variant="ghost"` with active highlight when `selectionMode === true`.
- `textareaRef` forwarded or kept internal; `ChatPanel` calls `textareaRef.current?.focus()` after compose.

---

#### `ChatPanel` (extended)

| Field | Detail |
|-------|--------|
| Intent | Lifts textarea value state; wires `useMessageSelection` to children; triggers compose |
| Requirements | 3.2, 3.3, 3.5, 5.3 |

**Contracts**: — (orchestrator)

**Responsibilities & Constraints**
- Adds `const [inputValue, setInputValue] = useState('')`.
- Instantiates `useMessageSelection()`.
- `handleSend`: uses `inputValue`, resets to `''`, calls `clearSelection()` (req 5.3).
- `handleCompose`: calls `composeText(history)`, appends to `inputValue` with `\n\n` separator if existing text present, then calls `clearSelection()`.
- Passes `textareaRef` to `MessageInput` and calls `textareaRef.current?.focus()` after compose.

## Data Models

### Domain Model
Selection state is fully ephemeral — no persistence, no domain events, no store changes.

```
SelectionState {
  selectionMode: boolean
  selectedIds: string[]   // ordered list of Message.id values
}
```

`Message` (existing, unchanged):
```typescript
interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  grounded?: boolean
  sources?: SourceRef[]
}
```

No new types are added to `src/types/index.ts`.

## Error Handling

### Error Strategy
This feature has no async operations or network calls. Error scenarios are limited to UI edge cases.

### Error Categories and Responses
- **Empty compose**: If `composeText` is called with no selected IDs, it returns `''`; `ChatPanel` skips the append and calls `clearSelection`. No user-visible error.
- **Clipboard unavailable** (existing `handleCopy` behavior): already handled in `MessageBubble`; unchanged.

## Testing Strategy

### Unit Tests
1. `useMessageSelection` — `toggleMessage` adds/removes IDs and maintains order.
2. `useMessageSelection` — `toggleSelectionMode` off also clears selection.
3. `useMessageSelection` — `composeText` joins messages in correct order with `\n\n`.
4. `useMessageSelection` — `getSelectionIndex` returns 1-based index or `undefined`.

### Component Tests
1. `ComposeBar` — renders `null` when `selectedCount === 0`.
2. `ComposeBar` — displays count and calls `onCompose`/`onClear` on button click.
3. `MessageBubble` — renders numeric badge when `selectionIndex` is set.
4. `MessageBubble` — calls `onSelect` on click only when `selectionMode` is `true`.
5. `MessageInput` — toggle button renders with active style when `selectionMode === true`.

### Integration Tests (ChatPanel level)
1. Toggle selection mode on → click two bubbles → click compose → textarea contains both contents joined by `\n\n`.
2. Compose with existing textarea text → result appended with `\n\n` separator.
3. Send message while selections exist → selections cleared after send.
4. Toggle selection mode off → all selections cleared, compose bar hidden.
