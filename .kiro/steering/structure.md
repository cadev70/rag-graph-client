---
inclusion: always
---

# Structure Steering

## Directory Layout

```
src/
  api/          # Domain API modules + apiClient + authInterceptor
  components/   # Shared and feature components
    document-viewer/   # Sub-components for DocumentViewerPanel
    ui/               # shadcn/ui primitives (Button, Dialog, etc.)
  hooks/        # Custom React hooks (useRole, useIsMobile, useAvailableTags, …)
  pages/        # Route-level page components (ChatPage, DocumentsPage, LoginPage)
  stores/       # Zustand stores (authStore, sessionStore, documentViewerStore)
  types/        # Shared TypeScript interfaces and type guards (index.ts)
  lib/          # Pure utilities (utils.ts: cn, shortenFileName, …)
  router.tsx    # Route definitions with ProtectedRoute + AppShell wrapper
```

## Routing & Layout

Two public routes (`/login`, `/auth/callback`) + protected routes rendered inside `AppShell`:
- `/chat` — ChatPage (chat panel + document viewer side panel)
- `/documents` — DocumentsPage (upload, create markdown, document list)

`AppShell` renders `NavBar` + `<Outlet>`. The `SessionPanel` sidebar is **chat-only** (gated by `location.pathname === '/chat'`).

## Component Patterns

- **Page components** own route-level state (e.g., `isCreating`, `refreshKey`) and compose feature components
- **Feature components** receive props or read from stores; avoid coupling to routing
- **Sub-component directories**: complex panels extract sub-components into a subdirectory (e.g., `document-viewer/`) to keep the main file manageable
- **Page replacement pattern**: when a page switches to a full-screen sub-panel (e.g., `NewMarkdownPanel`), the page component returns the panel directly as an early return rather than toggling visibility

## File Naming

- PascalCase for components and pages (`DocumentViewerPanel.tsx`, `ChatPage.tsx`)
- camelCase for hooks, stores, API modules, and utilities (`useRole.ts`, `authStore.ts`, `documentsAPI.ts`)
- Test files co-located in `__tests__/` subdirectories alongside their source (`components/__tests__/`, `pages/__tests__/`)

## Import Conventions

- Always use `@/` alias for internal imports (never relative `../` from deep paths)
- Types imported separately with `import type` where applicable
- shadcn/ui components imported from `@/components/ui/`
- Domain types imported from `@/types` (single barrel export)
