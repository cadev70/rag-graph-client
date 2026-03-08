# Research & Design Decisions

---
**Purpose**: Capture discovery findings, architectural investigations, and rationale that inform the technical design.

---

## Summary

- **Feature**: `rag-chat-client`
- **Discovery Scope**: New Feature (greenfield) — Complex Integration
- **Key Findings**:
  - The native `EventSource` API cannot send `Authorization` headers or POST bodies; `@microsoft/fetch-event-source` is required to support the server's `POST /v1/agent/stream` with a Bearer token.
  - Zustand `persist` middleware with `localStorage` cleanly separates client-side session list and message history from auth state (sessionStorage), supporting the server's lack of a session-listing endpoint.
  - React + Vite + TypeScript + Tailwind CSS + shadcn/ui is the established 2025 stack for chat UIs; shadcn/ui's `Sheet` component provides the mobile drawer for session list without additional libraries.
  - **Critical (from `rag-graph-server` streaming steering)**: The server's SSE stream is a live generation with no server-side replay buffer. RFC `Last-Event-ID` resume is explicitly prohibited. A connection drop must trigger a full re-request of the same `{ session_id, query }`. A client-side `doneCommitted` guard prevents duplicate `done` events from being rendered if the server completes but the `done` event is dropped and a retry re-runs the pipeline.

---

## Research Log

### SSE with POST + Authorization Header

- **Context**: The server's streaming endpoint (`POST /v1/agent/stream`) requires a JSON body `{ session_id, query }` and a `Bearer` token header. The native `EventSource` API supports only GET requests with no custom headers.
- **Sources Consulted**:
  - [Azure/fetch-event-source GitHub](https://github.com/Azure/fetch-event-source) — official docs
  - [LogRocket Blog — Using Fetch Event Source](https://blog.logrocket.com/using-fetch-event-source-server-sent-events-react/)
  - [npm — @microsoft/fetch-event-source](https://www.npmjs.com/package/@microsoft/fetch-event-source)
- **Findings**:
  - `@microsoft/fetch-event-source` wraps the Fetch API, supports arbitrary HTTP method, headers, and body; retains all SSE semantics (auto-reconnect, last-event-id).
  - Reconnect strategy is configurable via `onopen` / `onerror` callbacks; the `throwOnError` option controls re-throw behavior.
  - Page Visibility API integration: connection pauses when tab is hidden, resumes on focus — beneficial for battery/network on mobile.
  - `@fortaine/fetch-event-source` is an ESM-compatible fork; either works. The Microsoft package is used by Azure OpenAI SDKs and has broader community adoption.
- **Implications**: Use `@microsoft/fetch-event-source` as the sole SSE transport. Wrap it in a `useSSEStream` hook to encapsulate lifecycle (abort controller, state transitions). **Disable the library's built-in auto-retry** (override `onerror` to throw, preventing automatic `Last-Event-ID`-based reconnection); all retry logic belongs in `useSSEStream` and must re-POST the full request body.

### Frontend Tech Stack

- **Context**: Choosing framework, state management, UI component library, and routing for a greenfield chat SPA.
- **Sources Consulted**:
  - [DEV Community — Vite + TypeScript + Tailwind + shadcn/ui + Zustand](https://dev.to/manojspace/creating-a-modern-react-app-a-comprehensive-guide-1plk)
  - [Reliasoftware — React Chatbot UI with Vite + Tailwind + Shadcn](https://reliasoftware.com/blog/react-chatbot-ui)
  - [shadcn/ui Vite installation](https://ui.shadcn.com/docs/installation/vite)
- **Findings**:
  - React 18 + Vite + TypeScript is the dominant 2025 SPA stack; CRA is deprecated.
  - shadcn/ui (Radix UI primitives + Tailwind) provides accessible, unstyled-by-default components — ideal for a custom chat aesthetic without fighting a design system.
  - Zustand is lightweight (~1 KB) with first-class TypeScript support; `persist` middleware handles localStorage serialization with zero boilerplate.
  - React Router v6 (`createBrowserRouter`) provides nested layouts cleanly separating the auth-required shell from public login pages.
- **Implications**: Stack: React 19.2 + Vite 7 + TypeScript 5 + React Router v7 + Zustand 5 + shadcn/ui + Tailwind CSS v4. Note: Tailwind v4 uses CSS-first configuration (no `tailwind.config.js`); shadcn/ui is fully compatible with React 19 (removes `forwardRef` requirement) and Tailwind v4.

### Markdown Rendering with Code Highlighting

- **Context**: Assistant responses may contain Markdown including fenced code blocks.
- **Sources Consulted**:
  - [Strapi — React Markdown Guide 2025](https://strapi.io/blog/react-markdown-complete-guide-security-styling)
  - [remarkjs/react-markdown GitHub](https://github.com/remarkjs/react-markdown)
  - [rehype-pretty-code](https://rehype-pretty.pages.dev/)
- **Findings**:
  - `react-markdown` v9 with `rehype-highlight` (highlight.js) covers all common languages, is actively maintained, and integrates directly as a rehype plugin.
  - For streamed tokens, `react-markdown` should only be rendered on the **completed** message to avoid expensive re-parses on every token chunk; in-progress tokens are rendered as plain text.
  - `React.memo` on the completed `MessageBubble` component prevents re-renders when new messages arrive.
  - `rehype-sanitize` is available to strip unsafe HTML; since all content originates from the server (not user input), default sanitization in react-markdown v9 is sufficient.
- **Implications**: Use `react-markdown` + `rehype-highlight` on completed messages only. Accumulate streaming tokens in a React `ref` and display as `<pre>` plain text during streaming.

### Zustand Persist for Client-Side State

- **Context**: Server has no `/v1/sessions` list endpoint and no history API; all session metadata and conversation history must be persisted client-side.
- **Sources Consulted**:
  - [Zustand persist middleware docs](https://zustand.docs.pmnd.rs/reference/middlewares/persist)
  - [Medium — Zustand with localStorage persistence](https://medium.com/@jalish.dev/how-to-use-zustand-in-react-with-local-storage-persistence-fd67ab0cc5a0)
- **Findings**:
  - `persist` middleware serializes to `localStorage` by default with `createJSONStorage`. Partial persistence (`partialize`) allows persisting only selected fields.
  - `_hasHydrated` guard prevents UI flash before localStorage rehydration completes.
  - For large history stores, key-per-session (`history:{session_id}`) is more efficient than a single large JSON blob.
- **Implications**:
  - `sessionStore`: persist `{ sessions, activeSessionId }` → `localStorage` key `rag_sessions`.
  - `historyStore`: persist `{ histories }` where `histories` is `Record<session_id, Message[]>` → `localStorage` key `rag_histories`.
  - `authStore`: use `sessionStorage` (clears on tab close) for JWT token — reduces XSS exposure window.

---

## Architecture Pattern Evaluation

| Option | Description | Strengths | Risks / Limitations | Notes |
|--------|-------------|-----------|---------------------|-------|
| Feature-Sliced Design (FSD) | Layers: app / pages / features / shared | Strong co-location, scalable | Steep learning curve, overkill for 2-page app | Rejected — over-engineered for current scope |
| Layered SPA (api / stores / hooks / components / pages) | Horizontal layers: API, state, logic, UI, routes | Simple, familiar, clear dependencies | Less strict boundaries than FSD | **Selected** — fits team size and feature scope |
| Redux Toolkit | Centralized store with slices | Great DevTools, mature ecosystem | Boilerplate heavy for simple chat state | Rejected — Zustand simpler for this scope |
| Context API only | React built-in, no library | Zero dependencies | No persistence, performance issues with frequent updates | Rejected — SSE token updates too frequent for context |

---

## Design Decisions

### Decision: `@microsoft/fetch-event-source` for SSE Transport

- **Context**: Server requires POST + Authorization header for `/v1/agent/stream`; native EventSource only supports GET with no headers.
- **Alternatives Considered**:
  1. Native EventSource with token in query param — insecure, token visible in URL and server logs.
  2. Polling `/v1/agent/invoke` — degrades UX, loses streaming fidelity.
  3. `@microsoft/fetch-event-source` — full Fetch API parity for SSE.
- **Selected Approach**: `@microsoft/fetch-event-source` wrapped in `useSSEStream` hook with AbortController for cancellation.
- **Rationale**: Secure (header-based auth), supports POST body, battle-tested in Azure OpenAI ecosystem.
- **Trade-offs**: Slightly larger bundle than native EventSource; reconnect logic must be managed explicitly.
- **Follow-up**: Verify CORS headers on server include `text/event-stream` content type and `X-Accel-Buffering: no` (already set in server code).

### Decision: Client-Side Session & History Persistence via Zustand + localStorage

- **Context**: Server provides no session listing or history retrieval endpoints; `GET /v1/sessions` does not exist.
- **Alternatives Considered**:
  1. In-memory only — lost on refresh.
  2. IndexedDB via Dexie.js — appropriate for large datasets, adds complexity.
  3. Zustand persist + localStorage — built-in middleware, zero extra deps.
- **Selected Approach**: Two persisted stores: `sessionStore` and `historyStore`.
- **Rationale**: localStorage is sufficient for expected message volumes (≤ 20 turns × 50 sessions = manageable JSON size); Zustand persist handles serialization.
- **Trade-offs**: localStorage has ~5–10 MB limit; very long sessions with large answers may approach limits. Mitigate by trimming histories older than TTL.
- **Follow-up**: Add a localStorage usage warning if stored history exceeds 4 MB.

### Decision: JWT in sessionStorage (not localStorage)

- **Context**: XSS vulnerabilities can read localStorage; sessionStorage is cleared on tab close.
- **Alternatives Considered**:
  1. localStorage — persists across tabs/restarts, but XSS-accessible.
  2. sessionStorage — cleared on tab close, slightly better XSS posture.
  3. HttpOnly cookie — best security, but requires server-side session management not supported by current backend.
- **Selected Approach**: sessionStorage for JWT.
- **Rationale**: Given the backend issues JWTs at 900 s TTL and requires re-auth anyway, sessionStorage aligns well; reduces attack surface for stored tokens.
- **Trade-offs**: User must re-authenticate when opening a new tab or after browser restart.
- **Follow-up**: Implement silent re-auth redirect if token is present in sessionStorage but expired (check `exp` claim on load).

### Decision: SSE Reconnection — Full Re-Request, No `Last-Event-ID` Resume

- **Context**: The server's `streaming.md` steering document explicitly prohibits RFC `Last-Event-ID`-based resume. The LangGraph checkpointer saves state only at graph node boundaries, not mid-token. A dropped connection during `generate_answer` leaves no server-side buffer to replay from.
- **Alternatives Considered**:
  1. `Last-Event-ID` resume (RFC 6455 SSE spec default) — prohibited by server architecture; partial generation is unrecoverable.
  2. Silently drop partial response, user must re-send — poor UX; user loses context of what was typed.
  3. Full re-request with same `{ session_id, query }` + client-side `doneCommitted` guard — server re-runs the full pipeline; client deduplicates `done` events.
- **Selected Approach**: Option 3. `useSSEStream` disables `@microsoft/fetch-event-source` auto-retry, manages up to 3 re-POST retries internally, shows `status: 'retrying'` between attempts.
- **Rationale**: Matches the server's actual capability. Redis checkpoint guarantees completed prior turns are not corrupted by the retry. The `doneCommitted` boolean ref prevents duplicate `done` events from being written to `HistoryStore` if the pipeline completed server-side but the `done` event was dropped in transit.
- **Trade-offs**: Each retry re-runs the full LLM pipeline (retrieve → grade → generate → verify), incurring latency and LLM cost. This is acceptable given retry is only triggered on genuine connection failures, not as normal operation.
- **Follow-up**: Server steering recommends a `done_id` approach (session_id + turn counter) for more robust idempotency. The simpler `doneCommitted` boolean (reset on each new user submission) is sufficient for the current single-user-per-session model; revisit if concurrent multi-device use becomes a requirement.

### Decision: Streaming Tokens Rendered as Plain Text, Final Answer as Markdown

- **Context**: `react-markdown` runs a full AST parse on every render; re-parsing on every SSE token would cause jank.
- **Alternatives Considered**:
  1. Parse Markdown on every token — CPU expensive, visible jitter.
  2. Debounce Markdown re-parse — complex timing logic.
  3. Plain `<pre>` during streaming, `react-markdown` on completion — simple, performant.
- **Selected Approach**: Option 3.
- **Rationale**: LLM streaming tokens accumulate to a coherent message only at the `done` event; rendering Markdown before then is cosmetically premature and computationally wasteful.
- **Trade-offs**: Completed message shows a momentary layout shift as plain text transforms to Markdown. Mitigate with a CSS transition.
- **Follow-up**: Apply `React.memo` to `MessageBubble` to prevent re-renders when upstream state changes.

---

## Risks & Mitigations

- **SSE connection drops on mobile / poor network** — `@microsoft/fetch-event-source` auto-retry is **disabled**. `useSSEStream` shows `status: 'retrying'`, then re-POSTs the full `{ session_id, query }` payload (up to 3 attempts). `doneCommitted` guard prevents duplicate rendering if the pipeline already completed server-side before the drop.
- **localStorage quota exceeded for long-running sessions** — Monitor usage in `historyStore`; evict oldest session histories when quota is approached. Display a banner (Req 4.7).
- **JWT expiry mid-stream** — Server returns 401 within SSE; detect in `onerror` callback, clear token, redirect to login.
- **Admin controls visible to `user` role** — Role decoded from JWT on client only; server enforces 403. Client-side hiding is a UX convenience, not a security boundary.
- **Session expired (404 on use)** — `useSSEStream` and session API detect 404, mark session expired in store, disable chat input (Req 2.6).

---

## References

- [Azure/fetch-event-source GitHub](https://github.com/Azure/fetch-event-source)
- [npm — @microsoft/fetch-event-source](https://www.npmjs.com/package/@microsoft/fetch-event-source)
- [Zustand persist middleware](https://zustand.docs.pmnd.rs/reference/middlewares/persist)
- [shadcn/ui Vite setup](https://ui.shadcn.com/docs/installation/vite)
- [react-markdown](https://github.com/remarkjs/react-markdown)
- [LogRocket — Fetch Event Source + React](https://blog.logrocket.com/using-fetch-event-source-server-sent-events-react/)
