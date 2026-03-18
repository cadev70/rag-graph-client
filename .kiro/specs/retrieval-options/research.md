# Research & Design Decisions

---
**Purpose**: Capture discovery findings, architectural investigations, and rationale that inform the technical design.

---

## Summary
- **Feature**: `retrieval-options`
- **Discovery Scope**: Extension — adding a collapsible options panel and a new `TagsCombobox` component to the existing React chat UI
- **Key Findings**:
  - `Popover` and `Command` are installable via `pnpm dlx shadcn@latest add popover command`; they provide accessible keyboard navigation (cmdk) and portal-based rendering — preferred over a custom dropdown.
  - The existing `apiClient.get<T>()` utility covers the `GET /documents/tags` call with auth headers and error handling already wired.
  - The `useSSEStream` hook owns retry logic and must store the last-used `RetrievalOptions` in a ref so retries replay the same parameters.

---

## Research Log

### Integration Points in Existing Codebase
- **Context**: Needed to identify which files to modify and where new components fit.
- **Sources Consulted**: Direct file inspection of `MessageInput.tsx`, `ChatPanel.tsx`, `useSSEStream.ts`, `agentAPI.ts`, `documentsAPI.ts`, `apiClient.ts`, `types/index.ts`.
- **Findings**:
  - `onSend: (query: string) => void` in `MessageInputProps` must be widened to include `RetrievalOptions`.
  - `useSSEStream.startStream(sessionId, query)` call site exists in `ChatPanel.handleSend` and in the retry block; both must be updated.
  - `agentAPI.stream` accepts a `ChatRequest` object directly; extending the type is sufficient — no API layer changes needed beyond the type.
  - `documentsAPI` uses `apiClient.get<T>()` consistently; adding `tags()` follows the same pattern.
- **Implications**: Changes are additive (optional fields, widened callback); no breaking changes to existing behaviour.

### Dropdown Component Availability
- **Context**: Tags combobox requires a dropdown; checked whether shadcn `Popover` or `Command` are present or installable.
- **Sources Consulted**: `src/components/ui/` directory listing; shadcn docs for [Popover](https://ui.shadcn.com/docs/components/popover) and [Command](https://ui.shadcn.com/docs/components/command).
- **Findings**: Not yet installed, but available via `pnpm dlx shadcn@latest add popover command`. `Command` depends on `cmdk`; `Popover` on `@radix-ui/react-popover`. Both are MIT-licensed and compatible with the existing Radix/shadcn setup. Portal-based rendering eliminates z-index and overflow-clipping concerns.
- **Implications**: Install both primitives; `TagsCombobox` uses `Popover` (open/close, portal) + `Command` (input, list, items, empty state, keyboard navigation). This replaces the originally considered custom dropdown entirely.

### Server Tag Fetch Endpoint
- **Context**: Verified shape of `GET /v1/documents/tags` response.
- **Sources Consulted**: `rag_server/api/routers/documents.py`, `rag_server/api/schemas.py`.
- **Findings**: Returns `{ tags: string[] }` via `TagListResponse` Pydantic model. Endpoint is user-or-admin authenticated.
- **Implications**: Response maps directly to a new `TagListResponse` interface in `types/index.ts`; `documentsAPI.tags()` returns `Promise<TagListResponse>`.

---

## Architecture Pattern Evaluation

| Option | Description | Strengths | Risks / Limitations | Decision |
|--------|-------------|-----------|---------------------|----------|
| Options state in `MessageInput` | `MessageInput` owns `topK`, `tags`, `showOptions`; passes them up via `onSend(query, options)` | Encapsulates UI state; ChatPanel stays focused on orchestration | Retry in ChatPanel loses options unless stored | **Selected** |
| Options state in `ChatPanel` | ChatPanel owns options; passes down as props | Retry can directly access options | Props proliferation; ChatPanel grows in responsibility | Rejected |
| Separate `RetrievalOptionsContext` | Context provider holds options | Global access without prop drilling | Overkill for two fields | Rejected |

---

## Design Decisions

### Decision: Options state ownership
- **Context**: `onSend` callback crosses the MessageInput/ChatPanel boundary; retry in ChatPanel needs access to the last-used options.
- **Alternatives Considered**:
  1. State in `MessageInput`, passed up via widened `onSend` — ChatPanel stores the last options in a local state variable for retry.
  2. State in `ChatPanel`, passed down as props.
- **Selected Approach**: State in `MessageInput`; `ChatPanel.handleSend` captures `options` from the callback and stores them in `useState` for retry use.
- **Rationale**: Keeps `MessageInput` self-contained and avoids prop drilling; the retry pattern (storing last-known params) is already used for `sessionId` and `query` in `useSSEStream`.
- **Trade-offs**: ChatPanel adds one more piece of state (`lastOptions`), but it is narrow and bounded.
- **Follow-up**: Verify retry uses the correct `lastOptions` ref on reconnect.

### Decision: Tag fetch timing (lazy vs. eager)
- **Context**: Deciding when to call `GET /documents/tags`.
- **Alternatives Considered**:
  1. Lazy: fetch when options panel first opens; cache in component state.
  2. Eager: fetch on `ChatPanel` mount.
- **Selected Approach**: Lazy fetch in `MessageInput` when `showOptions` first becomes `true`; result cached in local state for the session lifetime.
- **Rationale**: Avoids unnecessary network calls for users who never open the options panel.
- **Trade-offs**: Slight delay on first open; mitigated by showing a loading indicator inside the dropdown.

### Decision: shadcn Popover + Command for TagsCombobox
- **Context**: Tags combobox requires a searchable dropdown with keyboard navigation and accessible open/close behaviour.
- **Alternatives Considered**:
  1. Install shadcn `Popover` + `Command` — portal rendering, keyboard navigation via cmdk, accessible.
  2. Custom `position: absolute` dropdown — no new dependencies, but requires manual keyboard nav and risks z-index / overflow clipping.
- **Selected Approach**: shadcn `Popover` + `Command`.
- **Rationale**: Consistent with the project's existing shadcn/Radix UI pattern; portal rendering eliminates clipping risk; cmdk handles all keyboard interactions (arrow keys, Enter, Escape) out of the box; installation is `pnpm dlx shadcn@latest add popover command`.
- **Trade-offs**: Adds two new packages (`cmdk`, `@radix-ui/react-popover`), but both align with the project's Radix dependency tree.
- **Follow-up**: Run install command as a separate task step before implementing `TagsCombobox`.

---

## Risks & Mitigations
- **Retry options mismatch** — if the user changes options between a failed attempt and a retry, the retry uses stale options. Mitigation: store `lastOptions` in a `useRef` inside `useSSEStream` alongside existing `sessionId` and `query` references.
- **Dropdown clipping** — eliminated by using `Popover` portal rendering; no longer a risk.
- **Empty tag list on fresh install** — no tags ingested yet returns `{ tags: [] }`. Mitigation: show "No tags available" empty state; user can still type and create tags.
