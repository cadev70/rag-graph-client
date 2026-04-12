# Requirements Document

## Introduction

The RAG Graph server has been upgraded from a single-dispatch routing architecture to a ReAct (Reason + Act) agentic loop. Each user turn now executes one or more loop iterations, each beginning with a `reason` node that emits a new `thinking` SSE event with `step: "reasoning"` before deciding which subgraph to invoke. Thinking steps such as `retrieving` and `generating` may now repeat within a single turn if the agent iterates. Exactly one `done` event is still emitted per turn, at loop completion.

This spec addresses the client-side changes required to:
1. Render the new `reasoning` thinking step with a purpose-specific icon.
2. Resolve thinking step icons reliably from the SSE `step` field rather than the free-text `detail` field.
3. Ensure the stream state correctly surfaces the current step name so the `ThinkingIndicator` can display it accurately across repeated iterations.

Document management operations (ingest, delete, update) are already served by dedicated REST endpoints and are not reachable through the ReAct loop; no client changes are required for that path.

---

## Requirements

### Requirement 1: Render the `reasoning` thinking step

**Objective:** As an end user, I want to see a visual indicator when the agent is reasoning about the next action, so that I can observe multi-step processing in real time.

#### Acceptance Criteria

1. When a `thinking` SSE event with `step: "reasoning"` is received, the Chat Client shall display a distinct icon and the event's detail text in the `ThinkingIndicator`.
2. The Chat Client shall use the `Brain` (or equivalent reasoning-semantic) Lucide icon for the `reasoning` step, consistent with the iconography of existing step icons.
3. When a `thinking` SSE event arrives with a `step` value not present in the step icon map (e.g., `routing`, `reranking`, `ingesting`, `deleting`, `updating`), the Chat Client shall fall back to a generic animated spinner icon and still display the detail text.
4. The Chat Client shall not suppress or skip any `thinking` SSE event regardless of how many have been received in the current turn.

---

### Requirement 2: Step-field-driven icon resolution

**Objective:** As a developer, I want the `ThinkingIndicator` to resolve icons from the structured `step` field of the SSE event rather than by scanning the free-text `detail` string, so that icon display is reliable when the server's detail text does not contain the step keyword.

#### Acceptance Criteria

1. The Chat Client shall propagate the `step` field from each `thinking` SSE event through `useSSEStream` state and down to the `ThinkingIndicator` component as a dedicated `thinkingStep` prop.
2. When the `ThinkingIndicator` resolves which icon to display, it shall look up the icon by exact match on `thinkingStep`, not by substring search within the detail text.
3. The `thinkingStep` state shall be reset to `null` when the stream transitions to `done`; when status is `idle` or `error`, the `ThinkingIndicator` shall not render regardless of the value of `thinkingStep`.
4. The `ThinkingIndicator` shall not render when both `thinkingStep` and `thinkingDetail` are `null` (the component is hidden between turns and after stream completion).

---

### Requirement 3: Real-time update across repeated thinking steps

**Objective:** As an end user, I want the thinking indicator to update instantly whenever the agent starts a new loop iteration, so that I can follow multi-step reasoning even when the same step type repeats.

#### Acceptance Criteria

1. When a `thinking` SSE event is received while a prior thinking step is already displayed, the Chat Client shall immediately replace the displayed `thinkingStep` and `thinkingDetail` with the values from the new event without waiting for the current step to complete.
2. When the agent emits `reasoning → retrieving → reasoning → done` in a single turn, the `ThinkingIndicator` shall cycle through each step in sequence, reflecting the agent's current state at each point.
3. The Chat Client shall not de-duplicate or collapse consecutive `thinking` events that share the same `step` value; each event represents a distinct loop iteration and shall be displayed.

---

### Requirement 4: Stream event contract compatibility

**Objective:** As a developer, I want the client's SSE parsing and state model to remain compatible with the existing server event contract, so that the upgrade introduces no regressions in the happy path or error path.

#### Acceptance Criteria

1. The Chat Client shall continue to read the SSE stream until a `done` or `error` event is received, with no assumption about a fixed number of events per turn.
2. The Chat Client shall read `grounded` and `sources` exclusively from the `done` event payload, not from any `thinking` event or inferred from step sequence.
3. When the server emits the `done` event, the Chat Client shall transition `status` to `done` and clear both `thinkingStep` and `thinkingDetail` regardless of how many `thinking` events preceded it.
4. When the server emits `routing` (single-dispatch path, `AGENT__ENABLE_REACT_LOOP=false`), the Chat Client shall handle it identically to any other unrecognised `step` value — display spinner fallback icon and detail text — without throwing an error.
