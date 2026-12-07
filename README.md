# Justin Barnett website

Static personal website for `justinpbarnett.com`: open-source harnesses for local models, real RTX 3090 benchmarks, and writing.

## Structure

- `index.html` - Home: positioning, featured 3090 bench snapshot, selected public work, and contact links
- `benchmarks.html` - Full RTX 3090 benchmark ledger driven by `data/benchmarks.json` + methodology
- `writing.html` & `rss.xml` - Essays index, X Article mirrors, published field notes, and RSS 2.0 feed
- `writing/` - Markdown source files for published essays (`status: published` frontmatter)
- `data/benchmarks.json` - Single source of truth for measured RTX 3090 benchmark runs and field notes
- `_headers` - Cloudflare Pages security headers (CSP, X-Frame-Options, Referrer-Policy, Permissions-Policy, nosniff)
- `assets/` - Shared stylesheet (`styles.css`), DOM-safe helper script (`site.js`), favicon (`favicon.svg`), halftone GPU mark (`rtx-halftone.svg`), and `1200x630` Pattern 26 OG card (`og-card.png`)
- `scripts/build.mjs` - Zero-dependency script to sync benchmark fragments, render published `writing/*.md` posts, and regenerate `rss.xml`
- `scripts/audit-site.mjs` - Automated prose, code hygiene, security headers, secret scan, OPSEC, and link gate (includes `--self-test`)

## Local workflow

```bash
node scripts/build.mjs
node scripts/audit-site.mjs --self-test
node scripts/audit-site.mjs
```

## Deployment

Deployed with Cloudflare Pages via Wrangler (`justinpbarnett` project, `justinpbarnett.com`).

```bash
tmp=$(mktemp -d)
cp index.html benchmarks.html writing.html rss.xml _headers "$tmp"/
cp -R assets data "$tmp"/
if compgen -G "writing/*.html" > /dev/null; then mkdir -p "$tmp/writing" && cp writing/*.html "$tmp/writing/"; fi
wrangler pages deploy "$tmp" --project-name justinpbarnett --branch main --commit-dirty=true
```
