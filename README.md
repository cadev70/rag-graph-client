# RAG Graph Client

A React-based chat frontend for the [RAG Graph Server](../rag-graph-server). Users can converse with an AI agent that answers questions grounded in an uploaded document knowledge base, with real-time streaming, session history, and document management.

## Features

- **Grounded chat** — answers backed by semantic search over your documents, with source citations and relevance scores
- **SSE streaming** — token-by-token response streaming with thinking-step indicators
- **Multi-session** — create, switch, and delete chat sessions; history is persisted server-side
- **Document management** — upload, browse, delete, and re-ingest documents (admin)
- **Google OAuth** — JWT-based authentication with activity-based sliding token refresh
- **Role-based UI** — admin-only actions (upload, delete, bulk re-ingest) hidden from regular users
- **Dark / light theme** — persisted preference, falls back to system setting

## Tech Stack

| Layer | Libraries |
|---|---|
| Framework | React 19, TypeScript 5, Vite 7 |
| Routing | React Router 7 |
| State | Zustand 5 (sessionStorage persistence) |
| UI | Tailwind CSS 4, Radix UI, shadcn/ui, Lucide |
| Streaming | `@microsoft/fetch-event-source` |
| Markdown | react-markdown + rehype-highlight |
| Notifications | Sonner |
| Testing | Vitest, Playwright, MSW, Testing Library |

## Prerequisites

- Node.js ≥ 18
- pnpm
- A running [RAG Graph Server](../rag-graph-server) instance

## Getting Started

**1. Install dependencies**

```bash
pnpm install
```

**2. Configure environment**

```bash
cp .env.example .env
```

```env
VITE_API_BASE_URL=http://localhost:8000/v1
```

**3. Start the dev server**

```bash
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173).

## Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Start Vite dev server with HMR |
| `pnpm build` | Type-check + bundle for production (`/dist`) |
| `pnpm preview` | Preview production build locally |
| `pnpm test` | Run Vitest in watch mode |
| `pnpm test:run` | Run all unit tests once |
| `pnpm test:e2e` | Run Playwright end-to-end tests |
| `pnpm lint` | TypeScript type-check (`tsc --noEmit`) |

## Project Structure

```
src/
├── api/
│   ├── apiClient.ts          # Base HTTP client (auth headers, error handling)
│   ├── agentAPI.ts           # /agent/invoke and /agent/stream
│   ├── sessionAPI.ts         # /sessions CRUD + message history
│   ├── documentsAPI.ts       # /documents CRUD + reingest
│   ├── authAPI.ts            # OAuth login redirect
│   └── authInterceptor.ts    # Centralized 401 handler + X-New-Token refresh
├── components/
│   ├── ui/                   # shadcn/ui primitives (Button, Dialog, Badge, …)
│   ├── AppShell.tsx          # Root layout: NavBar + SessionPanel + Outlet
│   ├── ChatPanel.tsx         # Message list, streaming state, send input
│   ├── MessageBubble.tsx     # Markdown rendering, timestamps, copy button
│   ├── StreamingMessage.tsx  # Live token display during streaming
│   ├── SessionPanel.tsx      # Sidebar: session list, create, delete
│   ├── DocumentList.tsx      # Paginated document table
│   ├── FileUpload.tsx        # Drag-and-drop document upload
│   ├── SourceCitations.tsx   # Grounded source chips
│   └── ProtectedRoute.tsx    # Auth guard
├── hooks/
│   ├── useSSEStream.ts       # SSE lifecycle: stream, retry (×3), abort
│   ├── useAuth.ts            # Token expiry check + redirect
│   └── useRole.ts            # Role-based feature flags
├── stores/
│   ├── authStore.ts          # JWT token + decoded claims (sessionStorage)
│   ├── sessionStore.ts       # Session list + active session ID
│   └── historyStore.ts       # Per-session message arrays (in-memory)
├── pages/
│   ├── ChatPage.tsx
│   ├── DocumentsPage.tsx
│   ├── LoginPage.tsx
│   └── AuthCallbackPage.tsx
└── types/index.ts            # Shared TypeScript interfaces
```

## Authentication

The app uses Google OAuth via the server's PKCE flow:

1. `/login` → server redirects to Google
2. Google redirects to `/auth/callback?token=<jwt>`
3. Token is stored in `sessionStorage` (Zustand persist)

**Sliding session refresh** — when fewer than 5 minutes remain on the current token, the server includes an `X-New-Token` header on any response. The client silently swaps the token, keeping active users logged in without interruption.

**401 handling** — any API call that returns 401 shows a toast notification and redirects to `/login` automatically.

## Streaming

`useSSEStream` manages the full streaming lifecycle:

- Sends `POST /v1/agent/stream` via `fetchEventSource`
- Handles SSE event types: `thinking` → `token` (batched via rAF) → `done` / `error`
- Retries on network failure up to 3× with exponential backoff
- Supports user-initiated abort (stop button)

## Roles

| Feature | admin | user |
|---|---|---|
| Upload / update / delete documents | ✅ | ❌ |
| List / view documents | ✅ | ✅ |
| Bulk re-ingest | ✅ | ❌ |
| Chat (invoke / stream) | ✅ | ✅ |
| Manage own sessions | ✅ | ✅ |
