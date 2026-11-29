# Orchion

A real-time chat workspace for a task-executing AI agent — built for developers who want to watch the work, not just the answer.

Orchion is a React 19 client plus an Express 5 API. The model key lives only on the server, slash commands execute real tools that inspect the stored transcript (and the npm registry), and every thread is persisted to MongoDB against an authenticated user.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white) ![Express](https://img.shields.io/badge/Express-5-000000?logo=express) ![MongoDB](https://img.shields.io/badge/MongoDB-8-47A248?logo=mongodb&logoColor=white)

## Visual Preview

The workspace shows streamed agent output alongside structured artifacts produced by transcript tools.

![Orchion agent workspace](docs/screenshots/agent-workspace.png)

## System Architecture

```mermaid
flowchart LR
  B[Browser] --> R[React client]
  R --> E[Express API]
  E --> M[(MongoDB)]
  E --> T[Transcript tools]
  T --> N[npm registry]
  E --> G[Groq SSE]
```

See the [interactive architecture map](docs/architecture.html). The client sees a single SSE transport while the API keeps model credentials and persistence controls server-side.

---

## Stack

| Concern     | Choice                                                        |
| ----------- | ------------------------------------------------------------- |
| Frontend    | React 19 + Vite 8 + TypeScript (strict, `tsc -b`)              |
| Styling     | Tailwind CSS v4 (`@tailwindcss/vite`)                          |
| API         | Node.js + Express 5                                            |
| Database    | MongoDB via Mongoose 8 (`User`, `Session`, `Message`)          |
| Model calls | Groq Chat Completions, streamed as SSE through the proxy       |
| Auth        | Bearer tokens signed with HMAC-SHA256; scrypt passwords        |
| Tooling     | Oxlint, GitHub Actions (`typecheck` → `lint` → `build`)        |

---

## Local setup

**Prerequisites:** Node.js 20+ (22 recommended) and a MongoDB server.

1. **MongoDB** — use whichever you already have:

   ```bash
   # Windows service (shipped with this machine)
   Get-Service MongoDB

   # Docker
   docker run -d --name orchion-mongo -p 27017:27017 mongo:7

   # …or point MONGODB_URI at an Atlas cluster
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Create the server environment file**

   ```bash
   cp server/.env.example server/.env          # PowerShell: Copy-Item server/.env.example server/.env
   ```

   Then edit `server/.env` and set at least `GROQ_API_KEY` and `AUTH_SECRET` (see [Environment](#environment)).

   Generate a stable secret:

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

4. **Start both processes**

   ```bash
   npm run dev
   ```

5. **Open the app** at <http://localhost:5173>. The boot screen loads your threads from MongoDB; on a brand-new account the three demo threads are seeded through the API.

`npm run dev` runs both processes with `concurrently`:

| Process | URL                      | Command             |
| ------- | ------------------------ | ------------------- |
| API     | http://localhost:8787    | `npm run dev:server` (`node --watch`) |
| Web     | http://localhost:5173    | `npm run dev:client` (`vite`)         |

Run them in two terminals if you prefer. Vite proxies `/api/*` to the API, so the browser only ever talks to its own origin and the key never enters the bundle.

### Environment (`server/.env`)

| Variable        | Required | Purpose                                                       |
| --------------- | -------- | ------------------------------------------------------------- |
| `GROQ_API_KEY`  | for chat | Groq key ([console.groq.com/keys](https://console.groq.com/keys)). Tools still run without it. |
| `MONGODB_URI`   | yes      | Defaults to `mongodb://127.0.0.1:27017/orchion`                |
| `AUTH_SECRET`   | strongly | HMAC key for tokens. If omitted, an ephemeral key is generated and every session dies on restart. |
| `PORT`          | no       | API port, default `8787`                                       |
| `GROQ_MODEL`    | no       | Default `openai/gpt-oss-120b`                                  |

The key is **never** prefixed with `VITE_`, never imported by the client, and never logged. `server/.env` is git-ignored; only `server/.env.example` is tracked.

### Scripts

| Command             | What it does                                      |
| ------------------- | ------------------------------------------------- |
| `npm run dev`       | API + Vite together                               |
| `npm run dev:client`| Vite only                                         |
| `npm run dev:server`| Express API only (`node --watch`)                 |
| `npm run typecheck` | `tsc -b` over the app and node projects           |
| `npm run lint`      | Oxlint                                            |
| `npm run build`     | `tsc -b && vite build` → `dist/`                  |
| `npm run preview`   | Serve the production build with the `/api` proxy  |
| `npm start`         | Run the API without the watcher                   |

---

## Agent chat & tool-execution state flow

Orchion has two interacting state machines: the **turn** (one user prompt and the assistant reply streaming into it) and the **tool card** embedded in that reply. The client only knows one transport function and four stream events, so the UI reacts to SSE frames rather than to the model provider.

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant C as React client<br/>(App.tsx)
    participant T as chatTransport
    participant A as Express API
    participant W as Tool runner
    participant G as Groq

    U->>C: prompt (or Retry)
    C->>C: append user message + empty agent row (status: streaming)
    C->>T: streamChatResponse(prompt, history, signal)
    T->>A: POST /api/chat (Bearer token)
    A-->>T: data: tool_start
    T-->>C: tool_start → card status: running
    A->>W: run real tool (transcript / npm registry)
    W-->>A: result or error
    A-->>T: data: tool_complete (+ artifact)
    T-->>C: tool_complete → card completed | failed, artifact to Action Log
    A->>G: chat completions (streamed)
    G-->>A: token deltas
    A-->>T: data: token
    T-->>C: token → append to message body
    A-->>T: data: done
    T-->>C: done → status: complete
    Note over C,A: Abort (Stop) closes the response; the server aborts its own<br/>Groq request, the tool becomes cancelled and the turn becomes stopped.
```

```mermaid
stateDiagram-v2
    direction LR

    state "Turn (agent message)" as Turn {
        [*] --> Streaming: send / retry
        Streaming --> Streaming: tool_start · tool_complete · token
        Streaming --> Complete: done
        Streaming --> Stopped: abort (Stop button)
        Streaming --> Error: network, HTTP or mid-stream failure
        Streaming --> Error: stream closed without done
        Complete --> [*]
        Stopped --> [*]
        Error --> [*]
    }

    state "Tool card" as Card {
        [*] --> Running: tool_start
        Running --> Completed: tool_complete (ok)
        Running --> Failed: tool_complete (error)
        Running --> Cancelled: abort
        Completed --> [*]
        Failed --> [*]
        Cancelled --> [*]
    }

    Stopped --> Streaming: Retry / Replay
    Error --> Streaming: Retry
    Failed --> Streaming: Retry turn
    Cancelled --> Streaming: Retry turn
```

### Failure handling

| Situation                                   | What the UI does                                                              |
| ------------------------------------------- | ----------------------------------------------------------------------------- |
| API unreachable at boot                     | Boot screen with the reason and a **Retry connection** button.                |
| `ensureAuth` / HTTP error before streaming  | The server's message is streamed into the bubble and the turn settles as `done`. |
| Mid-stream failure (`error` frame, dropped connection) | Partial text is kept, the turn is marked `failed`, and a **Retry reply** action replays the same prompt. |
| Stream closes without `done`                | Treated as a failure instead of looking complete.                             |
| Tool returns an error                       | Card turns red and an inline notice says no artifact was written; **Retry turn** is offered only when the turn itself failed or was stopped. |
| User presses Stop                           | Turn is `stopped`, a running tool becomes `cancelled`, **Replay prompt** is offered. |
| Uncaught render error                       | `ErrorBoundary` renders a recoverable fallback with the error message and **Try again** / **Reload page**. |
| Snapshot save fails                         | Toast at the bottom; the snapshot stays unsaved until the next change to the thread schedules another write. |

Retrying never duplicates the prompt: the failed assistant row is removed and a fresh one streams in its place, with history rebuilt from the turns *before* the prompt — the prompt itself is sent once, as the current turn, so it is neither repeated to the model nor counted by the tools that scan the thread.

The event contract:

```ts
type ChatStreamEvent =
  | { type: 'tool_start'; action: string; summary: string }
  | { type: 'tool_complete'; tool: ToolExecution; artifact?: Artifact }
  | { type: 'token'; delta: string }
  | { type: 'done' }
```

**Abort:** the client passes its `AbortController.signal` into `fetch('/api/chat')`. Closing the response fires `res.on('close')` on the server, which aborts the shared signal — cancelling the in-flight Groq request (or registry lookup) and stopping the SSE writes.

---

## Architecture

```text
Orchion/
├── server/
│   ├── index.js              Express app, Mongo startup, JSON error handler
│   ├── config.js             dotenv loading + parsed env
│   ├── db.js                 Mongoose connect / disconnect
│   ├── models/               User, Session, Message
│   ├── auth/                 tokens (HMAC-SHA256), passwords (scrypt), middleware
│   ├── routes/               auth, sessions, chat (SSE proxy)
│   ├── lib/                  groq.js (prompt building, SSE parsing), validate.js
│   └── tools/                transcript analysis + npm registry lookups
├── src/
│   ├── App.tsx               hydration, turn streaming, retry, debounced sync
│   ├── components/           Sidebar, ChatHeader, MessageList, MessageBubble,
│   │                         AgentDrawer, ChatInput, ErrorBoundary, …
│   ├── services/
│   │   ├── api.ts            guest bootstrap + authorized fetch
│   │   ├── chatTransport.ts  `/api/chat` SSE parser, same event contract
│   │   └── sessionStorage.ts sessions API client
│   └── data/mockSessions.ts  seed threads for a new account
├── .github/workflows/ci.yml  type check + lint + build on push/PR to main
├── vite.config.ts            `/api` proxy for dev and preview
└── server/.env.example
```

---

## API

| Method | Path                                       | Purpose                              |
| ------ | ------------------------------------------ | ------------------------------------ |
| GET    | `/api/health`                              | Mongo + Groq status                  |
| POST   | `/api/auth/guest`                          | Create an isolated guest account     |
| POST   | `/api/auth/register`                       | Email + password account             |
| POST   | `/api/auth/login`                          | Issue a token                        |
| GET    | `/api/auth/me`                             | Current user + active thread         |
| PATCH  | `/api/auth/me`                             | Remember the active thread           |
| GET    | `/api/sessions`                            | Threads + messages + active id       |
| POST   | `/api/sessions`                            | Create (idempotent by `id`)          |
| GET    | `/api/sessions/:id`                        | One thread with its messages         |
| PATCH  | `/api/sessions/:id`                        | Rename                               |
| PUT    | `/api/sessions/:id`                        | Full snapshot sync (upsert messages) |
| DELETE | `/api/sessions/:id`                        | Delete a thread and its messages     |
| DELETE | `/api/sessions`                            | Delete every thread (reset helper)   |
| POST   | `/api/sessions/:id/messages`               | Append a message                     |
| DELETE | `/api/sessions/:id/messages/:messageId`    | Delete a message                     |
| POST   | `/api/chat`                                | SSE: tool events + Groq tokens       |

Every route except `/api/health`, `/api/auth/guest`, `/api/auth/register` and `/api/auth/login` requires `Authorization: Bearer <token>`.

### Auth model

- The client calls `/api/auth/me` with any stored token; a 401 triggers one fresh `POST /api/auth/guest`. That keeps the demo usable with no login screen while still giving every browser its own user id.
- Tokens are `base64url(payload).hmacSHA256` with `sub`, `iat` and a 30-day `exp`. The server never trusts a client-supplied user id — it derives it from the signed token and scopes every query by it.
- Passwords use `scrypt` with a per-user salt; comparison is constant-time.

### Data model

```text
User     { name, email?, passwordHash?, kind: guest|account, activeSessionId }
Session  { userId, sessionId, title, model, displayUpdatedAt, artifacts[] }
Message  { userId, sessionId, messageId, role, content, status, tool?, order }
```

Indexes: unique `(userId, sessionId)` for threads, unique `(userId, sessionId, messageId)` for messages, `(userId, sessionId, order)` for transcript reads. Artifacts are embedded on the session because they are bounded and always fetched with it.

The client sends a **snapshot** on a 600 ms trailing debounce; `PUT /sessions/:id` upserts messages by id and deletes the ones no longer present, so token-rate updates collapse into one write per pause and deletions survive reloads. `activeSessionId` is stored on the user, not in `localStorage`.

`POST /sessions` is idempotent by client id, which keeps React StrictMode's double boot effect from creating duplicates.

---

## Chat pipeline

```text
React ──POST /api/chat──▶ Express
                            ├─ 1. resolve slash command
                            ├─ 2. emit tool_start
                            ├─ 3. run the real tool (transcript / registry)
                            ├─ 4. emit tool_complete (+ artifact)
                            ├─ 5. build messages (system + instruction + history + prompt)
                            └─ 6. stream Groq SSE → re-emit `token` frames
```

Errors are streamed as text so they render inside the bubble: missing `GROQ_API_KEY`, 401/403, 429, 404, other HTTP statuses, unreachable Groq, mid-stream interruption (a notice followed by an `error` event so the UI keeps the partial reply).

### Real tools

Durations are measured with `performance.now()` around the actual work — no simulated latency.

| Command          | Tool            | What it actually does                                                                 |
| ---------------- | --------------- | ------------------------------------------------------------------------------------- |
| `/summarize`     | `summarize_text`| Counts turns/words, ranks sentences by term frequency, returns ranked excerpts + top terms. |
| `/extract-tasks` | `extract_tasks` | Scans stored turns for checkboxes, TODO/FIXME markers and "should / need to" phrasing; dedupes and scores confidence. |
| `/explain-code`  | `explain_code`  | Finds fenced code in the thread, detects language/imports, and fetches package metadata from `registry.npmjs.org` (real outbound API call, 5 s timeout). |
| anything else    | `plan_task`     | Builds a plan from the prompt clauses and the real turn/word count of the thread.      |

Each tool returns a structured `input`/`output` JSON payload for the card and writes an artifact (`summary`, `tasks` or `code`) to the Action Log. If a tool fails, the stream still continues to the model and the card reports `failed` without inventing an artifact.

---

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request targeting `main`:

1. `npm ci`
2. `npm run typecheck` (`tsc -b`, strict mode on both projects)
3. `npm run lint` (Oxlint)
4. `npm run build` (`tsc -b && vite build`)

A red build blocks the change; the workflow only needs the Node 22 toolchain and no secrets.

---

## Troubleshooting

| Symptom | Fix |
| ------- | --- |
| Boot screen says “Backend unreachable” | Start the API (`npm run dev:server`) and check `http://localhost:8787/api/health`. |
| API exits with “MongoDB is unreachable” | Start MongoDB (service, Docker, or Atlas URI in `server/.env`). |
| `E11000 duplicate key … userId_1_sessionId_1` | Two concurrent seed posts. Fixed by idempotent create + a shared boot promise; reload to reseed. |
| Chat replies with the `GROQ_API_KEY` message | Put the key in `server/.env` and restart `npm run dev:server`; tools still work without it. |
| Reply shows “Retry reply” | The stream failed. Press the button to replay the same prompt; the partial text is kept. |
| Port 8787 already in use | Set `PORT` in `server/.env` and `API_PROXY_TARGET` in the shell before `npm run dev`. |
| Tokens invalid after restart | Set a stable `AUTH_SECRET`; the ephemeral fallback rotates on boot. |

---

## Roadmap

| Phase | Scope |
| ----- | ----- |
| 1 | Chat UI, mock sessions, tool cards, action log, composer |
| 2 | Client streaming engine, stopped states, artifacts, localStorage |
| 3 | Live Groq SSE in the browser, command-aware prompts |
| 4 | Express proxy, server-held key, real tools, MongoDB sync, auth foundation |
| **5 — next** | Sign-in UI, server-side rate limits, streamed tool progress, deployment |
