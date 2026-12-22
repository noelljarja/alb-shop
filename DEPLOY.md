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
   - Node.js version: **22** (20.9 or newer works; not 24.13.1+, see `next.config.ts`)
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

### Load the starting data (once, and after schema or shop-list changes)

The categories, exchange rates and the curated shop list come from `data/`; the tables come from the
migrations in `drizzle/`. The deployed app folder holds only the server bundle, so the job scripts are
built in a folder of their own over SSH (hPanel → **Advanced → SSH Access**).

`node` is not on the SSH path on Hostinger; each session starts with:

```bash
export PATH=/opt/alt/alt-nodejs22/root/usr/bin:$PATH
```

Copy the source that Hostinger checked out and build the job scripts:

```bash
mkdir -p ~/kutablej-jobs
cp -r ~/domains/YOUR-SITE/hbuilds/last-source/. ~/kutablej-jobs/
cd ~/kutablej-jobs
npm ci --no-audit --no-fund
npm run build:jobs
```

Create `~/kutablej-jobs/.env` (cron jobs do not see the panel's environment variables) with at least
`DATABASE_URL`, then `chmod 600 .env`, and run:

```bash
node --env-file=.env worker-dist/migrate.js
node --env-file=.env worker-dist/seed.js
```

Both are safe to run again: migrations already applied are skipped, categories are updated and existing
shops are left alone. After a deploy that adds a migration or shops, repeat the `cp`, `npm ci`,
`build:jobs`, migrate and seed steps.

**Passwords with special characters.** `DATABASE_URL` is a URL, so in the password write `/` as `%2F`,
`?` as `%3F`, `!` as `%21`, `@` as `%40`, `#` as `%23` and `%` as `%25` (it is decoded when connecting),
or use a password of letters and digits only. Otherwise the build fails with `ERR_INVALID_URL`.

## 5. Daily maintenance cron (hPanel)

Maintenance refreshes exchange rates and prices in Lek, scores products for the home page, frees shops held
by workers that died, and deletes old history. It runs the copy from step 4, which a deploy does not update:
a copy from before 20 December 2026 also re-sorts products with its old category rules, so renew it.

hPanel → **Advanced → Cron Jobs** → custom command, once a day (for example 04:30), using the folder and
`.env` from step 4:

```
/opt/alt/alt-nodejs22/root/usr/bin/node --env-file=/home/USER/kutablej-jobs/.env /home/USER/kutablej-jobs/worker-dist/maintenance.js
```

Hostinger limits: the command must be at most 255 characters and must not contain `%` (an encoded
password in `.env` is fine); a job may run 30 minutes (this one takes seconds).

You can also start it by hand over SSH to check it: it prints one line per task.

## 6. GitHub Actions secrets

Repository → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `WORKER_API_URL` | `https://your-domain.al` (no trailing slash) |
| `WORKER_TOKEN` | the same value as on Hostinger |
| `BRAVE_SEARCH_KEY` | optional: a [Brave Search API](https://brave.com/search/api/) key; discovery then also searches the web (about 6 queries a day). Brave has no free plan any more: each plan includes $5 of monthly credit (about 1,000 searches), which covers this, but needs a card. |
| `GEMINI_API_KEY` | optional: a free [Google AI Studio](https://aistudio.google.com/apikey) key; the AI review then sorts every product once by its name, shop and shop category, plus the shop categories the keyword rules cannot map. The first pass over all products takes several days (each run stops at the free daily limit and the next day's continues); after that only new products are sent. Discovery also uses it once a week to search Google for new shops (one request; whether a free key allows Google search depends on Google's current free tier, and the run just logs it if not). Only public category and product names are sent; on the free tier Google may use them to improve its models. |

Turn the scheduled workflows back on. Sync, Discover and Keep-alive were turned off after the first push,
so they wouldn't fail before the site and secrets existed. Either run this
(with the [GitHub CLI](https://cli.github.com/), signed in), or click **Enable workflow** on each one under **Actions**:

```powershell
foreach ($wf in "sync.yml","discover.yml","keepalive.yml","categorize.yml") { gh workflow enable $wf --repo noelljarja/alb-shop }
```

Then **Actions → Sync shops → Run workflow** to start the first sync by hand. The first full pass over all
shops takes a few runs; each run stops after about 100 minutes and the next one continues where it stopped.

The workflows:

- `sync.yml`: every 2 hours, 4 parallel shards; shard 4 also installs Chromium for shops that need a browser.
  A shard whose machine cannot reach the website for 4 minutes stops with a warning and leaves its shops
  to the others; the run only fails for this when no shard gets through.
- `discover.yml`: daily; new shops appear under **Admin → Candidates** for review. Run it by hand with
  **Also search Google through Gemini** ticked to try the Gemini search outside its weekly turn.
- `keepalive.yml`: monthly; GitHub pauses scheduled workflows after 60 days without repository activity,
  and this re-enables them.
- `categorize.yml`: once a day; first re-sorts every shop with the keyword rules, one request per shop,
  then asks Gemini for the category of every product on show (in stock) not answered yet (100 per
  request, up to 200 requests a run, stopping at the free daily limit; while Gemini is overloaded it waits an hour and asks again, up to 4 times), and about shop categories the rules
  could not map or whose products disagree with them. An answer wins over the keyword rules; a product it
  finds no category for (e.g. a menu label scraped as a product) gets none. Does nothing without
  `GEMINI_API_KEY`. Shop category answers show as "(AI)" under **Admin → Category mapping**, where
  **Reset AI mappings** undoes all AI answers.
- Category names and keywords (`data/categories.json`) are brought into the database on start when their
  entry in the file changed; edits made in admin stay until then. The daily
  `categorize.yml` run re-sorts the products with them. Keywords marked `!` count only in shop category names,
  not in product names (`scripts/name-weak.ts` marks them from reviewed products).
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

## 9. Gift helper

The 🎁 button on every page opens a chat that suggests gifts. It answers on the website itself, without AI: a
dictionary (`src/shared/gift-words.ts`) and a list of gift ideas (`src/shared/gift-ideas.ts`) turn a request into
product searches. Nothing needs to be set up; its table is created on first use.

Once a day the **Review categories (AI)** workflow also sends Gemini the requests the helper did not understand and
those visitors rated 👎, and gets new words and gift ideas back. The website checks each one (the word must come from
a real request, the idea must find at least 4 products). See and undo what it learned under **Admin → Gift helper**.

Messages are kept only for those requests, without names, numbers or who wrote them, for 30 days. The chat and
the About page tell visitors that such requests go to Google Gemini.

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
