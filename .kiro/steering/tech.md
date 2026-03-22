---
inclusion: always
---

# Tech Steering

## Core Stack

- **React 19** with TypeScript (strict mode, path alias `@/` → `src/`)
- **Vite** — build tool and dev server
- **React Router v7** (`react-router-dom`) — file-based routes with `ProtectedRoute` guard
- **Zustand** — client state management (stores in `src/stores/`)
- **Tailwind CSS v4** + **shadcn/ui** (`@radix-ui` primitives) — styling and component library
- **`@mdxeditor/editor` ^3.52.5** — WYSIWYG Markdown editor (browser-only, no `historyPlugin`; Lexical handles undo/redo natively)
- **`sonner`** — toast notifications (`toast.success` / `toast.error`)

## API Pattern

All HTTP calls go through `src/api/apiClient.ts` which:
- Prepends `VITE_API_BASE_URL` (defaults to `http://localhost:8000/v1`)
- Injects `Authorization: Bearer <token>` from `useAuthStore.getState().token`
- Throws `ApiError` (`{ status, code, detail }`) on non-2xx responses
- Auto-calls `handle401()` on 401; calls `handleTokenRefresh()` on success

Domain APIs (`documentsAPI`, `sessionAPI`, `documentViewerAPI`) are thin wrappers around `apiClient`.

## Auth Pattern

- JWT stored in `sessionStorage` via Zustand `persist` middleware (`rag_auth` key)
- `UserClaims` decoded client-side: `{ sub: email, role: 'admin'|'user', exp }`
- `useRole()` hook derives `isAdmin` / `isUser` from `claims.role`
- Protected routes redirect to `/login` when token is absent or expired

## State Management Conventions

- **Zustand stores** for cross-component state (auth, sessions, document viewer)
- **Local `useState`** for UI state that doesn't need to be shared (edit mode, dialog visibility, dirty flag)
- `isDirty` pattern: compare current content to a saved snapshot (`editContent !== originalContent`; `content !== ''` for new-document panels)
- Stores expose both reactive hooks (`useXxxStore(selector)`) and direct access (`useXxxStore.getState()`) for imperative use

## Testing

- **Vitest** + **@testing-library/react** — unit and component tests
- **Playwright** — end-to-end tests
- **MSW** — API mocking (where used)
- TDD workflow: write failing test → implement → refactor → verify
- Complex browser-only components (e.g., `MDXEditor`) are mocked with a simple `<textarea data-testid="mdx-editor">` in tests
- `isApiError()` type guard used in both source and test error assertions

## Key Conventions

- `isApiError(err)` to narrow API errors; check `err.status` for specific HTTP codes
- `AbortController` + cleanup in `useEffect` for cancellable fetches
- `aria-label` on all icon buttons for accessibility and test targeting
- `shortenFileName()` utility trims UUID-prefixed filenames for display
