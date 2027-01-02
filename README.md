# DailyMate AI

**Your private AI workspace for thinking, writing, planning and learning.**

DailyMate AI is a modern, ChatGPT-style productivity assistant built with **React + Vite + Tailwind CSS** and **secure server-side API routes on Vercel**, powered by **Groq**. It brings five everyday tools into one calm workspace: AI Chat, a Writing Assistant, a Daily Planner, a Study Helper and a Text Summarizer.

- **Live app:** <https://dailymate-ai-lilac.vercel.app>
- **Repository:** <https://github.com/jangra200806-tech/dailymate-ai>

> **Live AI replies need `GROQ_API_KEY` in Vercel.** The key is read only on the server and never reaches the browser. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for setup. Never paste a real key into chat, code or Git.

---

## Features

| Area | What you can do |
| --- | --- |
| **Dashboard** | Greeting, quick-ask box that jumps straight into chat, workspace stats, quick links and a snapshot of recent conversations and today's focus. |
| **AI Chat** | Real multi-turn conversations with message bubbles, a typing indicator, stop button, retry on failure, regenerate reply, copy response, suggested prompts, new chat and saved history. Toggle **Web search** to pull fresh results from SerpAPI and show numbered sources under the reply. Replies render Markdown (lists, tables, code blocks, links). |
| **Writing Assistant** | Generate emails, applications/cover letters, social captions and blog posts, or fix grammar. Choose a tone (professional, friendly, formal, persuasive, warm, concise), add optional context, then copy, regenerate or clear the result. Grammar mode returns the corrected text plus a change list. |
| **Daily Planner** | Add, edit, delete, complete and prioritise tasks (high / medium / low). Open tasks sort by priority, completed tasks move to the bottom, status and priority filters plus clear-done keep the list tidy, and everything saves automatically in the browser. |
| **Study Helper** | Explain a topic at your level (middle school → exam prep), answer a question with worked reasoning, create exam-ready study notes, generate 3–10 practice questions with an answer key, or build a 3–10 question multiple-choice quiz (A–D options with an answer key and explanations). |
| **Text Summarizer** | Paste up to 15,000 characters and get a short summary, key points, important takeaways, both, or short bullet-style revision notes. Copy the summary output. |
| **Design & access** | Premium cinematic dark UI in #090E0D canvas, #0D1916 sidebar and #14211D cards with #E87945 / #4FA88A accents. Responsive desktop/tablet/mobile layout with a slide-in drawer, dark-first theme with a warm light toggle (remembered), staggered page headings, word-by-word hero reveal, rotating hero phrases, a typing indicator and `prefers-reduced-motion` support. Keyboard-friendly controls, visible focus states and labelled controls. |
| **Privacy** | No accounts, no database, no analytics. Chats, tasks and theme preference stay in your browser's `localStorage`. |

---

## How it works

```
Browser (React + Vite + Tailwind)
   │  POST /api/chat | /api/write | /api/study | /api/summarize
   ▼
Vercel serverless function (validates input, applies rate limit, builds prompt)
   │  Groq HTTPS API (Authorization: Bearer …)          [optional] SerpAPI GET /search.json
   ▼
Groq (OpenAI-compatible chat completions)  →  { "text": "...", "sources"?: [...] }  →  rendered in the UI
```

- The browser **never** sees `GROQ_API_KEY` or `SERPAPI_KEY`. Only server-side files in `api/` read them.
- Every endpoint validates its payload, caps its size, checks a simple rate limit and returns clean JSON errors.
- Web search is optional per message. When enabled, the server fetches up to five organic results from SerpAPI, passes them to the model as clearly labelled, untrusted reference data, and returns clean `sources` alongside the reply. The UI shows them as numbered links.
- Markdown from the model is rendered by `react-markdown` (raw HTML is not allowed), external links open with `rel="noopener noreferrer"`, and stored/returned source URLs are restricted to `http(s)`.

---

## Tech stack

- **Frontend:** React 19, Vite 8, Tailwind CSS v4, TypeScript, lucide-react icons, react-markdown + remark-gfm
- **Fonts:** Manrope and Instrument Serif, self-hosted via Fontsource (no external font requests)
- **Backend:** Vercel Node.js serverless functions (`api/*.ts`) using the standard `Request`/`Response` API
- **AI:** Groq OpenAI-compatible chat completions API (default model `openai/gpt-oss-120b`)
- **Web search (optional):** SerpAPI Google engine, top 5 organic results
- **Quality:** ESLint (TypeScript + React Hooks), Vitest unit tests, `tsc --noEmit`

---

## Project structure

```
api/
  chat.ts, write.ts, study.ts, summarize.ts   Serverless POST endpoints
  _lib/                                        Shared server helpers (not public routes)
    groq.ts        Groq chat client + typed errors
    serp.ts        Optional SerpAPI web search client + typed errors
    prompts.ts     System/user prompts for every tool
    http.ts        JSON responses, error mapping, body limits
    validate.ts    Small input-validation helpers
    rate-limit.ts  In-memory per-IP rate limiter
src/
  App.tsx                  App shell, hash routing, layout
  index.css                Tailwind v4 theme tokens, dark mode, animations, markdown styles
  components/
    dashboard/             Dashboard view
    chat/                  Chat view, empty state, bubbles, composer, sources
    writing/               Writing assistant view
    planner/               Daily planner view
    study/                 Study helper view
    summarize/             Summarizer view
    layout/                Sidebar + top bar
    ui/                    Logo, Markdown, CopyButton, pills, selects, output panel
  hooks/                   useChats, useTasks, useAiTask, useTheme, useHashRoute
  lib/                     API client, source sanitiser, storage helpers, formatting, types
tests/                     Vitest suites for API routes, Groq/SerpAPI clients, prompts, storage, formatting
docs/DEPLOYMENT.md         Step-by-step Vercel deployment guide
```

---

## Run locally

Requirements: **Node.js 20.19+** (Node 24 is used in `.nvmrc`) and npm.

```powershell
npm install
Copy-Item .env.example .env.local
```

Open `.env.local` and add your Groq API key (create one at <https://console.groq.com/keys>):

```dotenv
GROQ_API_KEY=your_key_here
```

Optionally add a SerpAPI key to enable the Web search toggle:

```dotenv
SERPAPI_KEY=your_serpapi_key_here
```

Then start the dev server:

```powershell
npm run dev
```

Open <http://localhost:3000>. In development, Vite forwards `/api/*` requests to the same serverless handlers in `api/` via a small dev-only middleware in `vite.config.ts`, so the app behaves like production.

> You can run the UI and the Daily Planner without any key. AI tools will show a friendly "AI isn't configured yet" message until `GROQ_API_KEY` is set. Without `SERPAPI_KEY`, Web search stays optional and reports that it isn't configured.

---

## Environment variables

All variables are server-side only and must be added in Vercel with the **Production** and **Preview** environments. Add them to **Development** only if you want live AI calls while running locally.

| Variable | Required | Description |
| --- | --- | --- |
| `GROQ_API_KEY` | Yes (for AI features) | Server-side key from Groq. Sent to Groq only in the `Authorization: Bearer` header. |
| `GROQ_MODEL` | No | Overrides the model. Default: `openai/gpt-oss-120b`. |
| `GROQ_BASE_URL` | No | Only for testing against a compatible mock endpoint. HTTPS required (HTTP allowed for localhost). Leave unset in production. |
| `SERPAPI_KEY` | No | Enables live web search in AI Chat. From <https://serpapi.com/manage-api-key>. |
| `SERPAPI_BASE_URL` | No | Only for testing against a compatible mock endpoint. HTTPS required (HTTP allowed for localhost). Leave unset in production. |

None of these variables use the `VITE_` prefix, so Vite never inlines them into the browser bundle.

---

## Available scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the local dev server at <http://localhost:3000> (UI + local API middleware). |
| `npm run build` | Type-check and build the production site into `dist/`. |
| `npm run preview` | Preview the built frontend locally. |
| `npm run lint` | Run ESLint over the project. |
| `npm run typecheck` | Run TypeScript in no-emit mode. |
| `npm test` | Run the Vitest suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |

---

## API routes

All routes accept `POST` with `Content-Type: application/json`. Success responses include `{ "text": "..." }` (chat also returns `sources` when web search ran); failures return `{ "error": "...", "code": "..." }`. Responses send `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`. Each route allows up to 30 requests per minute per IP (in-memory, best-effort).

| Route | Body | Limits |
| --- | --- | --- |
| `/api/chat` | `{ messages: [{ role: "user" \| "assistant", content }], webSearch? }` | 1–24 messages, last must be `user`; user message ≤ 4,000 chars; assistant message ≤ 8,000 chars; 128 KB payload. Returns `{ text, sources? }` with up to 5 clean sources when `webSearch: true`. |
| `/api/write` | `{ mode, tone?, details, context? }` | `mode`: `email \| application \| social \| blog \| grammar`; `tone`: `professional \| friendly \| formal \| persuasive \| warm \| concise` (ignored for grammar); `details` 5–6,000 chars; `context` ≤ 2,000 chars; 32 KB payload. |
| `/api/study` | `{ mode, level?, topic, context?, count? }` | `mode`: `explain \| question \| notes \| practice \| mcq`; `level`: `middle \| high \| college \| exam` (default `high`); `topic` 3–4,000 chars; `context` ≤ 4,000 chars; `count` 3–10 for practice and mcq (default 6); 48 KB payload. |
| `/api/summarize` | `{ text, focus? }` | `text` 30–15,000 chars; `focus`: `both \| summary \| points \| notes` (default `both`); 80 KB payload. |

Common error codes: `VALIDATION` (400), `PAYLOAD_TOO_LARGE` (413), `RATE_LIMITED` (429), `AI_NOT_CONFIGURED` (503), `AI_AUTH` (502), `AI_BUSY` (429), `AI_BLOCKED` (422), `AI_EMPTY` / `AI_UPSTREAM` / `AI_UNREACHABLE` (502), `AI_TIMEOUT` (504), and for web search: `SEARCH_NOT_CONFIGURED` (503), `SEARCH_AUTH` / `SEARCH_FAILED` / `SEARCH_UNREACHABLE` (502), `SEARCH_BUSY` (429), `SEARCH_TIMEOUT` (504).

---

## Testing

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

The Vitest suite covers the Groq and SerpAPI clients' error handling, every API route's validation and prompts, client API error handling, source sanitising, chat/task storage sanitising and formatting helpers. All tests mock `fetch`, so no real API key or network access is needed.

---

## Deploying and updating

The repo is connected to the existing Vercel project **dailymate-ai**; pushing to `main` triggers a new production deployment.

1. Add `GROQ_API_KEY` (and optionally `SERPAPI_KEY`) in **Vercel → Project → Settings → Environment Variables** (Production and Preview), then **redeploy**.
2. Push changes from VS Code (Source Control → Commit → Sync/Push) or with Git.
3. Watch the deployment finish in the Vercel dashboard, then open <https://dailymate-ai-lilac.vercel.app>.

Full beginner-friendly instructions, verification steps and troubleshooting are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
