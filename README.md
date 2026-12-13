# Ku ta blej?

A search engine and directory for Albanian-language online shops (Albania, Kosovo, North Macedonia,
Montenegro). Products are collected automatically from each shop. Visitors search and browse them here,
then click through to buy on the shop's own site. This site takes no orders.

- **Website**: Next.js (App Router) + MySQL (Drizzle ORM). Albanian by default, English under `/en`;
  URL paths are English in both languages.
- **Admin panel** (`/admin`): add shops (with detection and a test preview), review discovered shops,
  map shop categories, see sync runs and errors.
- **Workers** (GitHub Actions): `worker/sync.ts` scrapes shops (WooCommerce and Shopify APIs, sitemaps +
  JSON-LD, CSS selectors, headless Chromium) and `worker/discover.ts` finds new shops. They talk to the
  site only through its token-protected `/api/worker/*` endpoints.
- **Maintenance** (`worker/maintenance.ts`, daily cron on the server): exchange rates, category
  mapping, home-page highlights, cleanup.

Deployment (Hostinger + GitHub Actions) is described in [DEPLOY.md](DEPLOY.md).

## Run locally

Needs Node.js 20.9+ and Docker.

```powershell
npm ci
```

```powershell
docker compose up -d
```

Copy `.env.example` to `.env` and fill in `ADMIN_PASSWORD_HASH` (`node scripts/hash-password.mjs "password"`;
in `.env`, write each `$` of the hash as `\$`), `SESSION_SECRET` and `WORKER_TOKEN` (32+ random characters).
Then:

```powershell
npm run db:migrate; npm run db:seed
```

```powershell
npm run dev
```

In a second terminal, scrape the shops that are due (stop it any time; it resumes where it left off):

```powershell
npm run worker:sync
```

Other commands:

| Command | What it does |
|---|---|
| `npm run worker:discover` | Look for new shops and queue them under Admin → Candidates |
| `npm run maintenance` | Run the daily maintenance tasks |
| `npm test` | Unit tests (parsing, extraction, adapters, categorization) |
| `npx tsx scripts/probe-shop.ts https://shop.al 5` | Show what the scraper detects and extracts for a site |

## Adding shops

- **By hand**: Admin → Shops → Add shop. Enter the URL; the platform is detected and a test preview shows
  the first products before saving.
- **Seed list**: `data/seed-shops.json` (loaded by `npm run db:seed`).
- **Discovery**: suggestions from the public form, `data/seed-candidates.txt`, links on known shops,
  directory pages and queries in `data/discovery-sources.json`, and the Brave Search API if a key is set.

## Politeness

The bot identifies itself as `AlbShopBot/1.0`, sends about one request per second per shop (slower if the
shop's robots.txt sets a `Crawl-delay`), backs off when rate-limited, and stores only facts (name, price,
image link, product URL). It does not follow robots.txt `Disallow` rules for public product pages, since
the site only sends shoppers to the shops. It does not get around blocks: a shop that answers 403 or shows
a bot check is skipped. Shops can opt out from Admin → Settings.
