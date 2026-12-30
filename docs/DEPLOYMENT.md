# Deploying DailyMate AI to GitHub and Vercel

This guide takes you from the local project in VS Code to a live site on Vercel, with automatic production deployments whenever you push to `main`.

You do **not** need to install or run the Vercel CLI, create a GitHub Actions workflow, or copy any API key into GitHub. Vercel's Git integration handles automatic deployments.

```text
VS Code  →  git push  →  GitHub (main branch)  →  Vercel builds & deploys  →  live site
```

---

## 0. What is already set up

This folder is already a local Git repository on the `main` branch with an initial commit containing the project. You do **not** need to run `git init` again, and you should only run the commands below from this project folder:

```text
C:\Users\NCR\Desktop\daily mate ai
```

The project already includes:

- `.gitignore` entries for `node_modules`, `.next`, `.vercel`, and every `.env*` file except `.env.example`.
- Empty `.env.example` placeholders — no real keys.
- `vercel.json` with the Next.js framework hint.
- A passing `npm run build`, `npm run lint`, `npm run typecheck`, and `npm test`.

> **Do not run `git init` inside any other project folder.** Everything here stays isolated to DailyMate AI.

### Git identity

No Git name or email was configured on this computer, so the initial commit was created with a neutral placeholder author:

```text
DailyMate AI <dailymate-ai@users.noreply.github.com>
```

Before you make new commits — and optionally to re-author the initial commit before pushing — set your own identity. These commands apply **only to this repository** (there is no `--global` flag), so they will not change any of your other projects.

**Command 1 — set the name shown on your commits:**

```powershell
git config user.name "Your Name"
```

**Command 2 — set the email shown on your commits:**

```powershell
git config user.email "your-github-email@example.com"
```

Use the email associated with your GitHub account, or a GitHub noreply address from **GitHub → Settings → Emails** to keep your personal email private (it looks like `12345678+your-username@users.noreply.github.com`).

**Optional Command 3 — re-author the initial commit with your identity:**

```powershell
git commit --amend --reset-author --no-edit
```

`--amend` replaces the most recent commit, `--reset-author` updates its author to your newly configured name and email, and `--no-edit` keeps the existing commit message. Do this **before** pushing. If you already pushed, changing history requires a force-push — in that case it is simpler to leave the initial commit as it is.

### Check the local repository

**Command — confirm you are on `main` with a clean working tree:**

```powershell
git status
```

You should see `On branch main` and `nothing to commit, working tree clean`.

**Command — see the initial commit:**

```powershell
git log --oneline -1
```

This prints the short commit ID and message for the latest commit.

---

## 1. Create the empty GitHub repository

You will use the GitHub website for this part so you can see exactly what is being created.

1. Sign in at [github.com](https://github.com).
2. Open [github.com/new](https://github.com/new).
3. Fill in the form:
   - **Owner:** your account (or the organization that should own the project).
   - **Repository name:** `dailymate-ai` (your Vercel project name can match).
   - **Description:** optional, for example `DailyMate AI — make room for what matters.`
   - **Visibility:** **Private** or **Public** — your choice.
4. **Important — leave these unchecked:**
   - **Add a README file**
   - **Add .gitignore**
   - **Choose a license**

   This project already has its own README and `.gitignore`. Starting with an empty repository avoids two unrelated histories or merge conflicts on the first push.
5. Click **Create repository**.

GitHub now shows a "Quick setup" page for your empty repository. Copy the **HTTPS** repository URL; it looks like:

```text
https://github.com/YOUR_USERNAME/dailymate-ai.git
```

Keep this page open until the push succeeds.

---

## 2. Connect this folder to GitHub and push `main`

Open the project in VS Code (`File → Open Folder… → daily mate ai`) and open the integrated terminal (`Ctrl + `` ` ``). Make sure the terminal prompt shows the project folder.

**Command 1 — add GitHub as the `origin` remote:**

```powershell
git remote add origin https://github.com/YOUR_USERNAME/dailymate-ai.git
```

Replace `YOUR_USERNAME` and the repository name with your actual URL. A **remote** is a short nickname for a repository hosted elsewhere; `origin` is the conventional nickname for your main GitHub copy. `git remote add` does not upload anything yet.

**Command 2 — confirm the remote was saved:**

```powershell
git remote -v
```

You should see the same GitHub URL listed twice, once for `(fetch)` and once for `(push)`.

> If Git says `remote origin already exists`, view it with `git remote -v`. To correct the URL, run `git remote set-url origin https://github.com/YOUR_USERNAME/dailymate-ai.git`.

**Command 3 — push the local `main` branch to GitHub:**

```powershell
git push -u origin main
```

What this does:

- `git push` uploads commits from your local repository to GitHub.
- `origin` is the remote nickname from step 1.
- `main` is the branch being uploaded.
- `-u` (short for `--set-upstream`) links your local `main` to `origin/main`. After this, plain `git push` and `git pull` work without repeating the branch name.

**Authentication:** Git Credential Manager may open a browser window or terminal prompt to sign in to GitHub. Sign in normally. If GitHub asks for a password and rejects your account password, create a **personal access token** with `repo` scope under **GitHub → Settings → Developer settings → Personal access tokens**, and paste the token when Git asks for a password. Never paste a token into a source file or commit it — and do not put it in the remote URL.

When the push finishes, refresh the GitHub page. You should see all project files, the `main` branch, and your commit.

---

## 3. Import the repository into Vercel

1. Go to [vercel.com/login](https://vercel.com/login) and choose **Continue with GitHub**. Authorize Vercel if asked.
2. In the Vercel dashboard, click **Add New…** → **Project**.
3. In the **Import Git Repository** section, find `dailymate-ai` and click **Import**.
   - If the repository is not listed, click **Adjust GitHub App Permissions** / **Configure GitHub App**. Grant Vercel access to **All repositories** or **Only select repositories** and choose `dailymate-ai`, then save and return to the import screen.
4. On the **Configure Project** screen, confirm these settings:

   | Setting | What to choose |
   | --- | --- |
   | **Project Name** | `dailymate-ai` (or any name you like; this becomes part of the `.vercel.app` URL) |
   | **Framework Preset** | **Next.js** — usually detected automatically from `package.json` and `next.config.ts` |
   | **Root Directory** | `./` (leave as the repository root) |
   | **Build Command** | Leave the default / override off (`next build` is read from `package.json`) |
   | **Output Directory** | Leave the default / override off (Next.js uses `.next`) |
   | **Install Command** | Leave the default / override off (`npm install`) |
   | **Node.js Version** | **24.x** if shown (anything 20.9 or newer works; `.nvmrc` asks for 24) |

5. **Environment Variables (optional):** leave this empty if you want the built-in **Smart template** planner. To enable AI-personalized plans, add:

   | Name | Value | Environments |
   | --- | --- | --- |
   | `OPENAI_API_KEY` | your real provider key | Production and Preview |
   | `OPENAI_MODEL` | optional, e.g. `gpt-4o-mini` | Production and Preview (only if you want a value different from the default) |
   | `OPENAI_BASE_URL` | optional, only for an OpenAI-compatible endpoint | Production and Preview (only if needed) |

   Important:
   - **Never** prefix these names with `NEXT_PUBLIC_`. Names without that prefix stay on the server, and this project never reads them in the browser.
   - Leave the **Development** environment unchecked unless you also plan to use Vercel CLI later; local `npm run dev` reads `.env.local`, not Vercel's variables.

6. Click **Deploy**.

Vercel installs dependencies, runs the production build, and deploys the result. This usually takes one to two minutes. When it finishes, you will see a "Congratulations!" screen and a production URL such as:

```text
https://dailymate-ai-your-team.vercel.app
```

Click the URL to open your live site.

### Verify the live deployment

1. Click **See a sample plan** (or scroll to the planner and click **Try a sample day**). A generated plan should appear in the right-hand card.
2. Confirm the plan badge:
   - **Smart template** means no AI key is configured and the built-in planner is working. This is a complete, working app.
   - **AI-personalized** means Vercel found `OPENAI_API_KEY`, called the provider, and the response passed validation.
3. If you expected AI-personalized plans and see Smart template, see [Troubleshooting](#7-troubleshooting).

---

## 4. Confirm automatic deployment on every push to `main`

When you import a repository through Vercel's Git integration, the production branch is normally set to `main` automatically. Confirm it once:

1. Open your project in the [Vercel dashboard](https://vercel.com/dashboard).
2. Go to **Settings → Git**.
3. Check:
   - **Connected Git Repository** is `YOUR_USERNAME/dailymate-ai`.
   - **Production Branch** is `main`.
4. Go to **Deployments**. The latest deployment should be labeled **Production** and linked to your initial commit.

From this point on:

- **Push to `main`** → Vercel creates a new **Production** deployment and updates your live URL when it is ready.
- **Push another branch or open a pull request** → Vercel creates a **Preview** deployment with its own URL, without changing production.

No extra workflow file is needed. Adding a GitHub Actions workflow that runs the Vercel CLI would create a second, competing deployment path and require storing another secret in GitHub — this project intentionally avoids that.

### Optional end-to-end test

Make a harmless edit locally, push it, and watch Vercel deploy.

1. In VS Code, open `README.md` and add a line such as `Deployment test.` at the end. Save the file.
2. In the terminal, run each command below.

   **Command — review what changed:**

   ```powershell
   git status
   ```

   `git status` shows modified files and staged changes. `README.md` should appear as modified.

   **Command — see the exact line changes:**

   ```powershell
   git diff
   ```

   `git diff` shows unstaged changes line by line. Confirm only your harmless README line is there.

   **Command — stage the file:**

   ```powershell
   git add README.md
   ```

   `git add` moves the change into the staging area, meaning "include this in my next commit."

   **Command — create the commit:**

   ```powershell
   git commit -m "docs: test automatic deployment"
   ```

   `git commit` saves the staged changes to local history with the message after `-m`. This requires the Git identity you configured in [Git identity](#git-identity).

   **Command — push to GitHub:**

   ```powershell
   git push
   ```

   Because you used `git push -u origin main` earlier, plain `git push` now sends `main` to `origin/main`.

3. Open **Vercel → your project → Deployments**. Within a few seconds you should see a new deployment appear for your commit, move from **Building** to **Ready**, and become the current Production deployment.
4. Reload your production URL to confirm the change is live.

You can undo the test edit by deleting the README line, then running `git add README.md`, `git commit -m "docs: remove deployment test"`, and `git push`. That push will deploy again.

---

## 5. Environment variables and secrets

### Where each secret lives

| Location | What belongs there | Committed to Git? |
| --- | --- | --- |
| `.env.example` | Blank variable names only, as documentation | Yes |
| `.env.local` | Your real local values for `npm run dev` | **No** — ignored by `.gitignore` |
| Vercel → Project → Settings → Environment Variables | Real values for Production and Preview | **No** — stored by Vercel, masked in the dashboard |
| Source code | Never a real key | — |

The only place this project reads `OPENAI_API_KEY`, `OPENAI_MODEL`, and `OPENAI_BASE_URL` is `lib/ai-plan.ts`, which is imported only by the server route `app/api/plan/route.ts`. The file imports `server-only`, so the Next.js build fails if a client component ever tries to import it.

### Setting or changing a value in Vercel

1. Open **Vercel → your project → Settings → Environment Variables**.
2. Add a variable or use the edit menu on an existing one.
3. Choose the environments: **Production** and **Preview** (and **Development** only if you will use Vercel CLI).
4. Save.
5. **Redeploy** so the new value takes effect: go to **Deployments**, open the three-dot menu on the latest Production deployment, and choose **Redeploy**. Environment changes do not retroactively modify existing deployments.

For local development, edit `.env.local` and restart `npm run dev`.

### Rotating a key

1. Create a new key in your AI provider's dashboard and revoke the old one.
2. Update `.env.local` locally.
3. Update the variable in Vercel and redeploy.
4. Submit a plan and confirm the badge shows **AI-personalized**.

### If a key is accidentally exposed

Treat it as compromised immediately:

1. Revoke it in the provider dashboard and create a replacement.
2. Update `.env.local` and Vercel, then redeploy.
3. If it was committed or pushed, remove it from the repository and, if necessary, from Git history (for example with `git filter-repo`). Pushing a new commit that deletes the file is **not** enough — the old commit still contains the secret.
4. Check provider usage/billing for anything you did not expect.

Never send a real key in chat, screenshots, issues, or pull requests.

---

## 6. Optional: custom domain

1. In Vercel, open **Project → Settings → Domains**.
2. Add your domain or subdomain and follow the DNS records Vercel shows.
3. Vercel issues HTTPS automatically. No application code changes are needed.

---

## 7. Troubleshooting

| Problem | What to check |
| --- | --- |
| `git push` asks for a password or is rejected | Sign in through Git Credential Manager, or use a personal access token with `repo` scope as the password. Do not embed the token in the remote URL. |
| `remote origin already exists` | Run `git remote -v` to see the current URL, then `git remote set-url origin <correct-url>`. |
| Vercel does not list the repository | Click **Adjust GitHub App Permissions** and grant Vercel access to `dailymate-ai`, then return to **Add New → Project**. |
| Vercel build fails | Run `npm ci` and `npm run build` locally and fix any errors before pushing. Check the Vercel build log for the first error line. |
| "No Framework Preset" or wrong root | Set **Framework Preset** to **Next.js** and **Root Directory** to `./` in the import screen or **Settings → Build & Deployment**. |
| The plan badge says Smart template after adding a key | Confirm `OPENAI_API_KEY` exists in the **Production** environment, then **Redeploy**. Open **Deployments → latest → Logs / Functions** and look for `[DailyMate] AI plan failed; using Smart template instead.` with a short reason. |
| The plan takes a moment, then falls back to Smart template | The provider request failed, timed out, or returned a plan that did not pass strict validation. Check the provider key, quota, model name, and the Function logs. |
| Pushing does not create a deployment | Confirm `git branch --show-current` prints `main`, `git remote -v` points to the right repository, and **Settings → Git → Production Branch** is `main`. Check **Deployments** for a new entry. |
| `429` response / "planning quickly" message | `/api/plan` limits each client to 12 requests per minute per warm server instance. Wait a minute. For stronger, globally shared limits, use Vercel Firewall or a durable store such as Upstash Redis. |
| Local page does not reflect a Vercel environment change | Vercel variables do not reach local `npm run dev`. Put values in `.env.local` and restart the dev server. |

---

## 8. Deployment checklist

- [ ] Git identity set for this repository (optional initial commit re-authored before pushing).
- [ ] Empty GitHub repository created without README, `.gitignore`, or license.
- [ ] `git remote -v` shows the correct GitHub URL for `origin`.
- [ ] `git push -u origin main` completed and files are visible on GitHub.
- [ ] Vercel project imported with **Framework Preset: Next.js** and **Root Directory: `./`**.
- [ ] Optional `OPENAI_API_KEY` added in Vercel for **Production** and **Preview** (never prefixed with `NEXT_PUBLIC_`).
- [ ] Production URL opens and the planner generates a plan.
- [ ] **Settings → Git** shows **Production Branch: `main`**.
- [ ] A new push to `main` produces a new Production deployment in **Deployments**.
- [ ] `.env.local` is not tracked (`git status` never lists it).
