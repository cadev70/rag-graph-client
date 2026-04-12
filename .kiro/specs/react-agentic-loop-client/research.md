# Research & Design Decisions

---

## Summary

- **Feature**: `react-agentic-loop-client`
- **Discovery Scope**: Extension (existing system — propagating an existing field through an existing pipeline)
- **Key Findings**:
  - `ThinkingEvent.step` already exists in `types/index.ts` but is dropped by `useSSEStream` — only `detail` is stored and forwarded.
  - `ThinkingIndicator` resolves icons via substring search on the free-text `detail` field, which is fragile and breaks for any step whose detail text does not contain the step keyword.
  - `Brain` icon is available in `lucide-react ^0.469.0` (confirmed in `node_modules`); `Sparkles` is also available as an alternative. No new dependencies required.

---

## Research Log

### Propagation gap for `ThinkingEvent.step`

- **Context**: Requirements 2.1 and 2.2 require `thinkingStep` to be carried from the SSE event to the indicator component. We audited the full pipeline.
- **Findings**:
  - `agentAPI.ts` parses SSE events and calls `callbacks.onThinking(parsed as ThinkingEvent)` — both `step` and `detail` are present at this point.
  - `useSSEStream.ts` `onThinking` callback only writes `thinkingDetail: ev.detail` to state. `ev.step` is discarded.
  - `ThinkingIndicator.tsx` receives `thinkingDetail` and infers the step via `thinkingDetail.toLowerCase().includes(stepKey)`. This works coincidentally only when the server's detail string happens to contain the step keyword (e.g., `"retrieving"` appears in `"retrieving: Searching docs"`), but is not guaranteed by any contract.
- **Implications**: The fix is to add `thinkingStep: string | null` to `SSEStreamState`, set it from `ev.step` in `onThinking`, clear it in the same places `thinkingDetail` is cleared, and pass it as a new prop to `ThinkingIndicator`.

### Icon resolution strategy

- **Context**: Requirement 2.2 prescribes exact match on `thinkingStep`.
- **Findings**: Current code: `Object.keys(STEP_ICONS).find(k => thinkingDetail.toLowerCase().includes(k))`. This is a substring scan, not an exact match. It works for known steps only if the server populates `detail` with a string containing the step name. For `reasoning`, the server detail is a sentence like `"Deciding the next action"`, which does not contain the string `"reasoning"` — so the current logic would always fall back to the spinner for the new step even if we added a `reasoning` entry to `STEP_ICONS`.
- **Implications**: Replace the substring search with `STEP_ICONS[thinkingStep ?? '']` — a direct map lookup using the structured step identifier.

### `Brain` icon availability

- **Context**: Requirement 1.1–1.2 call for a reasoning-semantic icon.
- **Sources**: Inspected `node_modules/lucide-react` exports.
- **Findings**: `Brain`, `BrainCircuit`, `BrainCog`, and `Sparkles` are all available. `Brain` is the most semantically direct for a reasoning step. `Sparkles` was considered as an alternative (AI/magic connotation) but `Brain` is unambiguous.
- **Implications**: Import `Brain` from `lucide-react` in `ThinkingIndicator.tsx`.

### Test impact

- **Context**: Existing `useSSEStream.test.tsx` asserts `result.current.thinkingDetail` but not `thinkingStep`. Adding `thinkingStep` to state is non-breaking for the existing assertion, but the test should be extended to assert the new field for coverage.
- **Findings**: The test at line 54 (`expect(result.current.thinkingDetail).toBe('Searching docs')`) will continue to pass unchanged. A new assertion `expect(result.current.thinkingStep).toBe('retrieving')` can be added alongside it.
- **Implications**: One test file updated (`useSSEStream.test.tsx`); one new test file for `ThinkingIndicator` component-level rendering.

---

## Architecture Pattern Evaluation

| Option | Description | Strengths | Risks / Limitations | Notes |
|--------|-------------|-----------|---------------------|-------|
| Prop-drilling extension | Add `thinkingStep` to hook state; pass as new prop through `ChatPanel` → `ThinkingIndicator` | Minimal surface change; consistent with existing `thinkingDetail` pattern | None — pattern already established | **Selected** |
| Context/store field | Add `thinkingStep` to a Zustand store | Avoids prop drilling | Overcomplicated for a value local to the active stream | Rejected — no cross-component consumer other than `ThinkingIndicator` |

---

## Design Decisions

### Decision: Exact-match icon lookup via `thinkingStep`

- **Context**: The current substring scan on `thinkingDetail` fails for `reasoning` and any future step whose detail text is a full sentence.
- **Alternatives Considered**:
  1. Add `"reasoning"` keyword to the detail text server-side — out of client scope; breaks separation of concerns.
  2. Keep substring scan, ensure server always embeds step keyword in detail — contractually fragile.
  3. Switch to exact-match lookup on `thinkingStep` (the structured `step` field) — deterministic.
- **Selected Approach**: `STEP_ICONS[thinkingStep ?? ''] ?? <Loader2 … />` — direct map lookup.
- **Rationale**: `step` is a controlled enum-like field on the server (`ThinkingStep` StrEnum). Using it as the lookup key is both type-safe and stable across detail text changes.
- **Trade-offs**: None — the `step` field is already present in `ThinkingEvent` and carries no additional parsing cost.
- **Follow-up**: Verify server sends `step: "reasoning"` (not `"reason"` or `"reason_node"`) in integration testing.

### Decision: `thinkingStep` cleared on `done`/`error`/`idle` transitions, not on `streaming`

- **Context**: Requirement 3.3 says `thinkingStep` clears on `done`, and Requirement 2.3 says it clears on `idle` and `error`. During `streaming`, the previous thinking step should be gone (the indicator hides when `thinkingDetail` is null).
- **Selected Approach**: Clear `thinkingStep: null` in the same state transitions where `thinkingDetail` is already set to `null`: the initial reset at stream start, the `onDone` handler, and the `done`/`error` state blocks.
- **Rationale**: Symmetry with `thinkingDetail` minimises divergence; `ThinkingIndicator` already gates on `status !== 'thinking'` for the thinking-detail branch, so `thinkingStep` has no visible effect outside that branch.

---

## Risks & Mitigations

- Step name mismatch (`reason` vs `reasoning`) — server spec confirms `REASONING = "reasoning"`; verify in integration test with a live or stubbed server event.
- `thinkingStep` field addition is additive and non-breaking for all existing tests — confirmed by audit; no test checks that `thinkingStep` is absent.
- `Brain` icon is rendered at `h-3.5 w-3.5`, consistent with all other step icons — no layout regression expected.
