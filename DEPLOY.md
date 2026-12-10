# Deploying Ku ta blej?

The project runs in three places:

| Where | What runs there |
|---|---|
| **Hostinger** (Business, Node.js Web App) | The Next.js website, admin panel and worker API, plus the MySQL database |
| **GitHub Actions** (public repo, free) | Scraping (`sync.yml`, every 2 h) and shop discovery (`discover.yml`, daily) |
| **Hostinger cron** | Daily maintenance (`worker-dist/maintenance.js`), about a second of work |

GitHub Actions never connects to MySQL. It talks to the website over HTTPS (`/api/worker/*`) with a shared
`WORKER_TOKEN`, and MySQL only accepts connections from the server itself.

Hostinger's panel changes from time to time, so menu names below may differ slightly.

---

## 1. Push the code to GitHub

1. Create a **public** repository (public repos get free Actions minutes; there are no secrets in the code,
   `.env` is ignored).
2. Push this folder to its `main` branch.

## 2. Create the MySQL database (hPanel)

1. hPanel → **Databases → MySQL Databases**: create a database and a user with a strong password.
2. Note the values. The connection string is:

   ```
   mysql://USER:PASSWORD@localhost:3306/DATABASE
   ```

   URL-encode special characters in the password (`@` → `%40`, `#` → `%23`, `/` → `%2F`, `:` → `%3A`, `$` → `%24`).

Tables are created automatically on every start (`npm start` runs the migrations first).

## 3. Generate the secrets

On your computer, in this folder (after `npm ci`):

```powershell
node scripts/hash-password.mjs "choose-a-strong-admin-password"
```

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Run the second command twice: once for `SESSION_SECRET`, once for `WORKER_TOKEN`.

## 4. Create the Node.js web app (hPanel)

1. hPanel → **Websites → Add website → Node.js Apps**, and connect the GitHub repository (or upload the code).
2. Settings:
   - Node.js version: **22** (20.9 or newer works)
   - Build command: `npm run build`
   - Start command: `npm start`
3. Environment variables:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the connection string from step 2 |
   | `SITE_URL` | `https://your-domain.al` |
   | `ADMIN_USER` | your admin username |
   | `ADMIN_PASSWORD_HASH` | the bcrypt hash from step 3, pasted as is (starts with `$2b$`) |
   | `SESSION_SECRET` | random value from step 3 |
   | `WORKER_TOKEN` | the other random value from step 3 |
   | `GITHUB_TOKEN` | optional, see step 7 |
   | `GITHUB_REPO` | optional, `owner/repo` |
   | `NODE_ENV` | `production` |

4. Deploy, then open `https://your-domain.al/admin` and sign in.

### Load the starting data (once)

The categories, exchange rates and the 70 verified seed shops come from `data/`. Over SSH (hPanel →
**Advanced → SSH Access**), in the app folder:

```bash
node --env-file=.env worker-dist/seed.js
```

This needs a `.env` file in the app folder with at least `DATABASE_URL` (see step 5; the same file serves
both). It is safe to run again: categories are updated, existing shops are left alone.

## 5. Daily maintenance cron (hPanel)

Maintenance refreshes exchange rates and prices in Lek, re-runs category mapping, scores products for the
home page, frees shops held by workers that died, and deletes old history.

1. Over SSH, create `.env` in the app folder (cron jobs do not see the panel's environment variables):

   ```bash
   echo 'DATABASE_URL=mysql://USER:PASSWORD@localhost:3306/DATABASE' > .env
   chmod 600 .env
   ```

2. Find the absolute paths:

   ```bash
   pwd          # the app folder, for example /home/u123456789/domains/your-domain.al/nodejs
   which node   # the Node.js binary
   ```

3. hPanel → **Advanced → Cron Jobs** → custom command, once a day (for example 04:30):

   ```
   /path/to/node --env-file=/APP/.env /APP/worker-dist/maintenance.js
   ```

   Hostinger limits: the command must be at most 255 characters and must not contain `%`; a job may run
   30 minutes (this one takes seconds).

You can also start it by hand over SSH to check it: it prints one line per task.

## 6. GitHub Actions secrets

Repository → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `WORKER_API_URL` | `https://your-domain.al` (no trailing slash) |
| `WORKER_TOKEN` | the same value as on Hostinger |
| `BRAVE_SEARCH_KEY` | optional: a [Brave Search API](https://brave.com/search/api/) key; discovery then also searches the web (a few queries a day, within the free tier) |

Turn the scheduled workflows back on. Sync, Discover and Keep-alive were turned off after the first push,
so they wouldn't fail before the site and secrets existed. Either run this
(with the [GitHub CLI](https://cli.github.com/), signed in), or click **Enable workflow** on each one under **Actions**:

```powershell
foreach ($wf in "sync.yml","discover.yml","keepalive.yml") { gh workflow enable $wf --repo noelljarja/alb-shop }
```

Then **Actions → Sync shops → Run workflow** to start the first sync by hand. The first full pass over all
shops takes a few runs; each run stops after about 100 minutes and the next one continues where it stopped.

The workflows:

- `sync.yml`: every 2 hours, 4 parallel shards; shard 4 also installs Chromium for shops that need a browser.
- `discover.yml`: daily; new shops appear under **Admin → Candidates** for review.
- `keepalive.yml`: monthly; GitHub pauses scheduled workflows after 60 days without repository activity,
  and this re-enables them.
- `ci.yml`: typecheck, tests and build on every push.

## 7. Optional: "Sync now" and "Run discovery now" buttons

Without this, "Sync now" marks the shop as due and the next scheduled run (within 2 hours) picks it up.
With it, the button starts the workflow immediately.

1. GitHub → **Settings → Developer settings → Fine-grained personal access tokens → Generate new token**.
2. Repository access: **only this repository**. Permissions: **Actions: Read and write**.
3. On Hostinger set `GITHUB_TOKEN` to the token and `GITHUB_REPO` to `owner/repo`, then redeploy.

## 8. Statistics and Google Analytics

The site counts visits, searches and clicks itself, without cookies. To let people see them:

1. Sign in to `/admin` → **Stats users** → add a name, email and password (at least 10 characters).
2. Send them the address `https://your-domain.al/stats/login` and their password.
   You can open `/stats` yourself while signed in as admin.
3. Deactivate a user in the same page to remove their access immediately.

Visits from anyone signed in to admin or `/stats` are not counted, so test from a private window.

**Optional: Google Analytics 4.**

1. [analytics.google.com](https://analytics.google.com) → **Admin → Create → Property** → add a **Web** data stream for your domain.
2. Copy the stream's **Measurement ID** (`G-XXXXXXXXXX`).
3. On Hostinger set `NEXT_PUBLIC_GA_ID` to it, then **rebuild** the app (values starting with `NEXT_PUBLIC_` are built into the pages).

Visitors then see a cookie banner. Google Analytics loads only after they press **Prano** (Accept); the footer's
**Cookies** link lets them change their choice.

## Updating

Push to `main`. Hostinger rebuilds (or redeploy from hPanel); migrations run on start. GitHub Actions always
uses the latest code.

## Troubleshooting

- **Admin → Dashboard** lists recent sync runs, with links to the GitHub run logs, and shops with errors.
- **A shop shows "No sitemap or product URLs found"**: open the shop in admin, use **Test preview**, and
  under *Adapter settings* add sitemap URLs or listing URLs and CSS selectors.
- **Workers get HTTP 401**: `WORKER_TOKEN` differs between GitHub and Hostinger (it must be at least 32
  characters).
- **Some shops block GitHub's servers** (Cloudflare bot protection): they are marked as errors with the
  reason. A self-hosted runner on another network is the fix if one of them matters.
- **A shop asks to be removed**: add its domain under **Admin → Settings → Opt-out domains**. It is paused
  and discovery skips it.
