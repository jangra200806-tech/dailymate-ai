# Deploying DailyMate AI

This guide walks through deploying DailyMate AI to the existing Vercel project, adding the Gemini API key safely, verifying everything works, and updating the app later from VS Code.

- **GitHub repository:** <https://github.com/jangra200806-tech/dailymate-ai> (branch `main`)
- **Vercel project:** `dailymate-ai`
- **Production URL:** <https://dailymate-ai-lilac.vercel.app>

> **Golden rule:** the Gemini API key is a password. Add it only in the Vercel dashboard (or in your local `.env.local` file). Never paste it into chat, an issue, a screenshot, a commit or any file that starts with `VITE_`.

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
4. In production, the browser calls those `/api/*` routes. Each function reads `GEMINI_API_KEY` from its server environment and calls Gemini. The key never reaches the browser.

The app uses hash-based navigation (`#/chat`, `#/writing`, `#/planner`, `#/study`, `#/summarize`), so no SPA rewrite rules are needed.

---

## 2. One-time Vercel project settings

These should already be in place after the first deployment of this version. Check them once:

1. Open <https://vercel.com> → your **dailymate-ai** project → **Settings** → **General**.
2. **Framework Preset:** Vite (also declared in `vercel.json`).
3. **Root Directory:** `./` (repository root).
4. **Build Command:** default (`npm run build` from `package.json`).
5. **Output Directory:** default (`dist`).
6. **Node.js Version:** 20.x or newer (24.x recommended; matches `.nvmrc`).
7. **Production Branch:** `main`.

If the Framework Preset still says Next.js from the older version of the project, switch it to **Vite** and save.

---

## 3. Add the Gemini API key (server-side only)

1. Create an API key at <https://aistudio.google.com/apikey> (Google AI Studio). Copy it immediately; keep it private.
2. In Vercel open your project → **Settings** → **Environment Variables**.
3. Add a new variable:
   - **Key:** `GEMINI_API_KEY`
   - **Value:** your key
   - **Environments:** check **Production** and **Preview** (Development is optional).
4. Click **Save**.
5. Optional variables:
   - `GEMINI_MODEL` — defaults to `gemini-2.5-flash`. Only set this to use another Gemini model.
   - `GEMINI_BASE_URL` — leave unset in production. It exists only for testing against a compatible mock endpoint.
6. **Redeploy** so the running functions receive the new variable:
   - Go to **Deployments** → open the latest deployment's **⋯** menu → **Redeploy**, or push any new commit to `main`.

> Changing environment variables does not update already-built deployments. A redeploy is required.

---

## 4. Verify the deployment

1. Open <https://dailymate-ai-lilac.vercel.app>. You should see the new DailyMate AI dashboard (dark sidebar, warm paper background, light/dark toggle in the top bar).
2. Open **AI Chat**, send "Give me three ideas for a productive morning", and confirm a reply appears after the typing indicator.
3. Try one flow in each tool: **Writing** (generate an email), **Planner** (add and tick off a task), **Study Helper** (explain a topic), **Summarizer** (paste a paragraph).

### Quick API checks with PowerShell

A missing key returns HTTP 503 with code `AI_NOT_CONFIGURED` (this is expected until step 3 is done):

```powershell
# Health check: validation should reject an empty body with 400
try {
  Invoke-RestMethod -Method Post -Uri "https://dailymate-ai-lilac.vercel.app/api/chat" `
    -ContentType "application/json" -Body '{"messages":[]}'
} catch {
  $_.ErrorDetails.Message
}
```

Once the key is configured, a real request should return `{ "text": "..." }`:

```powershell
$body = @{ messages = @(@{ role = "user"; content = "Say hello in five words." }) } | ConvertTo-Json -Depth 5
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
   GEMINI_API_KEY=your_key_here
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
| AI tools show "AI isn't configured yet…" | `GEMINI_API_KEY` is missing from the environment the deployment uses, or the deployment was not redeployed after adding it. | Add the variable for **Production** (and Preview), then redeploy. |
| "The AI service rejected the credentials" (`AI_AUTH`) | Key is wrong, disabled, or restricted. | Create a fresh key in Google AI Studio and update the Vercel variable; redeploy. |
| "The AI service is busy right now" (`AI_BUSY`) | Gemini quota or temporary rate limit. | Wait a moment and retry, or check your Google AI Studio quota. |
| "Rate limit reached" (`RATE_LIMITED`, HTTP 429) | More than 30 requests per minute from one IP to one endpoint. | Wait a minute. For busier apps, use a durable limiter such as Vercel Firewall or Upstash Redis. |
| HTTP 404 or "model not found" | `GEMINI_MODEL` is set to a model your key cannot use. | Remove `GEMINI_MODEL` (defaults to `gemini-2.5-flash`) or set a valid model, then redeploy. |
| `npm run build` fails on Vercel | TypeScript or lint/build error in the pushed code. | Run `npm run build` and `npm test` locally, fix the errors, push again. |
| Old Next.js page still shows | The deployment failed or hasn't finished, or the browser is showing a cached page. | Check the Vercel **Deployments** logs and hard-refresh the page. |

---

## 8. Security notes

- `GEMINI_API_KEY` is read at request time in `api/_lib/gemini.ts` and sent only to Gemini in the `x-goog-api-key` header. It is never returned to the browser, logged, or embedded in error messages.
- No environment variable uses the `VITE_` prefix, so nothing secret is bundled into the frontend.
- All routes validate and cap input sizes, reject malformed JSON, rate-limit by IP, and return `Cache-Control: no-store` plus `X-Content-Type-Options: nosniff`.
- `.env`, `.env.local` and other `.env.*` files (except `.env.example`) are gitignored. If a key is ever exposed, revoke it in Google AI Studio and create a new one.
- Chats and tasks are stored only in the visitor's browser (`localStorage` keys `dailymate.chats.v1`, `dailymate.tasks.v1`); the theme is stored in `dailymate.theme`. There is no account system or database.
