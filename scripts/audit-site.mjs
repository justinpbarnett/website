#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const cssPath = path.join(repoRoot, "assets", "styles.css");
const jsPath = path.join(repoRoot, "assets", "site.js");
const ogPath = path.join(repoRoot, "assets", "og-card.png");
const benchPath = path.join(repoRoot, "data", "benchmarks.json");
const rssPath = path.join(repoRoot, "rss.xml");
const rootPages = ["index.html", "benchmarks.html", "writing.html"];

const REQUIRED_TOKENS = [
  ["--void", "#0B0C0E"],
  ["--well", "#08090B"],
  ["--panel", "#141517"],
  ["--elev", "#1B1D21"],
  ["--line", "#2B2C31"],
  ["--bevel", "#3A3C44"],
  ["--ret", "#52545E"],
  ["--grid", "#1E2026"],
  ["--ink", "#E7E5DF"],
  ["--ink2", "#9C9A93"],
  ["--dim", "#70706E"],
  ["--act", "#FFD60A"],
  ["--act-ink", "#0B0C0E"],
  ["--green", "#38B87C"],
  ["--red", "#DC143C"],
  ["--bar", "58px"],
];

const REQUIRED_OG_PROPS = [
  "og:title",
  "og:description",
  "og:type",
  "og:url",
  "og:image",
  "og:image:width",
  "og:image:height",
  "og:image:alt",
];

const REQUIRED_TWITTER_NAMES = [
  "twitter:card",
  "twitter:title",
  "twitter:description",
  "twitter:image",
];

const STRUCTURAL_OPSEC_RULES = [
  { label: "local macOS path", re: /\/Users\/[^\s"'<>]+/i },
  { label: "local Windows path", re: /[A-Z]:\\Users\\[^\s"'<>]+/i },
  { label: "private Tailscale hostname", re: /\.ts\.net\b/i },
  { label: "CGNAT/Tailscale IP", re: /\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/ },
  { label: "Tailscale reference", re: /\btailscale\b/i },
  { label: "CVE identifier", re: /\bcve-\d{4}-\d+\b/i },
  { label: "embargo reference", re: /\bembargo(?:ed|es)?\b/i },
  { label: "prize pool figure", re: /\$400(?:k|,000)\b/i },
  { label: "removed resume artifact", re: /\bresume\.(?:pdf|html)\b/i },
  { label: "removed job-hunt section", re: /\bemployment history\b/i },
];

// One-way SHA-256 (first 16 hex chars) of salted lowercase 1-3 word phrases
// covering private employer, internal tool, embargoed, and retired job-hunt terms.
const BLOCKED_PHRASE_HASHES = new Set([
  "b20f249a802f7ce3",
  "9b1ca9eb14fc30d7",
  "bedff0c019bb7631",
  "09026b63058c350d",
  "99882391cbc48ba0",
  "f8f6454aeb055c0e",
  "d73a37dc73b0945e",
  "53a5ff1d8eebc02a",
  "d685e4d0a60985ea",
  "4d693829b75e8c2e",
  "0e30c3bc362ba5ed",
  "5d3530fd7f273122",
  "e0239bd966894de3",
  "35847113ee29d928",
  "2ea283aa5cddec15",
  "5a98ab0a638e723a",
  "97d9062ab8f1dbe0",
  "2ce6c201f13ea7aa",
  "b9e7db1f3cfd771e",
  "59390b956dfffe36",
  "d5fc17ed97e93ff6",
  "12088c0ff53437a8",
  "da2f1d05a0a8cf53",
  "ccb0219cd9b07672",
  "f27b7f83eba4c795",
  "a9c8e94db52992f9",
]);

const EXTERNAL_SCHEMES = /^(?:https?:|mailto:|tel:|data:|javascript:|\/\/|#)/i;
const TEXT_EXTENSIONS = new Set([".html", ".css", ".js", ".mjs", ".json", ".xml", ".svg", ".md", ".yml", ".yaml"]);

const stripCssComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "");
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, "");

function hashPhrase(phrase) {
  return crypto.createHash("sha256").update(`opsec:${phrase}`).digest("hex").slice(0, 16);
}

function findTags(html, tagName) {
  const re = new RegExp(`<${tagName}\\b([^>]*)>`, "gi");
  const tags = [];
  for (const [, rawAttrs] of html.matchAll(re)) {
    const attrs = new Map();
    for (const [, name, dq, sq, bare] of rawAttrs.matchAll(
      /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,
    )) {
      attrs.set(name.toLowerCase(), dq ?? sq ?? bare ?? "");
    }
    tags.push(attrs);
  }
  return tags;
}

function collectTextFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.name === "dist") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectTextFiles(full, out);
    } else if (entry.isFile() && TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

function auditOpsec(failures) {
  const files = collectTextFiles(repoRoot);
  for (const fullPath of files) {
    const rel = path.relative(repoRoot, fullPath);
    if (rel === path.join("scripts", "audit-site.mjs")) continue;

    const raw = fs.readFileSync(fullPath, "utf8");
    const lines = raw.split(/\r?\n/);

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      for (const rule of STRUCTURAL_OPSEC_RULES) {
        if (rule.re.test(line)) {
          failures.push(`OPSEC [${rel}:${i + 1}]: matched forbidden ${rule.label}.`);
        }
      }

      const tokens = line.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [];
      for (let t = 0; t < tokens.length; t += 1) {
        for (let n = 1; n <= 3 && t + n <= tokens.length; n += 1) {
          const phrase = tokens.slice(t, t + n).join(" ");
          if (BLOCKED_PHRASE_HASHES.has(hashPhrase(phrase))) {
            failures.push(`OPSEC [${rel}:${i + 1}]: matched blocked sensitive term at token ${t + 1}.`);
          }
        }
      }
    }
  }
}

function auditOgCard(failures) {
  if (!fs.existsSync(ogPath)) {
    failures.push("Missing assets/og-card.png (1200x630 Pattern 26 OG image).");
    return;
  }
  const buf = fs.readFileSync(ogPath);
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(pngSig)) {
    failures.push("assets/og-card.png: not a valid PNG file.");
    return;
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width !== 1200 || height !== 630) {
    failures.push(`assets/og-card.png: expected 1200x630 dimensions, got ${width}x${height}.`);
  }
}

function auditStylesheet(failures) {
  if (!fs.existsSync(cssPath)) {
    failures.push("Missing shared stylesheet assets/styles.css.");
    return;
  }

  const css = stripCssComments(fs.readFileSync(cssPath, "utf8"));

  for (const [token, expected] of REQUIRED_TOKENS) {
    const re = new RegExp(`${token}\\s*:\\s*${expected}\\b`, "i");
    if (!re.test(css)) {
      failures.push(`assets/styles.css: missing Pattern 26 token ${token}: ${expected}.`);
    }
  }

  if (/#e5a93c\b/i.test(css)) {
    failures.push("assets/styles.css: found retired amber #E5A93C; use Pattern 26 Act yellow --act (#FFD60A).");
  }

  const radiusRe = /border(?:-(?:top|bottom)-(?:left|right))?-radius\s*:\s*([^;}\n]+)/gi;
  for (const [, valRaw] of css.matchAll(radiusRe)) {
    const tokens = valRaw
      .trim()
      .replace(/\s*!important$/i, "")
      .split(/[\s/]+/)
      .filter(Boolean);
    for (const tok of tokens) {
      if (tok === "50%" || tok === "0" || /^var\(/i.test(tok)) continue;
      const px = tok.match(/^(\d+(?:\.\d+)?)px$/i);
      if (!px || Number(px[1]) > 4) {
        failures.push(
          `assets/styles.css: disallowed border-radius "${valRaw.trim()}" (keep radii <= 4px or 50%).`,
        );
      }
    }
  }
}

function auditLocalLinks(pageRel, html, failures) {
  const pageDir = path.dirname(path.join(repoRoot, pageRel));
  for (const [, attr, dq, sq] of html.matchAll(/\b(href|src)\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)) {
    const target = (dq ?? sq ?? "").trim();
    if (!target || EXTERNAL_SCHEMES.test(target)) continue;
    const cleanPath = target.split("#")[0].split("?")[0];
    if (!cleanPath) continue;
    const resolved = path.resolve(pageDir, cleanPath);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      failures.push(`${pageRel}: broken local ${attr}="${target}" (file not found).`);
    }
  }
}

function auditHtmlPage(pageRel, html, failures, isSubpage = false) {
  const links = findTags(html, "link");
  const metas = findTags(html, "meta");
  const anchors = findTags(html, "a");
  const prefix = isSubpage ? "../" : "";

  const hasStylesheet = links.some(
    (a) => a.get("rel")?.toLowerCase() === "stylesheet" && a.get("href") === `${prefix}assets/styles.css`,
  );
  if (!hasStylesheet) {
    failures.push(`${pageRel}: must link shared stylesheet ${prefix}assets/styles.css.`);
  }

  const hasFavicon = links.some(
    (a) => a.get("rel")?.toLowerCase() === "icon" && a.get("href") === `${prefix}assets/favicon.svg`,
  );
  if (!hasFavicon) {
    failures.push(`${pageRel}: missing SVG favicon link ${prefix}assets/favicon.svg.`);
  }

  const hasThemeColor = metas.some(
    (a) =>
      a.get("name")?.toLowerCase() === "theme-color" &&
      a.get("content")?.toUpperCase() === "#0B0C0E",
  );
  if (!hasThemeColor) {
    failures.push(`${pageRel}: missing <meta name="theme-color" content="#0B0C0E" />.`);
  }

  for (const prop of REQUIRED_OG_PROPS) {
    const tag = metas.find((a) => a.get("property")?.toLowerCase() === prop);
    if (!tag || !tag.get("content")?.trim()) {
      failures.push(`${pageRel}: missing required meta property="${prop}".`);
    }
  }

  const ogImg = metas.find((a) => a.get("property")?.toLowerCase() === "og:image")?.get("content") ?? "";
  if (!ogImg.endsWith("/assets/og-card.png")) {
    failures.push(`${pageRel}: og:image must point to /assets/og-card.png (got "${ogImg}").`);
  }

  for (const name of REQUIRED_TWITTER_NAMES) {
    const tag = metas.find((a) => a.get("name")?.toLowerCase() === name);
    if (!tag || !tag.get("content")?.trim()) {
      failures.push(`${pageRel}: missing required meta name="${name}".`);
    }
  }

  const twImg = metas.find((a) => a.get("name")?.toLowerCase() === "twitter:image")?.get("content") ?? "";
  if (!twImg.endsWith("/assets/og-card.png")) {
    failures.push(`${pageRel}: twitter:image must point to /assets/og-card.png (got "${twImg}").`);
  }

  if (/<style\b/i.test(html)) {
    failures.push(`${pageRel}: found inline <style> block; keep styles in assets/styles.css.`);
  }
  if (/#e5a93c\b/i.test(html)) {
    failures.push(`${pageRel}: found retired amber #E5A93C; use Pattern 26 Act yellow #FFD60A.`);
  }
  if (/<fieldset\b/i.test(html)) {
    failures.push(`${pageRel}: found <fieldset>; use clean .panel cards instead.`);
  }
  for (const [headerHtml] of html.matchAll(/<header\b[^>]*>(?:(?!<\/header>)[\s\S])*<\/header>/gi)) {
    if (/<kbd\b/i.test(headerHtml)) {
      failures.push(`${pageRel}: found <kbd> in header; put shortcuts in title tooltips only.`);
    }
  }
  if (/IntersectionObserver/i.test(html)) {
    failures.push(`${pageRel}: found IntersectionObserver scroll-hide script; render immediately on first load.`);
  }

  const brkTags = [...html.matchAll(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].filter(
    ([, dq, sq]) => /\bbrk\b/.test(dq ?? sq ?? ""),
  );
  if (brkTags.length !== 1) {
    failures.push(`${pageRel}: expected exactly 1 focal .brk panel, found ${brkTags.length}.`);
  }

  const currentLinks = anchors.filter((a) => a.get("aria-current") === "page");
  if (currentLinks.length !== 1) {
    failures.push(`${pageRel}: expected exactly 1 aria-current="page" nav link, found ${currentLinks.length}.`);
  } else if (!isSubpage && currentLinks[0].get("href") !== pageRel) {
    failures.push(`${pageRel}: aria-current="page" nav link does not point to ${pageRel}.`);
  }

  for (const landmark of ["<header", "<nav", "<main", "<footer", 'class="skip-link"']) {
    if (!html.includes(landmark)) {
      failures.push(`${pageRel}: missing required semantic element ${landmark}.`);
    }
  }

  auditLocalLinks(pageRel, html, failures);
}

function auditBenchmarksData(failures) {
  if (!fs.existsSync(benchPath)) {
    failures.push("Missing data/benchmarks.json.");
    return;
  }
  let data;
  try {
    data = JSON.parse(fs.readFileSync(benchPath, "utf8"));
  } catch (err) {
    failures.push(`data/benchmarks.json: invalid JSON (${err.message}).`);
    return;
  }
  if (!Array.isArray(data.runs) || data.runs.length === 0) {
    failures.push("data/benchmarks.json: runs array must be non-empty.");
    return;
  }
  for (const run of data.runs) {
    for (const key of ["id", "date", "model", "quant", "runtime", "passed", "total", "median_wall_s", "x_url"]) {
      if (run[key] === undefined || run[key] === null || run[key] === "") {
        failures.push(`data/benchmarks.json: run "${run.id ?? "?"}" missing required field "${key}".`);
      }
    }
    if (!String(run.x_url).startsWith("https://x.com/")) {
      failures.push(`data/benchmarks.json: run "${run.id}" has non-X source URL "${run.x_url}".`);
    }
  }
}

function auditRss(failures) {
  if (!fs.existsSync(rssPath)) {
    failures.push("Missing rss.xml.");
    return;
  }
  const rss = fs.readFileSync(rssPath, "utf8");
  for (const required of ["<rss ", "<channel>", "https://justinpbarnett.com/rss.xml", "</rss>"]) {
    if (!rss.includes(required)) {
      failures.push(`rss.xml: missing required XML fragment ${required}.`);
    }
  }
}

function auditSiteJs(failures) {
  if (!fs.existsSync(jsPath)) {
    failures.push("Missing assets/site.js.");
    return;
  }
  const js = fs.readFileSync(jsPath, "utf8");
  if (/IntersectionObserver/i.test(js)) {
    failures.push("assets/site.js: do not hide sections with IntersectionObserver.");
  }
  if (!js.includes("data/benchmarks.json")) {
    failures.push("assets/site.js: expected data/benchmarks.json integration.");
  }
}

const failures = [];

auditOpsec(failures);
auditOgCard(failures);
auditStylesheet(failures);
auditBenchmarksData(failures);
auditRss(failures);
auditSiteJs(failures);

for (const page of rootPages) {
  const full = path.join(repoRoot, page);
  if (!fs.existsSync(full)) {
    failures.push(`Missing required root page ${page}.`);
    continue;
  }
  const html = stripHtmlComments(fs.readFileSync(full, "utf8"));
  auditHtmlPage(page, html, failures, false);
}

const writingDir = path.join(repoRoot, "writing");
if (fs.existsSync(writingDir)) {
  for (const name of fs.readdirSync(writingDir)) {
    if (!name.endsWith(".html")) continue;
    const rel = path.join("writing", name);
    const html = stripHtmlComments(fs.readFileSync(path.join(writingDir, name), "utf8"));
    auditHtmlPage(rel, html, failures, true);
  }
}

if (failures.length > 0) {
  console.error("Website audit FAILED:");
  for (const failure of failures) {
    console.error(`  - ${failure}`);
  }
  process.exit(1);
}

console.log(
  "Website audit PASSED: OPSEC clean, Pattern 26 Act yellow (#FFD60A) tokens verified, 1200x630 OG card wired across all pages, benchmarks.json & rss.xml valid, 0 broken local links.",
);
