# Agent notes

## Site type

Zero-dependency static HTML/CSS/JSON site (`justinpbarnett.com`). Edit `data/benchmarks.json`, HTML pages, or `writing/*.md` directly, then run:

```bash
node scripts/build.mjs
node scripts/audit-site.mjs
```

## Design & checks

- Visual standard: `SOFTWARE.md` dark slate-charcoal foundation (`#0C0E10` / `#13171A`, `#E5A93C` amber, `58px` header, 1 focal `.brk` panel per page) paired with subtle Pattern 26 §4.1 dot-lattice and dot-strip data accents.
- `scripts/audit-site.mjs` must pass with 0 errors before commit or deploy (includes automated OPSEC checks, OG `1200x630` verification, and broken-link detection).

## Deploy

Deploy with Cloudflare Pages using Wrangler (`justinpbarnett` project):

```bash
tmp=$(mktemp -d)
cp index.html benchmarks.html writing.html rss.xml "$tmp"/
cp -R assets data "$tmp"/
if compgen -G "writing/*.html" > /dev/null; then mkdir -p "$tmp/writing" && cp writing/*.html "$tmp/writing/"; fi
wrangler pages deploy "$tmp" --project-name justinpbarnett --branch main --commit-dirty=true
```
