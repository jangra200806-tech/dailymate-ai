# Deploying DailyMate AI

This guide walks through deploying DailyMate AI to the existing Vercel project, adding the Groq (and optional SerpAPI) keys safely, verifying everything works, and updating the app later from VS Code.

- **GitHub repository:** <https://github.com/jangra200806-tech/dailymate-ai> (branch `main`)
- **Vercel project:** `dailymate-ai`
- **Production URL:** <https://dailymate-ai-lilac.vercel.app>

> **Golden rule:** API keys are passwords. Add them only in the Vercel dashboard (or in your local `.env.local` file). Never paste them into chat, an issue, a screenshot, a commit or any file that starts with `VITE_`.

---

## 1. How the deployment works

1. You push code to the `main` branch on GitHub.
2. Vercel detects the new commit and runs `npm install` then `npm run build` (TypeScript check + Vite build into `dist/`).
3. Vercel serves `dist/` as a static site and turns every file in `api/` into a serverless function:
   - `api/chat.ts` → `/api/chat`
   - `api/write.ts` → `/api/write`
   - `api/study.ts` → `/api/study`
   - `api/summarize.ts` → `/api/summarize`
   - files inside `api/_lib/` are shared helpers and are **not** exposed as routes.
4. In production, the browser calls those `/api/*` routes. Each function reads `GROQ_API_KEY` (and optional `SERPAPI_KEY`) from its server environment and calls Groq / SerpAPI. The keys never reach the browser.

> **Important:** relative imports inside `api/` include explicit `.js` extensions (for example `./_lib/groq.js`) because Vercel runs these files as native Node ESM. Keep those extensions when editing or adding server files, otherwise `/api/*` fails at runtime with `ERR_MODULE_NOT_FOUND` and HTTP 500.

The app uses hash-based navigation (`#/chat`, `#/writing`, `#/planner`, `#/study`, `#/summarize`), so no SPA rewrite rules are needed.

---

## 2. One-time Vercel project settings

These should already be in place after the first deployment of this version. Check them once:

1. Open <https://vercel.com> → your **dailymate-ai** project → **Settings** → **General**.
2. **Framework Preset:** Vite (also declared in `vercel.json`).
3. **Root Directory:** `./` (repository root).
4. **Build Command:** default (`npm run build` from `package.json`).
5. **Output Directory:** default (`dist`).
6. **Node.js Version:** 20.19 or newer (24.x is pinned in `.nvmrc`; the project may run Node 26.x on Vercel).
7. **Production Branch:** `main`.

If the Framework Preset still says Next.js from the older version of the project, switch it to **Vite** and save.

---

## 3. Add the API keys (server-side only)

### Required for AI features: `GROQ_API_KEY`

1. Create an API key at <https://console.groq.com/keys> (Groq Cloud → API Keys). Copy it immediately; keep it private.
2. In Vercel open your project → **Settings** → **Environment Variables**.
3. Add a new variable:
   - **Key:** `GROQ_API_KEY`
   - **Value:** your Groq key
   - **Environments:** check **Production** and **Preview** (Development is optional).
4. Click **Save**.
5. Optional variables:
   - `GROQ_MODEL` — defaults to `openai/gpt-oss-120b`. Only set this to use another Groq chat model.
   - `GROQ_BASE_URL` — leave unset in production. It exists only for testing against a compatible OpenAI-style mock endpoint (HTTPS required; HTTP is allowed only for localhost).

### Optional: `SERPAPI_KEY` (live web search in AI Chat)

1. Create a SerpAPI key at <https://serpapi.com/manage-api-key>.
2. Add a Vercel environment variable:
   - **Key:** `SERPAPI_KEY`
   - **Value:** your SerpAPI key
   - **Environments:** **Production** and **Preview**.
3. Optional: `SERPAPI_BASE_URL` — leave unset in production; test-only override (same HTTPS/localhost rules as above).

Without `SERPAPI_KEY`, the rest of the app works normally; toggling Web search in Chat returns a clear `SEARCH_NOT_CONFIGURED` message.

### Redeploy

**Changing environment variables does not update already-built deployments. A redeploy is required:**

- Go to **Deployments** → open the latest deployment's **⋯** menu → **Redeploy**, or push any new commit to `main`.

---

## 4. Verify the deployment

1. Open <https://dailymate-ai-lilac.vercel.app>. You should see the DailyMate AI dashboard (dark sidebar, warm paper background, light/dark toggle in the top bar).
2. Open **AI Chat**, send "Give me three ideas for a productive morning", and confirm a reply appears after the typing indicator. Press **Regenerate** to confirm a fresh reply replaces the previous one.
3. With `SERPAPI_KEY` configured, turn **Web search** on, ask a current-events question, and confirm sources appear under the reply with clickable `https://` links.
4. Try one flow in each tool:
   - **Writing:** generate an email, then use Regenerate and Copy.
   - **Planner:** add two tasks, filter by priority, tick one off.
   - **Study Helper:** explain a topic, then generate a multiple-choice quiz.
   - **Summarizer:** paste a paragraph and choose "Short notes".

### Quick API checks with PowerShell

A missing key returns HTTP 503 with code `AI_NOT_CONFIGURED` (expected until Step 3 is done):

```powershell
# Validation check: an empty messages array should return 400 (never a 500)
try {
  Invoke-RestMethod -Method Post -Uri "https://dailymate-ai-lilac.vercel.app/api/chat" `
    -ContentType "application/json" -Body '{"messages":[]}'
} catch {
  $_.ErrorDetails.Message
}
```

Once `GROQ_API_KEY` is configured, a real request should return `{ "text": "..." }`:

```powershell
$body = @{ messages = @(@{ role = "user"; content = "Say hello in five words." }) } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Method Post -Uri "https://dailymate-ai-lilac.vercel.app/api/chat" `
  -ContentType "application/json" -Body $body
```

With `SERPAPI_KEY` also configured, web search should return `{ "text": "...", "sources": [...] }`:

```powershell
$body = @{ messages = @(@{ role = "user"; content = "What happened in the news today?" }); webSearch = $true } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Method Post -Uri "https://dailymate-ai-lilac.vercel.app/api/chat" `
  -ContentType "application/json" -Body $body
```

If the deployment is protected by Vercel Authentication or Deployment Protection for preview URLs, use the production URL above or disable protection for the production domain in Vercel settings.

---

## 5. Run locally (to preview changes before pushing)

1. Install **Node.js 20.19 or newer** (Node 24 recommended).
2. In the project folder:

   ```powershell
   npm install
   Copy-Item .env.example .env.local
   ```

3. Edit `.env.local` (this file is ignored by Git) and set:

   ```dotenv
   GROQ_API_KEY=your_groq_key_here
   # Optional — enables the Web search toggle:
   SERPAPI_KEY=your_serpapi_key_here
   ```

4. Start the dev server:

   ```powershell
   npm run dev
   ```

5. Open <http://localhost:3000>. Vite serves the React app and forwards `/api/*` requests to the real handlers in `api/` through a dev-only middleware.

Running `npm run build` should finish with no errors before you push.

---

## 6. Update the app later (from VS Code)

1. Open the folder in VS Code and make your changes.
2. Run checks:

   ```powershell
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

3. Commit and push:
   - **VS Code:** Source Control panel → write a message → **Commit** → **Sync Changes** (or **Push**), **or**
   - **Terminal:**

     ```powershell
     git add .
     git commit -m "Describe your change"
     git push origin main
     ```

4. Vercel automatically builds and deploys the new commit. Open the project's **Deployments** tab, wait for the **Ready** state, then refresh the live site.
5. If something goes wrong, open the latest good deployment in Vercel → **⋯** → **Promote to Production** to roll back instantly.

---

## 7. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| AI tools show "AI isn't configured yet…" | `GROQ_API_KEY` is missing from the environment the deployment uses, or the deployment was not redeployed after adding it. | Add the variable for **Production** (and Preview), then redeploy. |
| "The AI service rejected the server's credentials" (`AI_AUTH`) | Key is wrong, revoked or restricted. | Create a fresh key at <https://console.groq.com/keys>, update the Vercel variable, then redeploy. |
| "The AI service is busy right now" (`AI_BUSY`) | Groq rate limit or temporary capacity issue. | Wait a moment and retry, or check your Groq dashboard rate limits. |
| HTTP 404 or "model unavailable" | `GROQ_MODEL` is set to a model your key cannot use. | Remove `GROQ_MODEL` (defaults to `openai/gpt-oss-120b`) or set a valid Groq model, then redeploy. |
| Web search says it "isn't configured yet" (`SEARCH_NOT_CONFIGURED`) | `SERPAPI_KEY` is missing or not redeployed. | Add `SERPAPI_KEY` for **Production** and **Preview**, then redeploy. Everything else continues to work with Web search off. |
| Web search fails with `SEARCH_AUTH` / `SEARCH_FAILED` / `SEARCH_BUSY` | SerpAPI key is invalid, the service errored, or the plan's search quota was hit. | Check the key and SerpAPI dashboard quota, wait and retry, or ask again with Web search off. |
| "Rate limit reached" (`RATE_LIMITED`, HTTP 429) | More than 30 requests per minute from one IP to one endpoint. | Wait a minute. For busier apps, use a durable limiter such as Vercel Firewall or Upstash Redis. |
| All `/api/*` routes return HTTP 500 with non-JSON output | Missing `.js` extension on a relative import in `api/`, or another runtime error in a serverless function. | Check **Deployments → Functions / Runtime Logs** for `ERR_MODULE_NOT_FOUND`; keep `.js` on all relative imports under `api/`, then redeploy. |
| `npm run build` fails on Vercel | TypeScript or lint/build error in the pushed code. | Run `npm run build` and `npm test` locally, fix the errors, push again. |
| Old Next.js page still shows | The deployment failed or hasn't finished, or the browser is showing a cached page. | Check the Vercel **Deployments** logs and hard-refresh the page. |

---

## 8. Security notes

- `GROQ_API_KEY` is read at request time in `api/_lib/groq.ts` and sent only to Groq in the `Authorization: Bearer` header. It is never returned to the browser, logged, put in URLs or embedded in error messages.
- `SERPAPI_KEY` is read at request time in `api/_lib/serp.ts` and added only to the outgoing server-side SerpAPI query string. It is never returned to the browser, logged, or embedded in error messages or prompts.
- Web search results are treated as untrusted reference data in the model prompt, and returned sources are re-filtered to `http(s)` URLs before display.
- No environment variable uses the `VITE_` prefix, so nothing secret is bundled into the frontend.
- All routes validate and cap input sizes, reject malformed JSON, rate-limit by IP, and return `Cache-Control: no-store` plus `X-Content-Type-Options: nosniff`.
- `.env`, `.env.local` and other `.env.*` files (except `.env.example`) are gitignored. If a key is ever exposed, revoke it in Groq Cloud / SerpAPI and create a new one.
- Chats and tasks are stored only in the visitor's browser (`localStorage` keys `dailymate.chats.v1`, `dailymate.tasks.v1`); the theme is stored in `dailymate.theme`. There is no account system or database.
