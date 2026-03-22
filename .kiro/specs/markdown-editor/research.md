# Research & Design Decisions

---
**Purpose**: Capture discovery findings, architectural investigations, and rationale that inform the technical design.

---

## Summary
- **Feature**: `markdown-editor`
- **Discovery Scope**: Extension (existing DocumentViewerPanel infrastructure)
- **Key Findings**:
  - All edit state can live as component-local `useState` in `DocumentViewerContent` — no Zustand store changes required.
  - `documentsAPI.update(docId, file)` (`PUT /documents/{docId}` via FormData) already exists and is directly reusable.
  - The native `<textarea>` HTML element satisfies all editing requirements (undo/redo via browser, whitespace preservation, no extra dependency); no editor library is needed.

## Research Log

### Integration Point Analysis
- **Context**: Determine where edit controls and editor surface must live relative to existing components.
- **Sources Consulted**: `src/components/DocumentViewerPanel.tsx`, `src/components/document-viewer/MarkdownRenderer.tsx`, `src/stores/documentViewerStore.ts`
- **Findings**:
  - `DocumentViewerContent` owns the header toolbar and conditionally renders format-specific components in the `body` section.
  - The markdown renderer is invoked at line 186: `{content.format === 'md' && <MarkdownRenderer text={content.text} />}`.
  - The header toolbar section already contains conditional buttons (Download, Delete, Expand/Collapse, Close).
- **Implications**: Edit/Save/Cancel toolbar buttons can be injected into the existing header conditional block. The editor surface replaces `MarkdownRenderer` in the body block for `format === 'md'` when `isEditMode` is true.

### Discard Confirmation Dialog Pattern
- **Context**: Requirements 4.2 and 4.5 both require the "same discard confirmation dialog" on Cancel and on panel close. The best ownership location must be determined.
- **Sources Consulted**: `src/components/document-viewer/DocumentDeleteButton.tsx` (reference pattern for in-component dialogs)
- **Findings**:
  - `DocumentDeleteButton` manages its own dialog state locally using a `status` discriminated union (`'closed' | 'confirming' | 'deleting'`).
  - The Cancel button and Close button are both rendered in `DocumentViewerContent`'s header, not inside the renderer component.
- **Implications**: Centralizing all discard dialog state in `DocumentViewerContent` (rather than inside a child editor component) allows a single dialog instance to serve both the Cancel and Close triggers, satisfying requirement 4.5 cleanly.

### Editor Technology Evaluation
- **Context**: Determine whether a markdown editor library is needed, and which candidate best satisfies the live-preview requirement (2.6) added after initial design.
- **Sources Consulted**: Requirements 2.1–2.6; MDXEditor docs (mdxeditor.dev); @uiw/react-md-editor docs; MDN textarea
- **Findings**:
  - **Native `<textarea>`**: Satisfies 2.1–2.5 but provides no live preview. Eliminated by requirement 2.6.
  - **@uiw/react-md-editor**: Split-pane (raw source + rendered preview). Live preview is achieved via a separate read-only pane. Bundle ~120KB. React 19 compatibility confirmed in v4.x.
  - **MDXEditor (`@mdxeditor/editor`)**: WYSIWYG inline renderer — the editor surface IS the live preview; formatted output is visible as the user types. Toolbar is opt-in via plugins. The `onChange` callback returns a markdown string, which integrates cleanly with the existing `editContent` / dirty-state pattern. Bundle ~200KB gzipped but tree-shakeable by plugin. React 19 compatibility confirmed in v3.x.
  - Both libraries expose a `markdown` string prop and an `onChange(markdown: string) => void` callback, meaning `MarkdownEditorPanelProps` (`{ value, onChange }`) stays unchanged.
- **Implications**: MDXEditor is selected. Its inline WYSIWYG approach means editing and previewing are unified in one surface, which is a richer UX than a split pane. Toolbar plugins are not required and can be omitted for an uncluttered interface. The `@mdxeditor/editor` package is the one new dependency.

### MDXEditor Content Reset on Discard
- **Context**: MDXEditor manages its own internal ProseMirror state. Simply changing the `markdown` prop does not reset the editor — a ref-based `setMarkdown()` call or a component key change is required.
- **Sources Consulted**: MDXEditor API reference (ref: `MDXEditorMethods.setMarkdown`)
- **Findings**:
  - MDXEditor exposes a `ref` typed as `MDXEditorMethods` with a `setMarkdown(markdown: string)` method.
  - Alternatively, unmounting and remounting the component via a React `key` prop forces a clean init with the new `markdown` value.
  - The key-based approach is simpler and avoids imperative ref management.
- **Implications**: `MarkdownEditorPanel` accepts a `resetKey` prop (or the parent passes `key={isEditMode ? 'edit' : 'view'}`). On discard, when `isEditMode` becomes `false` and then `true` again for the next edit session, MDXEditor remounts with the fresh `originalContent`. No additional complexity in the parent state.

### Role-Based Access
- **Context**: Determine whether edit capability should be restricted by user role.
- **Sources Consulted**: `src/components/document-viewer/DocumentDeleteButton.tsx` (uses `useRole().isAdmin`), `src/hooks/useRole.ts`
- **Findings**:
  - The existing Delete button is admin-only via `if (!isAdmin) return null` pattern.
  - In a RAG system, documents feed the knowledge base; unrestricted editing by all users could corrupt the retrieval corpus.
- **Implications**: Edit button follows the same admin-only guard as Delete to maintain consistent authorization posture. If the requirement evolves to allow non-admin editing, the guard is a one-line change.

### Save API Contract
- **Context**: Verify that the existing update endpoint can accept text content packaged as a File.
- **Sources Consulted**: `src/api/documentsAPI.ts` line 22–26
- **Findings**:
  - `documentsAPI.update(docId, file)` wraps `PUT /documents/{docId}` with `multipart/form-data` via `apiClient.putForm`.
  - The `File` constructor (`new File([content], filename, { type: 'text/markdown' })`) produces a valid `File` object from a string.
- **Implications**: No API layer changes needed. The save handler in `DocumentViewerContent` creates a `File` from the edited string and calls the existing `update` method.

## Architecture Pattern Evaluation

| Option | Description | Strengths | Risks / Limitations | Notes |
|--------|-------------|-----------|---------------------|-------|
| State in DocumentViewerContent (selected) | All edit state as local `useState` in the existing container component | No store changes; keeps edit state ephemeral; consistent with existing patterns | DocumentViewerContent grows slightly larger | Aligns with React co-location principle |
| State in new Zustand slice | Dedicated editor state in documentViewerStore | Globally accessible | Over-engineering for transient UI state; store would need cleanup on close | Not warranted for ephemeral edit state |
| MarkdownEditorPanel owns all state | Editor component manages its own dirty/save state | Encapsulated | Parent header cannot control Save/Cancel buttons; requires imperative ref | Breaks separation of header and body that the existing design uses |

## Design Decisions

### Decision: Editor State Ownership
- **Context**: Edit mode, dirty flag, save status, and discard dialog must be coordinated between the header toolbar (in `DocumentViewerContent`) and the editor body (`MarkdownEditorPanel`).
- **Alternatives Considered**:
  1. State in `DocumentViewerContent` — parent owns all state, passes value/callback to editor
  2. State in `MarkdownEditorPanel` — editor owns state, exposes via imperative handle
- **Selected Approach**: Option 1 — all edit state in `DocumentViewerContent`.
- **Rationale**: The header and body are both rendered by `DocumentViewerContent`; co-locating state avoids the need for `useImperativeHandle` and keeps the component consistent with existing patterns.
- **Trade-offs**: `DocumentViewerContent` grows in complexity, but remains a single cohesive unit.
- **Follow-up**: Monitor component size; if it exceeds ~300 lines consider extracting a `useMarkdownEditor` custom hook.

### Decision: Single Discard Dialog in DocumentViewerContent
- **Context**: Both Cancel (req 4.2) and panel Close (req 4.5) must show the same discard confirmation.
- **Alternatives Considered**:
  1. One dialog in `DocumentViewerContent` with a `discardTarget` discriminator
  2. Separate dialogs in header Cancel button and Close button
- **Selected Approach**: Option 1 — single `Dialog` instance with a `discardTarget: 'cancel' | 'close'` state variable.
- **Rationale**: Single dialog instance satisfies the "same dialog" requirement literally and avoids duplicated JSX.
- **Trade-offs**: One extra state variable (`discardTarget`) in `DocumentViewerContent`.

### Decision: MDXEditor over Native Textarea
- **Context**: Requirement 2.6 adds live preview, which a native `<textarea>` cannot provide.
- **Alternatives Considered**:
  1. Native `<textarea>` — no live preview, eliminated by 2.6
  2. `@uiw/react-md-editor` — split-pane (source left, rendered right); simpler but split-pane layout requires extra responsive handling inside the fixed-width viewer panel
  3. `MDXEditor` — inline WYSIWYG; editor and preview are unified; cleaner UX within the panel's constrained width
- **Selected Approach**: `@mdxeditor/editor` in WYSIWYG mode without a toolbar (toolbar is opt-in via plugins and currently excluded per scope).
- **Rationale**: Unified editing surface better utilises the narrow viewer panel. `onChange` returns a markdown string directly, keeping the parent's `editContent` state and dirty-check unchanged.
- **Trade-offs**: ~200KB new dependency; MDXEditor's internal ProseMirror state requires a key-based remount on content reset rather than a simple prop update.
- **Follow-up**: If the WYSIWYG output diverges from the original markdown on round-trip (e.g., reordering list item syntax), add a normalisation step or confirm with the user.

## Risks & Mitigations
- **Risk**: `DocumentViewerContent` becomes a large monolithic component — extract a `useMarkdownEditor` hook if the component exceeds ~300 lines.
- **Risk**: Mobile Dialog close (swipe/overlay tap) bypasses dirty check — intercept the `onOpenChange` callback on the mobile `Dialog` wrapper.
- **Risk**: `documentsAPI.update()` may return HTTP 409 (already indexed / conflict) — surface the `detail` field from `ApiError` in the error toast.
- **Risk**: MDXEditor fires an initial `onChange` on mount with a normalised markdown string, making `isDirty = true` before the user edits anything — verify during integration testing; if confirmed, re-baseline `originalContent` from the first `onChange` value using a mount-time ref flag.

## References
- `src/components/DocumentViewerPanel.tsx` — primary integration target
- `src/components/document-viewer/DocumentDeleteButton.tsx` — reference pattern for dialog + toast + role guard
- `src/api/documentsAPI.ts` — existing `update()` method
- `src/stores/documentViewerStore.ts` — existing viewer store (no changes required)
