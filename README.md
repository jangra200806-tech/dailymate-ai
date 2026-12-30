# DailyMate AI

**Make room for what matters.**

DailyMate AI is a calm, focused daily planner built with Next.js. You share up to three priorities, the time you have available, your energy level, and anything else to work around. DailyMate turns those inputs into a realistic, time-blocked plan with focus sessions, breaks, a reset, and a flexible buffer — not another endless to-do list.

The app works out of the box with a built-in **Smart template** planner. Add a server-side `OPENAI_API_KEY` and it automatically switches to **AI-personalized** plans.

---

## Features

- **Priority-first planning** — up to three priorities, with the most important one getting the first clear focus window.
- **Energy-aware pacing** — low, steady, and high energy days produce different rhythms.
- **Complete day schedule** — every block is contiguous and fills your exact start-to-finish window.
- **AI with a safe fallback** — if the AI provider is unavailable, times out, or returns an invalid plan, the server falls back to the built-in template planner.
- **Copy to clipboard** — copy a plain-text version of the plan in one click.
- **No account, database, or analytics** — nothing is stored by this app.
- **Responsive and accessible** — keyboard-friendly controls, visible focus states, live status regions, and reduced-motion support.
- **Tested core logic** — 41 Vitest tests cover input validation, AI output validation, demo schedule coverage, and rate limiting.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router) + React 19 + TypeScript |
| Styling | Hand-written CSS with custom properties (no CSS framework) |
| Icons | Lucide React |
| Fonts | Manrope + Instrument Serif via `next/font/google` |
| Server API | Next.js Route Handler at `POST /api/plan` |
| AI provider | OpenAI-compatible Chat Completions API (optional) |
| Tests | Vitest |
| Hosting | Vercel (automatic Git deployments) |

## Quick start

**Prerequisites:** Node.js 24.x (minimum 20.9), npm, Git, and VS Code.

1. Open this folder in VS Code (`File → Open Folder…`).
2. Open a terminal in VS Code (`Ctrl + `` ` ``).
3. Install dependencies:

   ```powershell
   npm install
   ```

4. Optional — enable AI-personalized plans. Without this step, the app runs in Smart template mode:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   Then open `.env.local` and set `OPENAI_API_KEY`. Never commit this file.

5. Start the development server:

   ```powershell
   npm run dev
   ```

6. Open [http://localhost:3000](http://localhost:3000).

### macOS / Linux commands

```bash
npm install
cp .env.example .env.local   # optional; then edit .env.local
npm run dev
```

## Environment variables

All variables are **server-side only**. There are no `NEXT_PUBLIC_` variables in this project.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | No | _(unset)_ | Enables AI-personalized plans. When unset, the built-in Smart template is used. |
| `OPENAI_MODEL` | No | `gpt-4o-mini` | Model name sent to the Chat Completions API. |
| `OPENAI_BASE_URL` | No | `https://api.openai.com/v1` | Override for an OpenAI-compatible endpoint. Must be HTTPS (or localhost for local development). |

**Local development:** put values in `.env.local` (ignored by Git).
**Vercel:** add values in **Project → Settings → Environment Variables** for the Production and Preview environments you want to use.

Changes to environment variables on Vercel apply only to **new deployments**, so redeploy after changing them.

> **Privacy note:** when `OPENAI_API_KEY` is configured, the priorities, time window, energy level, and optional notes are sent from your server to the configured AI provider to generate the plan. When no key is configured, no external request is made. The UI reminds users not to enter sensitive details.

## How it works

```text
Browser (form)
   │  POST /api/plan  { priorities, startTime, endTime, energy, notes }
   ▼
app/api/plan/route.ts
   │  1. Best-effort rate limit + request size check
   │  2. parsePlanRequest() validates and cleans every field
   │  3. If OPENAI_API_KEY is configured on the server:
   │       lib/ai-plan.ts → AI provider → normalizeModelPlan()
   │       Any error / invalid output → fall back to step 4
   │  4. Otherwise: buildDemoPlan() (Smart template)
   ▼
{ plan: { headline, summary, blocks[], focusTip, dayWin }, source: "ai" | "demo" }
```

The response never contains API keys, raw provider errors, or configuration values.

## Security

- **Secrets never reach the browser.** `OPENAI_API_KEY` is read only in `lib/ai-plan.ts`, which imports `server-only` so the build fails if it is ever imported by a client component. No key is referenced in any client component or `NEXT_PUBLIC_` variable.
- **Environment files are ignored.** `.gitignore` excludes `.env`, `.env.*`, and `.env.local`; only the blank `.env.example` is committed.
- **Strict input validation.** `parsePlanRequest()` checks types, lengths, priority count, 24-hour time format, and window duration (30 minutes to 18 hours) before anything else happens.
- **Strict AI output validation.** `normalizeModelPlan()` requires valid block types, contiguous blocks that exactly fill the requested window, realistic block lengths, a focus block, and length-limited text. Invalid output is discarded and the template planner is used instead.
- **No secret leakage in errors.** Provider failures are logged as a short message without request headers, response bodies, or keys. The client receives only a generic status.
- **Safe request handling.** JSON body size is capped at 10 KB, responses are `Cache-Control: no-store`, AI calls time out after 25 seconds, and model input is clearly delimited as untrusted data.
- **Security headers.** `next.config.ts` sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`; `X-Powered-By` is disabled.
- **Best-effort rate limiting.** `/api/plan` allows 12 requests per minute per client IP on a single warm server instance. This slows casual abuse but is **not** a globally shared limiter on serverless. For a high-traffic production app, add Vercel Firewall rate limiting or a durable store such as Upstash Redis.
- **No persistence.** Plans and personal inputs are not written to a database, file, or log.

If a key is ever exposed, revoke it in the provider dashboard immediately, create a new one, update it in Vercel, and redeploy. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the full checklist.

## Project structure

```text
dailymate-ai/
├─ app/
│  ├─ api/plan/route.ts        # POST /api/plan — the only server endpoint
│  ├─ globals.css              # Design system + responsive styles
│  ├─ icon.svg                 # Favicon
│  ├─ layout.tsx               # Fonts, metadata, viewport
│  └─ page.tsx                 # Renders the app shell
├─ components/
│  ├─ daily-mate-app.tsx       # Page layout: header, hero, principles, footer
│  ├─ hero-preview.tsx         # Decorative sample-day preview
│  ├─ logo.tsx                 # Brand mark
│  ├─ plan-result.tsx          # Empty / loading / generated plan states
│  └─ planner.tsx              # Client-side form + API request state
├─ docs/
│  └─ DEPLOYMENT.md            # Step-by-step GitHub + Vercel guide
├─ lib/
│  ├─ ai-plan.ts               # Server-only AI provider integration
│  ├─ demo-plan.ts             # Built-in Smart template planner
│  ├─ plan.ts                  # Shared types, validation, formatting
│  └─ rate-limit.ts            # Best-effort in-memory rate limiter
├─ tests/
│  └─ plan.test.ts             # Vitest unit tests
├─ .editorconfig
├─ .env.example                # Blank template for local env values
├─ .gitignore
├─ .nvmrc                      # Node 24
├─ eslint.config.mjs
├─ next.config.ts              # Security headers
├─ package.json
├─ tsconfig.json
├─ vercel.json                 # Minimal Vercel framework hint
└─ vitest.config.mts
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the local development server at `http://localhost:3000`. |
| `npm run build` | Create an optimized production build. |
| `npm run start` | Serve the production build locally (run `npm run build` first). |
| `npm run lint` | Run ESLint with the Next.js Core Web Vitals + TypeScript rules. |
| `npm run typecheck` | Run the TypeScript compiler with no output files. |
| `npm test` | Run the Vitest test suite once. |

## Deploying to GitHub and Vercel

The project is ready for a GitHub → Vercel Git integration:

1. Create an empty GitHub repository (no README, `.gitignore`, or license).
2. Push this project's `main` branch to GitHub.
3. Import the repository at [vercel.com/new](https://vercel.com/new). Vercel auto-detects Next.js.
4. Optionally add `OPENAI_API_KEY` in Vercel's Environment Variables.
5. Deploy.

Once imported, **every push to `main` automatically creates a Production deployment**, and pushes to other branches or pull requests create Preview deployments. No GitHub Actions workflow or Vercel CLI is required.

Follow the complete walkthrough — including every command and how to verify automatic deployments — in **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| The plan badge says **Smart template** but you configured a key | Confirm `OPENAI_API_KEY` is set for the environment you are viewing (Production vs Preview), then redeploy. Check Vercel Function logs for `[DailyMate] AI plan failed` to see the short reason. |
| `npm run build` fails with a Node version error | Use Node.js 20.9 or newer; Node 24 is recommended (`.nvmrc`). |
| A Vercel deployment did not trigger | Confirm the push went to `main` and that **Project → Settings → Git → Production Branch** is `main`. |
| `429` from `/api/plan` | The in-memory rate limit was reached (12 requests/minute). Wait a minute and try again. |
| Microsoft Edge / Chrome shows an old version after deploy | Hard-refresh (`Ctrl + Shift + R`). Vercel serves the newest production deployment at your production URL. |
| You see a Git author you did not expect on the first commit | See the Git identity note in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#git-identity). |
