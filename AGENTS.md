# Agent notes

## Site type

Zero-dependency static HTML/CSS/JSON site (`justinpbarnett.com`). Edit `data/benchmarks.json`, HTML pages, or `writing/*.md` directly, then run:

```bash
node scripts/build.mjs
node scripts/audit-site.mjs --self-test
node scripts/audit-site.mjs
```

## Design & checks

- Visual standard: Pattern 26 dark ground (`#0B0C0E` / `#141517`, Act yellow `#FFD60A` <10% of surface with `#0B0C0E` dark ink on yellow fills) combined with calm `SOFTWARE.md` layout spacing (`58px` header, 1 focal `.brk` panel per page) and §4.1 dot-lattice / dot-strip accents.
- `scripts/audit-site.mjs` (and `--self-test`) must pass with 0 errors before commit or deploy (covers prose/AI-tell hygiene, JS/HTML safety, `_headers` security directives, secret scanning, OPSEC checks, OG `1200x630` verification, and broken-link detection).

## Deploy

Deploy with Cloudflare Pages using Wrangler (`justinpbarnett` project):

```bash
tmp=$(mktemp -d)
cp index.html benchmarks.html writing.html rss.xml _headers "$tmp"/
cp -R assets data "$tmp"/
if compgen -G "writing/*.html" > /dev/null; then mkdir -p "$tmp/writing" && cp writing/*.html "$tmp/writing/"; fi
wrangler pages deploy "$tmp" --project-name justinpbarnett --branch main --commit-dirty=true
```
