#!/usr/bin/env node
/**
 * Zero-dependency static sync script for justinpbarnett.com.
 *
 * 1. Syncs featured & full 3090 benchmark markup in index.html and benchmarks.html
 *    directly from data/benchmarks.json (so static HTML works with zero JS).
 * 2. Renders any published Markdown posts in writing/*.md into writing/<slug>.html,
 *    updates writing.html, and regenerates rss.xml.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const SITE_URL = "https://justinpbarnett.com";
const BIO =
  "Software engineer working on AI security, verification tooling, and production AppSec. Incoming MSCS at Georgia Tech.";

const escHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const escXml = (value) =>
  escHtml(value).replaceAll("'", "&apos;");

function renderDotStrip(passed, total, emphasize = false) {
  const pips = [];
  for (let i = 0; i < total; i += 1) {
    const cls = i < passed ? (emphasize ? "dot-pip is-on" : "dot-pip is-on-muted") : "dot-pip is-off";
    pips.push(`<span class="${cls}"></span>`);
  }
  return `<span class="dot-strip" role="img" aria-label="${passed} of ${total} passed">${pips.join("")}</span>`;
}

function renderFeaturedBenchmarks(data) {
  const runs = data.runs.filter((r) => r.featured);
  return runs
    .map((run, idx) => {
      const isTop = idx === 0;
      const badge = run.badge
        ? `<span class="bench-badge${isTop ? " is-primary" : ""}">${escHtml(run.badge)}</span>`
        : "";
      return `            <article class="bench-row">
              <div class="bench-id">
                <div class="bench-stack">
                  <span class="bench-runtime">${escHtml(run.runtime)}</span>
                  <span class="bench-quant">${escHtml(run.quant)}</span>
                  ${badge}
                </div>
                <div class="bench-sub">${escHtml(run.model)} &middot; ${escHtml(run.kv_cache)} KV &middot; ${run.timeouts} timeout${run.timeouts === 1 ? "" : "s"}</div>
              </div>
              <div class="bench-pass">
                <div class="bench-pass-top">
                  <span class="bench-num${isTop ? " is-best" : ""}">${run.passed}/${run.total}</span>
                  <span class="sect">${run.pass_rate_pct.toFixed(1)}%</span>
                </div>
                ${renderDotStrip(run.passed, run.total, isTop)}
              </div>
              <div class="bench-metric">
                <span class="bench-metric-label">Median wall</span>
                <span class="bench-metric-val">${run.median_wall_s}s</span>
              </div>
              <div class="bench-metric">
                <span class="bench-metric-label">Tokens / task</span>
                <span class="bench-metric-val">${run.median_tokens_k}K</span>
              </div>
              <a href="${escHtml(run.x_url)}" target="_blank" rel="noopener noreferrer" class="bench-link">X run &nearr;</a>
            </article>`;
    })
    .join("\n");
}

function renderFullBenchmarks(data) {
  return data.runs
    .map((run, idx) => {
      const isTop = idx === 0;
      const badge = run.badge
        ? `<span class="bench-badge${isTop ? " is-primary" : ""}">${escHtml(run.badge)}</span>`
        : "";
      const timeoutCls = run.timeouts === 0 ? " is-green" : run.timeouts >= 3 ? " is-red" : "";
      const totalWall = `${run.total_task_wall_s.toLocaleString("en-US")}s sum`;
      const tokLabel = run.tok_s_4slot
        ? `${run.tok_s_4slot} tok/s (4-slot)`
        : run.batch_wall_min
          ? `${run.batch_wall_min}m batch wall`
          : "$0.00 API";
      return `            <article class="ledger-card">
              <div class="ledger-head">
                <div class="ledger-title-group">
                  <h3>${escHtml(run.runtime)} + ${escHtml(run.quant)}</h3>
                  <span class="chip">${escHtml(run.model)}</span>
                  <span class="chip">${escHtml(run.kv_cache)} KV</span>
                  ${badge}
                </div>
                <span class="bench-date">${escHtml(run.date)}</span>
              </div>
              <div class="bench-pass">
                <div class="bench-pass-top">
                  <span class="bench-num${isTop ? " is-best" : ""}">${run.passed}/${run.total} verified (${run.pass_rate_pct.toFixed(1)}%)</span>
                  <span class="sect">${escHtml(tokLabel)}</span>
                </div>
                ${renderDotStrip(run.passed, run.total, isTop)}
              </div>
              <div class="ledger-metrics">
                <div class="ledger-kv">
                  <span class="ledger-k">Median wall</span>
                  <span class="ledger-v${isTop ? " is-act" : ""}">${run.median_wall_s}s</span>
                </div>
                <div class="ledger-kv">
                  <span class="ledger-k">Total wall</span>
                  <span class="ledger-v">${escHtml(totalWall)}</span>
                </div>
                <div class="ledger-kv">
                  <span class="ledger-k">Median tokens</span>
                  <span class="ledger-v">${run.median_tokens_k}K</span>
                </div>
                <div class="ledger-kv">
                  <span class="ledger-k">Prefix cache</span>
                  <span class="ledger-v">${run.cache_hit_pct.toFixed(1)}%</span>
                </div>
                <div class="ledger-kv">
                  <span class="ledger-k">Timeouts</span>
                  <span class="ledger-v${timeoutCls}">${run.timeouts}</span>
                </div>
                <div class="ledger-kv">
                  <span class="ledger-k">API cost</span>
                  <span class="ledger-v">$0.00</span>
                </div>
              </div>
              <div class="ledger-foot">
                <p class="ledger-note">${escHtml(run.note)}</p>
                <a href="${escHtml(run.x_url)}" target="_blank" rel="noopener noreferrer" class="bench-link">${escHtml(run.x_label)} &nearr;</a>
              </div>
            </article>`;
    })
    .join("\n");
}

function renderFieldNotes(data) {
  return (data.field_notes ?? [])
    .map(
      (note) => `            <a href="${escHtml(note.url)}" target="_blank" rel="noopener noreferrer" class="note-item">
              <span class="note-date">${escHtml(note.date)}</span>
              <span class="note-body">
                <span class="note-title">${escHtml(note.title)}</span>
                <span class="note-summary">${escHtml(note.summary)}</span>
              </span>
              <span class="note-platform">${escHtml(note.platform)} &nearr;</span>
            </a>`,
    )
    .join("\n");
}

function replaceBlock(filePath, startMarker, endMarker, innerHtml) {
  const src = fs.readFileSync(filePath, "utf8");
  const startIdx = src.indexOf(startMarker);
  const endIdx = src.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Missing markers ${startMarker} .. ${endMarker} in ${path.basename(filePath)}`);
  }
  const updated =
    src.slice(0, startIdx + startMarker.length) +
    "\n" +
    innerHtml +
    "\n            " +
    src.slice(endIdx);
  if (updated !== src) {
    fs.writeFileSync(filePath, updated, "utf8");
  }
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: raw.trim() };
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
    meta[key] = val;
  }
  return { meta, body: match[2].trim() };
}

function renderInlineMarkdown(text) {
  return escHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

function renderMarkdownBody(md) {
  const blocks = md.split(/\r?\n\r?\n+/);
  return blocks
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return "";
      if (trimmed.startsWith("## ")) {
        return `                <h2>${renderInlineMarkdown(trimmed.slice(3))}</h2>`;
      }
      if (trimmed.startsWith("- ")) {
        const items = trimmed
          .split(/\r?\n/)
          .filter((l) => l.startsWith("- "))
          .map((l) => `                  <li>${renderInlineMarkdown(l.slice(2))}</li>`)
          .join("\n");
        return `                <ul>\n${items}\n                </ul>`;
      }
      return `                <p>${renderInlineMarkdown(trimmed.replace(/\r?\n/g, " "))}</p>`;
    })
    .filter(Boolean)
    .join("\n");
}

function renderPostPage(post) {
  const canonical = `${SITE_URL}/writing/${post.slug}.html`;
  const xLink = post.x_url
    ? `<a href="${escHtml(post.x_url)}" target="_blank" rel="noopener noreferrer" class="btn">Original X Article &nearr;</a>`
    : "";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#0B0C0E" />
    <title>${escHtml(post.title)} - Justin Barnett</title>
    <meta name="description" content="${escHtml(post.summary)}" />
    <link rel="canonical" href="${canonical}" />
    <meta property="og:title" content="${escHtml(post.title)} - Justin Barnett" />
    <meta property="og:description" content="${escHtml(post.summary)}" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:image" content="${SITE_URL}/assets/og-card.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Justin Barnett: AI security, verification tooling, and local agent evals" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escHtml(post.title)} - Justin Barnett" />
    <meta name="twitter:description" content="${escHtml(post.summary)}" />
    <meta name="twitter:image" content="${SITE_URL}/assets/og-card.png" />
    <link rel="icon" type="image/svg+xml" href="../assets/favicon.svg" />
    <link rel="alternate" type="application/rss+xml" title="Justin Barnett RSS" href="../rss.xml" />
    <link rel="stylesheet" href="../assets/styles.css" />
  </head>
  <body>
    <a class="skip-link" href="#content">Skip to content</a>

    <header class="top">
      <div class="top-in">
        <div class="brand">
          <a href="../index.html" class="brand-link">
            <svg class="emblem" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <rect class="emblem-frame" x="3.5" y="3" width="17" height="18" rx="1" fill="none" stroke-width="1.2" />
              <path class="emblem-lines" d="M7.5 8h9M7.5 12h6.5" fill="none" stroke-width="1.1" />
              <path class="emblem-accent" d="M7.5 16h9" fill="none" stroke-width="1.4" />
            </svg>
            <span class="wordmark">JUSTIN BARNETT</span>
          </a>
        </div>

        <nav class="tabs" aria-label="Primary">
          <a href="../index.html" class="tab">Home</a>
          <a href="../benchmarks.html" class="tab">Benchmarks</a>
          <a href="../writing.html" class="tab" aria-current="page">Writing</a>
        </nav>

        <div class="utils">
          <a href="https://x.com/justinpbarnett" target="_blank" rel="noopener noreferrer" class="btn primary">@JustinPBarnett</a>
        </div>
      </div>
    </header>

    <main id="content">
      <div class="stack">
        <section class="panel brk" aria-labelledby="post-title">
          <div class="ph">
            <div class="pt">
              Essay
              <span class="sect">${escHtml(post.date)}</span>
            </div>
            <div class="tools">
              ${xLink}
              <a href="../writing.html" class="btn">&larr; All Writing</a>
            </div>
          </div>

          <div class="hero">
            <h1 id="post-title">${escHtml(post.title)}</h1>
            <p class="subtitle">${escHtml(post.summary)}</p>
          </div>

          <div class="pb">
            <div class="reading-sheet">
              <article class="prose">
${renderMarkdownBody(post.body)}
              </article>
            </div>
          </div>
        </section>
      </div>
    </main>

    <footer class="site-footer">
      <div class="site-footer-in">
        <p class="footer-copy">&copy; 2026 Justin Barnett</p>
        <div class="footer-links">
          <a href="../rss.xml">RSS</a>
          <a href="https://x.com/justinpbarnett" target="_blank" rel="noopener noreferrer">X</a>
          <a href="https://github.com/justinpbarnett" target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href="https://youtube.com/@JustinPBarnett" target="_blank" rel="noopener noreferrer">YouTube</a>
        </div>
      </div>
    </footer>
  </body>
</html>
`;
}

function loadPublishedPosts() {
  const writingDir = path.join(repoRoot, "writing");
  if (!fs.existsSync(writingDir)) return [];
  const posts = [];
  for (const name of fs.readdirSync(writingDir)) {
    if (!name.endsWith(".md") || name.toLowerCase() === "readme.md") continue;
    const raw = fs.readFileSync(path.join(writingDir, name), "utf8");
    const { meta, body } = parseFrontmatter(raw);
    if ((meta.status || "").toLowerCase() !== "published") continue;
    const slug = meta.slug || name.replace(/\.md$/, "");
    posts.push({
      title: meta.title || slug,
      date: meta.date || "2026-12-07",
      slug,
      summary: meta.summary || "",
      x_url: meta.x_url || "",
      body,
    });
  }
  posts.sort((a, b) => b.date.localeCompare(a.date));
  return posts;
}

function renderEssaysBlock(posts) {
  if (posts.length === 0) {
    return `            <div class="empty-callout">
              <h2>First essay landing soon</h2>
              <p>Long-form essays and X Article mirrors live here as they ship, covering deterministic verification, application security, and local coding-agent evals. Subscribe via <a href="rss.xml">RSS</a> or follow <a href="https://x.com/justinpbarnett" target="_blank" rel="noopener noreferrer">@JustinPBarnett</a> for updates.</p>
            </div>`;
  }
  return `            <div class="notes-list">
${posts
  .map(
    (post) => `              <a href="writing/${escHtml(post.slug)}.html" class="note-item">
                <span class="note-date">${escHtml(post.date)}</span>
                <span class="note-body">
                  <span class="note-title">${escHtml(post.title)}</span>
                  <span class="note-summary">${escHtml(post.summary)}</span>
                </span>
                <span class="note-platform">Essay &rarr;</span>
              </a>`,
  )
  .join("\n")}
            </div>`;
}

function buildRss(posts, data) {
  const items = [];
  for (const post of posts) {
    const pubDate = new Date(`${post.date}T12:00:00Z`).toUTCString();
    const link = `${SITE_URL}/writing/${post.slug}.html`;
    items.push(`    <item>
      <title>${escXml(post.title)}</title>
      <link>${escXml(link)}</link>
      <guid isPermaLink="true">${escXml(link)}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${escXml(post.summary)}</description>
    </item>`);
  }
  for (const note of data.field_notes ?? []) {
    const pubDate = new Date(`${note.date}T12:00:00Z`).toUTCString();
    items.push(`    <item>
      <title>${escXml(note.title)}</title>
      <link>${escXml(note.url)}</link>
      <guid isPermaLink="true">${escXml(note.url)}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${escXml(note.summary)}</description>
    </item>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Justin Barnett</title>
    <link>${SITE_URL}/</link>
    <atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml" />
    <description>${escXml(BIO)}</description>
    <language>en-us</language>
    <lastBuildDate>${new Date(`${data.updated}T12:00:00Z`).toUTCString()}</lastBuildDate>
${items.join("\n")}
  </channel>
</rss>
`;
}

function main() {
  const benchPath = path.join(repoRoot, "data", "benchmarks.json");
  const data = JSON.parse(fs.readFileSync(benchPath, "utf8"));

  replaceBlock(
    path.join(repoRoot, "index.html"),
    "<!-- bench-featured:start -->",
    "<!-- bench-featured:end -->",
    renderFeaturedBenchmarks(data),
  );

  replaceBlock(
    path.join(repoRoot, "benchmarks.html"),
    "<!-- bench-ledger:start -->",
    "<!-- bench-ledger:end -->",
    renderFullBenchmarks(data),
  );

  const posts = loadPublishedPosts();
  for (const post of posts) {
    fs.writeFileSync(
      path.join(repoRoot, "writing", `${post.slug}.html`),
      renderPostPage(post),
      "utf8",
    );
  }

  replaceBlock(
    path.join(repoRoot, "writing.html"),
    "<!-- writing-essays:start -->",
    "<!-- writing-essays:end -->",
    renderEssaysBlock(posts),
  );

  replaceBlock(
    path.join(repoRoot, "writing.html"),
    "<!-- writing-notes:start -->",
    "<!-- writing-notes:end -->",
    renderFieldNotes(data),
  );

  fs.writeFileSync(path.join(repoRoot, "rss.xml"), buildRss(posts, data), "utf8");
  console.log(
    `Built static fragments: ${data.runs.length} benchmark runs, ${posts.length} published essays, ${(data.field_notes ?? []).length} field notes, rss.xml updated.`,
  );
}

main();
