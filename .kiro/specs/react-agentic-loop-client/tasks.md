# Implementation Plan

> Tasks 1 and 2 are parallel-safe — they touch separate files with no shared state.
> Task 3 wires them together and must follow both.
> Task 4.1 depends on Task 1 only; Task 4.2 depends on Task 2 only — both can begin as soon as their respective implementation task is done, independently of Task 3.

---

- [x] 1. (P) Extend the stream hook state to carry the current thinking step name

  - Add a `thinkingStep` field (nullable string) alongside the existing `thinkingDetail` field in the hook's internal state shape and the public result type.
  - In the `onThinking` callback, set `thinkingStep` from the SSE event's structured step identifier at the same time `thinkingDetail` is set from the event's detail text — unconditionally on every call, with no guards against repeated values.
  - Clear `thinkingStep` to `null` in the initial reset when a new stream starts and in the `onDone` handler — the same two places `thinkingDetail` is explicitly cleared.
  - No changes to `stopStream`, `onToken`, or the retry/error paths — `ThinkingIndicator` already hides for `idle` and `error` via its status guard, so the non-null value has no visible effect in those states.
  - _Requirements: 1.4, 2.1, 2.3, 3.1, 3.3, 4.3_

- [x] 2. (P) Update ThinkingIndicator to use a dedicated step prop and add the reasoning icon

  - Add `thinkingStep` (nullable string) to the component's props interface alongside the existing `thinkingDetail` prop.
  - Add a `reasoning` entry to the step-icon map using the `Brain` icon from `lucide-react` at the same size as existing step icons (`h-3.5 w-3.5`).
  - Replace the substring-scan icon resolution (which searches for step keywords inside the detail text) with a direct map lookup on `thinkingStep` — when the step is not in the map or is null, fall back to the animated spinner icon.
  - Preserve the existing guard that hides the component when `thinkingDetail` is null or absent.
  - The `retrying` branch and the status-based early-return logic remain unchanged.
  - _Requirements: 1.1, 1.2, 1.3, 2.2, 2.4, 4.4_

- [x] 3. Wire the thinking step through ChatPanel into ThinkingIndicator

  - Pass `thinkingStep` from the stream hook's state to `ThinkingIndicator` as a prop alongside the existing `thinkingDetail` and `status` props.
  - This is a single prop addition at the `ThinkingIndicator` call site inside `ChatPanel`; no other logic changes.
  - Requires Tasks 1 and 2 to be complete — Task 1 makes the field available on the hook result, Task 2 adds the corresponding prop to the component.
  - _Requirements: 2.1_

- [x] 4. Add and update tests for the thinkingStep changes

- [x] 4.1 (P) Update the stream hook test suite

  - Depends on Task 1 only — can start once Task 1 is complete, independently of Task 3.
  - In the existing `idle → thinking → streaming → done` test, add an assertion that `thinkingStep` equals the `step` value sent in the thinking event, alongside the existing `thinkingDetail` assertion.
  - Add an assertion in the same test (or a dedicated one) that `thinkingStep` is `null` after the `done` event fires.
  - Add a new test verifying that when two consecutive thinking events arrive with different `step` values, `thinkingStep` reflects the second event (no de-duplication).
  - _Requirements: 1.4, 2.1, 2.3, 3.1, 3.3, 4.3_

- [x]* 4.2 (P) Write component-level tests for ThinkingIndicator

  - Depends on Task 2 only — can start once Task 2 is complete, independently of Task 3.
  - Render with `thinkingStep: "reasoning"` and assert the `Brain` icon is present in the output.
  - Render with `thinkingStep: "retrieving"` and assert the `Search` icon is still present (regression guard for existing steps).
  - Render with an unknown step value (e.g., `"routing"`) and assert the spinner fallback renders while the `thinkingDetail` text is still displayed.
  - Render with `thinkingDetail: null` and assert the component renders nothing regardless of `thinkingStep` value.
  - Render with `status: "retrying"` and assert the retry message is shown regardless of `thinkingStep`.
  - _Requirements: 1.1, 1.2, 1.3, 2.2, 2.4, 4.4_
