# Design Document — react-agentic-loop-client

## Overview

This feature adapts the Chat Client to the server's ReAct agentic loop upgrade. The server now emits a new `thinking` SSE event with `step: "reasoning"` at the start of each loop iteration, and the same step types (`retrieving`, `generating`, etc.) may repeat multiple times within a single turn. The client currently discards the structured `step` field and resolves step icons via fragile substring scanning of the free-text `detail` field — neither `reasoning` nor repeated steps are handled correctly.

**Purpose**: Propagate `ThinkingEvent.step` through the SSE state pipeline into `ThinkingIndicator` and replace the substring-scan icon lookup with a deterministic exact-match lookup.

**Users**: End users who submit queries to the chat interface will see an accurate, real-time thinking indicator that cycles through all ReAct loop iterations.

**Impact**: Three files modified (`useSSEStream.ts`, `ThinkingIndicator.tsx`, `ChatPanel.tsx`); one existing test updated; one new component test file added. API contract (`agentAPI.ts`, `types/index.ts`) unchanged.

### Goals

- Surface `reasoning` as a named step with a distinct icon in `ThinkingIndicator`.
- Fix icon resolution to use the structured `step` field, not free-text substring matching.
- Propagate `thinkingStep` through `useSSEStream` state and `ChatPanel` props to `ThinkingIndicator`.
- Ensure every `thinking` SSE event updates the indicator immediately regardless of repetition.

### Non-Goals

- Changes to `agentAPI.ts` or `types/index.ts` — `ThinkingEvent` already carries `step: string`.
- Server-side changes to the SSE contract.
- Internationalisation of step label text (detail text comes from the server as-is).
- Persisting thinking step history across turns.
- Adding icons for pre-existing unnamed steps (e.g., `generating`, `reranking`) — those steps already fall back to the spinner and are out of scope for this upgrade.

---

## Requirements Traceability

| Requirement | Summary | Components | Flows |
|-------------|---------|------------|-------|
| 1.1 | `reasoning` step renders distinct icon and detail | `ThinkingIndicator` | Thinking event flow |
| 1.2 | `Brain` icon for `reasoning` step | `ThinkingIndicator` | — |
| 1.3 | Unknown steps fall back to spinner | `ThinkingIndicator` | — |
| 1.4 | No `thinking` event suppressed | `useSSEStream` | — |
| 2.1 | `thinkingStep` propagated from SSE through hook to component | `useSSEStream`, `ChatPanel`, `ThinkingIndicator` | Thinking event flow |
| 2.2 | Icon lookup by exact match on `thinkingStep` | `ThinkingIndicator` | — |
| 2.3 | `thinkingStep` reset to null on `done`; indicator hidden by status check on `idle`/`error` | `useSSEStream` | — |
| 2.4 | `ThinkingIndicator` hidden when both `thinkingStep` and `thinkingDetail` are null | `ThinkingIndicator` | — |
| 3.1 | Indicator updates immediately on each thinking event | `useSSEStream` → `ThinkingIndicator` | Thinking event flow |
| 3.2 | Multi-step iteration (reasoning→retrieving→reasoning→done) visible in sequence | `useSSEStream` → `ThinkingIndicator` | ReAct loop sequence — covered by manual smoke test only |
| 3.3 | No de-duplication of same-step events | `useSSEStream` | — |
| 4.1 | Stream reads to `done`/`error`; no fixed count | `useSSEStream` (unchanged) | — |
| 4.2 | `grounded`/`sources` from `done` payload only | `useSSEStream` (unchanged) | — |
| 4.3 | `thinkingStep`/`thinkingDetail` cleared on `done` | `useSSEStream` | — |
| 4.4 | `routing` step handled as spinner fallback | `ThinkingIndicator` | — |

---

## Architecture

### Existing Architecture

The SSE event pipeline is a linear prop-drilled chain:

```
agentAPI.stream → onThinking(ThinkingEvent) → useSSEStream state → ChatPanel → ThinkingIndicator
```

`ThinkingEvent` already carries both `step` (structured identifier) and `detail` (human-readable text). Currently only `detail` is forwarded; `step` is discarded after the `agentAPI` callback boundary.

### Architecture Pattern & Boundary Map

```mermaid
graph LR
    SSE[SSE Stream] --> agentAPI
    agentAPI -->|ThinkingEvent step plus detail| useSSEStream
    useSSEStream -->|thinkingStep plus thinkingDetail| ChatPanel
    ChatPanel -->|thinkingStep plus thinkingDetail| ThinkingIndicator
    ThinkingIndicator -->|STEP_ICONS lookup by step| UI[Rendered icon plus text]
```

**Architecture Integration**:
- Selected pattern: Prop-drilling extension — adds `thinkingStep` alongside the existing `thinkingDetail` in the same pipeline stage.
- Domain/feature boundary: Change is entirely within the stream state → presentation layer; no store, API, or domain layer changes.
- Existing patterns preserved: `useSSEStream` state shape, `ThinkingIndicatorProps` interface, `STEP_ICONS` map, `ChatPanel` prop forwarding.
- New components: None — three existing files modified.
- Steering compliance: `useSSEStream` owns stream state; `ThinkingIndicator` is a presentation component; both follow existing structure conventions.

### Technology Stack

| Layer | Choice / Version | Role in Feature |
|-------|-----------------|-----------------|
| UI / Icons | `lucide-react ^0.469.0` (existing) | `Brain` icon for `reasoning` step — confirmed available |
| State | React `useState` in `useSSEStream` (existing) | Add `thinkingStep: string \| null` field |
| Types | `@/types` barrel (existing) | `ThinkingEvent.step: string` already defined — no change |

---

## System Flows

### Thinking Event Flow (ReAct loop — multi-iteration)

```mermaid
sequenceDiagram
    participant Server as SSE Server
    participant API as agentAPI
    participant Hook as useSSEStream
    participant Panel as ChatPanel
    participant Ind as ThinkingIndicator

    Server->>API: thinking step=reasoning detail=Deciding next action
    API->>Hook: onThinking ev
    Hook->>Hook: setState thinkingStep=reasoning thinkingDetail=Deciding next action
    Hook->>Panel: stream.thinkingStep stream.thinkingDetail
    Panel->>Ind: thinkingStep=reasoning thinkingDetail=Deciding next action
    Note over Ind: Brain icon plus detail text rendered

    Server->>API: thinking step=retrieving detail=Searching documents
    API->>Hook: onThinking ev
    Hook->>Hook: setState thinkingStep=retrieving thinkingDetail=Searching documents
    Ind-->>Ind: updates to Search icon plus new detail

    Server->>API: done answer=... grounded=true sources=...
    API->>Hook: onDone ev
    Hook->>Hook: setState status=done thinkingStep=null thinkingDetail=null
    Note over Ind: ThinkingIndicator hidden
```

Key decision: Every `onThinking` call unconditionally overwrites `thinkingStep` and `thinkingDetail` — no guards, no de-duplication (satisfies 3.3).

---

## Components and Interfaces

### Component Summary

| Component | Layer | Intent | Req Coverage | Key Dependencies | Contracts |
|-----------|-------|--------|--------------|-----------------|-----------|
| `useSSEStream` | Hook | Add `thinkingStep` to state; propagate from SSE event | 1.4, 2.1, 2.3, 3.1, 3.3, 4.1–4.3 | `agentAPI` (P0) | State |
| `ThinkingIndicator` | Presentation | Add `reasoning` icon; switch to exact-match step lookup | 1.1–1.3, 2.2, 2.4, 3.2, 4.4 | `useSSEStream` state via props (P0), `lucide-react` (P0) | State |
| `ChatPanel` | Composition | Pass `stream.thinkingStep` as new prop | 2.1 | `useSSEStream` (P0), `ThinkingIndicator` (P0) | — |

---

### Hook Layer

#### `useSSEStream`

| Field | Detail |
|-------|--------|
| Intent | Extend `SSEStreamState` with `thinkingStep: string \| null`; set it from `ev.step` on every `onThinking` call; clear it in all terminal transitions |
| Requirements | 1.4, 2.1, 2.3, 3.1, 3.3, 4.1–4.3 |

**Responsibilities & Constraints**

- `thinkingStep` is the structured step identifier from `ThinkingEvent.step` (e.g., `"reasoning"`, `"retrieving"`).
- Set `thinkingStep` unconditionally on every `onThinking` invocation — no guards against repeats (satisfies 3.3 / 1.4).
- Clear `thinkingStep: null` in the initial reset at stream start and in the `onDone` handler — these are the only places `thinkingDetail` is also cleared.
- `stopStream` and `onError` do not clear `thinkingStep` (they use `...prev`); `ThinkingIndicator` already hides for `idle` and `error` via its status guard, so the non-null value has no visible effect.

**Dependencies**

- Inbound: `agentAPI.onThinking(ThinkingEvent)` — `ev.step` and `ev.detail` (P0)
- Outbound: React `useState` — writes `SSEStreamState` (P0)

**Contracts**: State [✓]

##### State Management

```typescript
interface SSEStreamState {
  status: StreamStatus
  thinkingStep: string | null   // new — structured step identifier from ThinkingEvent.step
  thinkingDetail: string | null // existing — human-readable text from ThinkingEvent.detail
  partialContent: string
  retryCount: number
  error: string | null
}

interface UseSSEStreamResult extends SSEStreamState {
  startStream(sessionId: string, query: string, options?: RetrievalOptions): void
  stopStream(): void
}
```

- `thinkingStep` initial value: `null`
- `thinkingStep` on `onThinking`: `ev.step` (string; no validation — unknown values fall back to spinner in `ThinkingIndicator`)
- `thinkingStep` on `onDone` / terminal error: `null`

**Implementation Notes**

- `onThinking` update: `setState(prev => ({ ...prev, status: 'thinking', thinkingStep: ev.step, thinkingDetail: ev.detail }))`
- The initial reset block and `onDone` state block already list `thinkingDetail: null`; add `thinkingStep: null` to those same objects.
- No other changes to `useSSEStream`.

---

### Presentation Layer

#### `ThinkingIndicator`

| Field | Detail |
|-------|--------|
| Intent | Accept `thinkingStep` prop; resolve icon by exact-match lookup; render `Brain` icon for `reasoning` step |
| Requirements | 1.1–1.3, 2.2, 2.4, 3.2, 4.4 |

**Responsibilities & Constraints**

- Add `thinkingStep: string | null` to `ThinkingIndicatorProps`.
- Replace the substring scan (`thinkingDetail.toLowerCase().includes(k)`) with `STEP_ICONS[thinkingStep ?? '']`.
- Add `reasoning: <Brain className="h-3.5 w-3.5" />` to `STEP_ICONS`.
- Guard: `if (!thinkingDetail) return null` remains (satisfies 2.4 — if detail is absent there is nothing to show).
- Fallback: when `STEP_ICONS[thinkingStep ?? '']` is `undefined`, render `<Loader2 className="h-3.5 w-3.5 animate-spin" />` (satisfies 1.3, 4.4).

**Dependencies**

- Inbound: `thinkingStep: string | null` and `thinkingDetail: string | null` from `ChatPanel` (P0)
- External: `lucide-react` `Brain` (new import), existing `Search`, `CheckCircle`, `Edit3`, `Shield`, `Loader2` (P0)

**Contracts**: State [✓]

##### State Management

```typescript
interface ThinkingIndicatorProps {
  status: StreamStatus
  thinkingStep: string | null   // new
  thinkingDetail: string | null
  retryCount: number
}

const STEP_ICONS: Record<string, React.ReactNode> = {
  reasoning:  <Brain className="h-3.5 w-3.5" />,      // new
  retrieving: <Search className="h-3.5 w-3.5" />,
  grading:    <CheckCircle className="h-3.5 w-3.5" />,
  rewriting:  <Edit3 className="h-3.5 w-3.5" />,
  verifying:  <Shield className="h-3.5 w-3.5" />,
}
```

- Icon resolution: `const icon = (thinkingStep && STEP_ICONS[thinkingStep]) ?? <Loader2 className="h-3.5 w-3.5 animate-spin" />`

**Implementation Notes**

- Import `Brain` alongside existing imports from `lucide-react`.
- Remove the `stepKey` variable and its `find` call entirely.
- `thinkingDetail` continues to be rendered as the label text — no change to display text logic.
- `ChatPanel` must pass `thinkingStep={stream.thinkingStep}` as a new prop.

---

#### `ChatPanel` (prop update only)

No new logic. `ChatPanel` passes `stream.thinkingStep` to `ThinkingIndicator` as a new prop. This is a one-line change and does not warrant a full component block.

---

## Data Models

### Domain Model

No domain model changes. `ThinkingEvent` in `types/index.ts` already defines `step: string` — this field is promoted from unused to active. No new types introduced.

### Logical Data Model

`SSEStreamState` gains one field:

| Field | Type | Initial | Source | Cleared |
|-------|------|---------|--------|---------|
| `thinkingStep` | `string \| null` | `null` | `ThinkingEvent.step` | On `done`, `error`, stream start |

---

## Testing Strategy

### Unit Tests — `useSSEStream`

Update `src/hooks/__tests__/useSSEStream.test.tsx`:

- In the `idle → thinking → streaming → done` test: add `expect(result.current.thinkingStep).toBe('retrieving')` alongside the existing `thinkingDetail` assertion.
- Add assertion that `thinkingStep` is `null` after `onDone` fires.
- Add test: when two consecutive `onThinking` events arrive with different `step` values, `thinkingStep` reflects the second event (verifies no de-duplication, covers 3.3).

### Unit Tests — `ThinkingIndicator`

New file: `src/components/__tests__/ThinkingIndicator.test.tsx`

- `reasoning` step renders the `Brain` icon (query by `data-testid` or `role="img"` / aria, or check rendered class).
- `retrieving` step still renders `Search` icon (regression guard).
- Unknown step (e.g., `routing`) renders the spinner fallback; `detail` text still displayed (covers 4.4).
- `thinkingDetail: null` returns `null` — component does not render (covers 2.4).
- `status === 'retrying'` renders retry message regardless of `thinkingStep` (regression guard).

### Integration / E2E

No Playwright changes required for this feature; the indicator is a transient in-flight element. Manual smoke test: send a multi-step query and observe `reasoning` indicator cycling before `retrieving`.

---

## Error Handling

### Error Strategy

| Scenario | Handling |
|----------|----------|
| Unknown `step` value (e.g., `routing`, future server-side step) | `STEP_ICONS` lookup returns `undefined`; fallback spinner rendered; `detail` text displayed. No error thrown. |
| `thinkingStep` set but `thinkingDetail` is `null` | Guard `if (!thinkingDetail) return null` hides component; no visual artefact (covers 2.4). |
| SSE stream error before `done` | `onError` sets `status: 'error'`; `ThinkingIndicator` returns `null` for `status === 'error'` (existing behaviour, unchanged). |
