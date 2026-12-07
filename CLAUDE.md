# Claude instructions

Static HTML/CSS/JSON website for `justinpbarnett.com`. Zero external dependencies.

## Build & checks

Run all three before committing or deploying:

```bash
node scripts/build.mjs
node scripts/audit-site.mjs --self-test
node scripts/audit-site.mjs
```

- `scripts/build.mjs` syncs benchmark sections from `data/benchmarks.json`, renders any `status: published` Markdown essays in `writing/*.md`, and regenerates `rss.xml`.
- `scripts/audit-site.mjs` enforces Pattern 26 Act yellow (`#FFD60A`) tokens, `1200x630` OG metadata (`assets/og-card.png`), `_headers` security policy, zero em-dashes or AI-slop tells, clean JS/HTML hygiene, zero hardcoded secrets, valid JSON/RSS, zero broken local links, and strict OPSEC checks.

## Deployment

Use Cloudflare Pages via Wrangler. Do not use Vercel for this site.

- Cloudflare Pages project: `justinpbarnett`
- Production domain: `justinpbarnett.com`
- Pages domain: `justinpbarnett.pages.dev`

Preferred deploy command from the repo root:

```bash
tmp=$(mktemp -d)
cp index.html benchmarks.html writing.html rss.xml _headers "$tmp"/
cp -R assets data "$tmp"/
if compgen -G "writing/*.html" > /dev/null; then mkdir -p "$tmp/writing" && cp writing/*.html "$tmp/writing/"; fi
wrangler pages deploy "$tmp" --project-name justinpbarnett --branch main --commit-dirty=true
```

Verify after deploy:

```bash
curl -I https://justinpbarnett.com/
curl -I https://justinpbarnett.com/benchmarks.html
curl -I https://justinpbarnett.com/writing.html
curl -I https://justinpbarnett.com/rss.xml
```
