# Research & Design Decisions

---
**Purpose**: Capture discovery findings, architectural investigations, and rationale that inform the technical design.

---

## Summary
- **Feature**: `message-selection-compose`
- **Discovery Scope**: Extension (existing React + Zustand + TypeScript SPA)
- **Key Findings**:
  - All required state is UI-local; no Zustand store extension needed.
  - Textarea `value` must be lifted from `MessageInput` to `ChatPanel` to allow external text injection from the compose action.
  - No new npm dependencies required — lucide-react (already installed) provides suitable icons (ListChecks, CheckSquare, etc.).

## Research Log

### Existing Component Integration Points
- **Context**: Identify which components require modification and what new components are needed.
- **Findings**:
  - `MessageBubble` (pure display) — needs selection-mode props added to its interface.
  - `MessageInput` — needs selection toggle button slot and `value`/`onValueChange` props lifted to parent.
  - `ChatPanel` — acts as orchestrator; ideal home for selection state via a dedicated hook.
  - `historyStore` / `sessionStore` — no changes needed; selection is purely ephemeral UI state.
- **Implications**: All changes are contained within `src/components/`. No API or store changes required.

### Textarea Value Ownership
- **Context**: The compose action must inject text into the textarea. Currently `value` is local state in `MessageInput`.
- **Findings**:
  - `MessageInput` owns `value` as internal `useState` today.
  - To allow external text injection, `value` must be controlled from outside.
- **Implications**: Lift `value` and `onValueChange` to `ChatPanel`. MessageInput becomes a fully controlled component.

### Icon Availability
- **Context**: Selection mode toggle and compose buttons need icons.
- **Findings**: `lucide-react` is already a dependency. `ListChecks` or `CheckSquare` for selection toggle; `ChevronsDown` or `Download` for compose; `X` for clear — all available.
- **Implications**: No additional packages needed.

## Architecture Pattern Evaluation

| Option | Description | Strengths | Risks / Limitations | Notes |
|--------|-------------|-----------|---------------------|-------|
| Local hook + prop drilling | `useMessageSelection` hook in ChatPanel, props threaded to children | Simple, no extra stores, easy to test | Slightly more props on MessageBubble | Fits existing pattern (ChatPanel already threads props) |
| Zustand slice | Add `selectionStore` for selection state | Globally accessible, no prop drilling | Overkill for ephemeral UI state; adds persistent state for transient feature | Rejected |
| Context + Provider | React context around chat area | Avoids prop drilling | Adds indirection for a small state surface | Unnecessary for this scope |

**Selected**: Local hook + prop drilling.

## Design Decisions

### Decision: Lift textarea value to ChatPanel
- **Context**: Compose action must append text to the input; MessageInput owns `value` locally today.
- **Alternatives Considered**:
  1. Keep value local; expose imperative `appendText` via `useImperativeHandle` ref.
  2. Lift `value`/`onValueChange` to ChatPanel (controlled input pattern).
- **Selected Approach**: Lift `value` and `onValueChange` to `ChatPanel`.
- **Rationale**: Controlled inputs are idiomatic React. The ChatPanel already orchestrates `onSend` and `onStop`; owning textarea value is a natural extension. Avoids imperative refs.
- **Trade-offs**: Slight increase in ChatPanel state surface; negligible re-render cost.
- **Follow-up**: Verify auto-resize behavior still works after prop lifting.

### Decision: useMessageSelection hook as selection state container
- **Context**: Selection mode, selected IDs, and ordered tracking need to live somewhere accessible to both ChatPanel and its children.
- **Alternatives Considered**:
  1. Inline state in ChatPanel (no hook abstraction).
  2. Dedicated Zustand store slice.
  3. Custom `useMessageSelection` hook.
- **Selected Approach**: `useMessageSelection` hook returning all selection state and actions.
- **Rationale**: Keeps ChatPanel uncluttered. Hook is unit-testable in isolation. Follows existing pattern of `useSSEStream`.
- **Trade-offs**: Adds a new file; minimal overhead.

### Decision: ComposeBar as a separate presentational component
- **Context**: When selection mode is active and ≥1 message is selected, a compose/clear bar is needed above the input.
- **Alternatives Considered**:
  1. Inline in ChatPanel JSX.
  2. Separate `ComposeBar` component.
- **Selected Approach**: `ComposeBar` component.
- **Rationale**: Keeps ChatPanel JSX readable; ComposeBar is self-contained and independently testable.

## Risks & Mitigations
- Auto-resize logic in `MessageInput` uses `textareaRef.current.scrollHeight` — must verify it still works after value lift. Mitigation: preserve `onInput` handler, reset height in `handleSend`.
- `memo()` on `MessageBubble` — adding selection props will change reference equality on every render if objects are created inline. Mitigation: pass only primitives (`selectionMode: boolean`, `selectionIndex: number | undefined`) to preserve memoization.

## References
- Existing pattern: `useSSEStream` hook at `src/hooks/useSSEStream.ts` — hook encapsulates complex state, exposes typed result interface.
- Existing pattern: `ChatPanel` at `src/components/ChatPanel.tsx` — orchestrator component threading props to children.
