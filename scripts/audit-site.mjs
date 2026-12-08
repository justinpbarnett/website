#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(__dirname, "..");
const ROOT_PAGES = ["index.html", "benchmarks.html", "writing.html"];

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

const REQUIRED_SECURITY_HEADERS = [
  { label: "Content-Security-Policy", re: /^\s*Content-Security-Policy\s*:\s*.+$/im },
  { label: "X-Content-Type-Options: nosniff", re: /^\s*X-Content-Type-Options\s*:\s*nosniff\s*$/im },
  { label: "X-Frame-Options: DENY", re: /^\s*X-Frame-Options\s*:\s*DENY\s*$/im },
  {
    label: "Referrer-Policy: strict-origin-when-cross-origin",
    re: /^\s*Referrer-Policy\s*:\s*strict-origin-when-cross-origin\s*$/im,
  },
  { label: "Permissions-Policy", re: /^\s*Permissions-Policy\s*:\s*.+$/im },
];

const PROSE_RULES = [
  { label: "em-dash", re: /\u2014|&mdash;|&#8212;|&#x2014;/i },
  { label: "decorative emoji", re: /\p{Emoji_Presentation}/u },
  {
    label: "AI-slop vocabulary",
    re: /\b(?:delve|tapestry|testament|pivotal|crucial|showcase|underscore|fostering|vibrant|game-changer|synergy|elevate|unlock)\b/i,
  },
  {
    label: "AI-slop phrase",
    re: /\b(?:it is important to note|let's dive in|at its core)\b/i,
  },
  {
    label: 'AI-slop contrast ("not just ... but")',
    re: /\bnot just\b[^.!?\n]{1,80}\bbut\b/i,
  },
];

const JS_SMELL_RULES = [
  { label: "eval()", re: /\beval\s*\(/ },
  { label: "new Function()", re: /\bnew\s+Function\s*\(/ },
  { label: "document.write()", re: /\bdocument\.write\s*\(/ },
  { label: "unsafe .innerHTML assignment", re: /\.innerHTML\s*=/ },
  { label: "unsafe .outerHTML assignment", re: /\.outerHTML\s*=/ },
  { label: "unsafe insertAdjacentHTML()", re: /\.insertAdjacentHTML\s*\(/ },
  { label: "console.log()", re: /\bconsole\.log\s*\(/ },
  { label: "debugger statement", re: /\bdebugger\b/ },
  { label: "legacy var declaration", re: /\bvar\s+[A-Za-z_$]/ },
  { label: "TODO/FIXME comment", re: /\b(?:TODO|FIXME)\b/ },
];

const SECRET_RULES = [
  { label: "AWS access key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/ },
  { label: "API secret key (sk-...)", re: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}\b/ },
  { label: "Slack token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { label: "PEM private key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: "hardcoded Bearer token", re: /\bBearer\s+[A-Za-z0-9._-]{20,}\b/ },
  { label: "hardcoded api_key literal", re: /\bapi[_-]?key\s*[:=]\s*["'][A-Za-z0-9_-]{16,}["']/i },
];

const STRUCTURAL_OPSEC_RULES = [
  { label: "local macOS path", re: /\/Users\/[^\s"'<>]+/i },
  { label: "local Windows path", re: /[A-Z]:\\Users\\[^\s"'<>]+/i },
  { label: "private Tailscale hostname", re: /\.ts\.net\b/i },
  { label: "CGNAT/Tailscale IP", re: /\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/ },
  { label: "private RFC1918 IP (10.x)", re: /\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/ },
  { label: "private RFC1918 IP (192.168.x)", re: /\b192\.168\.\d{1,3}\.\d{1,3}\b/ },
  { label: "private RFC1918 IP (172.16-31.x)", re: /\b172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}\b/ },
  { label: "Tailscale reference", re: /\btailscale\b/i },
  { label: "CVE identifier", re: /\bcve-\d{4}-\d+\b/i },
  { label: "embargo reference", re: /\bembargo(?:ed|es)?\b/i },
  { label: "prize pool figure", re: /\$400(?:k|,000)\b/i },
  { label: "removed resume artifact", re: /\bresume\.(?:pdf|html)\b/i },
  { label: "removed job-hunt section", re: /\bemployment history\b/i },
];

// One-way SHA-256 (first 16 hex chars) of salted lowercase 1-3 word phrases
// covering private employer, internal tool, embargoed, competition, and retired job-hunt terms.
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
const PROSE_EXTENSIONS = new Set([".html", ".md", ".json", ".xml"]);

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
    } else if (entry.isFile() && (TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase()) || entry.name === "_headers")) {
      out.push(full);
    }
  }
  return out;
}

function auditProseText(label, raw, failures) {
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of PROSE_RULES) {
      if (rule.re.test(line)) {
        failures.push(`PROSE [${label}:${i + 1}]: matched forbidden ${rule.label}.`);
      }
    }
  }
}

function auditSecurityAndOpsecText(label, raw, failures, blockedHashes = BLOCKED_PHRASE_HASHES) {
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of SECRET_RULES) {
      if (rule.re.test(line)) {
        failures.push(`SECRET [${label}:${i + 1}]: matched possible ${rule.label}.`);
      }
    }
    for (const rule of STRUCTURAL_OPSEC_RULES) {
      if (rule.re.test(line)) {
        failures.push(`OPSEC [${label}:${i + 1}]: matched forbidden ${rule.label}.`);
      }
    }
    const tokens = line.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [];
    for (let t = 0; t < tokens.length; t += 1) {
      for (let n = 1; n <= 3 && t + n <= tokens.length; n += 1) {
        const phrase = tokens.slice(t, t + n).join(" ");
        if (blockedHashes.has(hashPhrase(phrase))) {
          failures.push(`OPSEC [${label}:${i + 1}]: matched blocked sensitive term at token ${t + 1}.`);
        }
      }
    }
  }
}

function auditAllTextFiles(repoRoot, failures, blockedHashes) {
  const files = collectTextFiles(repoRoot);
  for (const fullPath of files) {
    const rel = path.relative(repoRoot, fullPath);
    if (rel === path.join("scripts", "audit-site.mjs")) continue;

    const raw = fs.readFileSync(fullPath, "utf8");
    auditSecurityAndOpsecText(rel, raw, failures, blockedHashes);

    const ext = path.extname(fullPath).toLowerCase();
    if (PROSE_EXTENSIONS.has(ext) && rel !== "CLAUDE.md" && rel !== "AGENTS.md") {
      auditProseText(rel, raw, failures);
    }
  }
}

function auditSecurityHeaders(repoRoot, failures) {
  const headersPath = path.join(repoRoot, "_headers");
  if (!fs.existsSync(headersPath)) {
    failures.push("Missing Cloudflare Pages _headers security file.");
    return;
  }
  const content = fs.readFileSync(headersPath, "utf8");
  for (const directive of REQUIRED_SECURITY_HEADERS) {
    if (!directive.re.test(content)) {
      failures.push(`_headers: missing required security directive "${directive.label}".`);
    }
  }
}

function auditOgCard(repoRoot, failures) {
  const ogPath = path.join(repoRoot, "assets", "og-card.png");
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

function auditStylesheet(repoRoot, failures) {
  const cssPath = path.join(repoRoot, "assets", "styles.css");
  if (!fs.existsSync(cssPath)) {
    failures.push("Missing shared stylesheet assets/styles.css.");
    return;
  }

  const rawCss = fs.readFileSync(cssPath, "utf8");
  if (/\b(?:TODO|FIXME)\b/.test(rawCss)) {
    failures.push("assets/styles.css: found TODO/FIXME marker in shipped stylesheet.");
  }
  if (/url\(\s*["']?http:\/\//i.test(rawCss)) {
    failures.push("assets/styles.css: found mixed-content http:// asset URL.");
  }

  const css = stripCssComments(rawCss);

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

function auditLocalLinks(repoRoot, pageRel, html, failures) {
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

function auditHtmlPage(repoRoot, pageRel, rawHtml, failures, isSubpage = false) {
  if (/\b(?:TODO|FIXME)\b/.test(rawHtml)) {
    failures.push(`${pageRel}: found TODO/FIXME marker in shipped HTML.`);
  }

  const html = stripHtmlComments(rawHtml);
  const links = findTags(html, "link");
  const metas = findTags(html, "meta");
  const anchors = findTags(html, "a");
  const imgs = findTags(html, "img");
  const scripts = findTags(html, "script");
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

  // Inline event handler check (CSP + XSS hygiene)
  for (const [match] of html.matchAll(/<[a-z][^>]*\s(on[a-z]+)\s*=/gi)) {
    failures.push(`${pageRel}: found forbidden inline event handler (${match.slice(0, 60)}).`);
  }

  // target="_blank" must include rel="noopener noreferrer"
  for (const a of anchors) {
    if (a.get("target")?.toLowerCase() === "_blank") {
      const relTokens = new Set((a.get("rel") ?? "").toLowerCase().split(/\s+/).filter(Boolean));
      if (!relTokens.has("noopener") || !relTokens.has("noreferrer")) {
        failures.push(
          `${pageRel}: target="_blank" link (${a.get("href") ?? "?"}) missing rel="noopener noreferrer".`,
        );
      }
    }
  }

  // Every <img> must have a non-empty alt attribute and no http:// mixed content
  for (const img of imgs) {
    if (!img.has("alt") || !img.get("alt")?.trim()) {
      failures.push(`${pageRel}: <img> (${img.get("src") ?? "?"}) missing non-empty alt attribute.`);
    }
    if (/^http:\/\//i.test(img.get("src") ?? "")) {
      failures.push(`${pageRel}: mixed-content http:// image src (${img.get("src")}).`);
    }
  }

  for (const script of scripts) {
    if (/^http:\/\//i.test(script.get("src") ?? "")) {
      failures.push(`${pageRel}: mixed-content http:// script src (${script.get("src")}).`);
    }
  }

  for (const link of links) {
    if (/^http:\/\//i.test(link.get("href") ?? "")) {
      failures.push(`${pageRel}: mixed-content http:// link href (${link.get("href")}).`);
    }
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

  auditLocalLinks(repoRoot, pageRel, html, failures);
}

function auditBenchmarksData(repoRoot, failures) {
  const benchPath = path.join(repoRoot, "data", "benchmarks.json");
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

function auditRss(repoRoot, failures) {
  const rssPath = path.join(repoRoot, "rss.xml");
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

function auditShippedJs(repoRoot, failures) {
  const assetsDir = path.join(repoRoot, "assets");
  const jsPath = path.join(assetsDir, "site.js");
  if (!fs.existsSync(jsPath)) {
    failures.push("Missing assets/site.js.");
    return;
  }

  for (const entry of fs.readdirSync(assetsDir)) {
    if (!entry.endsWith(".js") && !entry.endsWith(".mjs")) continue;
    const rel = path.join("assets", entry);
    const js = fs.readFileSync(path.join(assetsDir, entry), "utf8");
    const lines = js.split(/\r?\n/);

    if (/IntersectionObserver/i.test(js)) {
      failures.push(`${rel}: do not hide sections with IntersectionObserver.`);
    }

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      for (const rule of JS_SMELL_RULES) {
        if (rule.re.test(line)) {
          failures.push(`JS [${rel}:${i + 1}]: disallowed ${rule.label}.`);
        }
      }
    }
  }

  const siteJs = fs.readFileSync(jsPath, "utf8");
  if (!siteJs.includes("data/benchmarks.json")) {
    failures.push("assets/site.js: expected data/benchmarks.json integration.");
  }
}

function auditSite(repoRoot, options = {}) {
  const blockedHashes = options.blockedHashes ?? BLOCKED_PHRASE_HASHES;
  const failures = [];

  auditAllTextFiles(repoRoot, failures, blockedHashes);
  auditSecurityHeaders(repoRoot, failures);
  auditOgCard(repoRoot, failures);
  auditStylesheet(repoRoot, failures);
  auditBenchmarksData(repoRoot, failures);
  auditRss(repoRoot, failures);
  auditShippedJs(repoRoot, failures);

  for (const page of ROOT_PAGES) {
    const full = path.join(repoRoot, page);
    if (!fs.existsSync(full)) {
      failures.push(`Missing required root page ${page}.`);
      continue;
    }
    const rawHtml = fs.readFileSync(full, "utf8");
    auditHtmlPage(repoRoot, page, rawHtml, failures, false);
  }

  const writingDir = path.join(repoRoot, "writing");
  if (fs.existsSync(writingDir)) {
    for (const name of fs.readdirSync(writingDir)) {
      if (!name.endsWith(".html")) continue;
      const rel = path.join("writing", name);
      const rawHtml = fs.readFileSync(path.join(writingDir, name), "utf8");
      auditHtmlPage(repoRoot, rel, rawHtml, failures, true);
    }
  }

  return failures;
}

function copyFixture(srcDir, dstDir) {
  fs.cpSync(srcDir, dstDir, {
    recursive: true,
    filter: (src) => {
      const base = path.basename(src);
      return base !== ".git" && base !== "node_modules" && base !== "dist";
    },
  });
}

function runSelfTests(sourceRoot) {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "site-audit-selftest-"));
  const testHashes = new Set([...BLOCKED_PHRASE_HASHES, hashPhrase("canary opsec token")]);

  const cases = [
    {
      name: "em-dash literal in HTML",
      expect: /PROSE \[index\.html:\d+\]: matched forbidden em-dash/,
      mutate: (dir) => {
        const p = path.join(dir, "index.html");
        fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("Incoming MSCS at Georgia Tech.", "Incoming \u2014 MSCS at Georgia Tech."));
      },
    },
    {
      name: "em-dash HTML entity (&mdash;)",
      expect: /PROSE \[index\.html:\d+\]: matched forbidden em-dash/,
      mutate: (dir) => {
        const p = path.join(dir, "index.html");
        fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("Incoming MSCS at Georgia Tech.", "Incoming &mdash; MSCS at Georgia Tech."));
      },
    },
    {
      name: "AI-slop vocabulary (delve)",
      expect: /PROSE \[writing\.html:\d+\]: matched forbidden AI-slop vocabulary/,
      mutate: (dir) => {
        const p = path.join(dir, "writing.html");
        fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("Deep dives", "Let us delve into"));
      },
    },
    {
      name: 'AI-slop contrast ("not just ... but")',
      expect: /PROSE \[index\.html:\d+\]: matched forbidden AI-slop contrast/,
      mutate: (dir) => {
        const p = path.join(dir, "index.html");
        fs.writeFileSync(
          p,
          fs.readFileSync(p, "utf8").replace("Incoming MSCS at Georgia Tech.", "not just fast but reliable."),
        );
      },
    },
    {
      name: "decorative emoji in copy",
      expect: /PROSE \[index\.html:\d+\]: matched forbidden decorative emoji/,
      mutate: (dir) => {
        const p = path.join(dir, "index.html");
        fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("Incoming MSCS at Georgia Tech.", "Incoming MSCS \ud83d\ude80."));
      },
    },
    {
      name: "unsafe .innerHTML assignment in JS",
      expect: /JS \[assets\/site\.js:\d+\]: disallowed unsafe \.innerHTML assignment/,
      mutate: (dir) => {
        const p = path.join(dir, "assets", "site.js");
        fs.appendFileSync(p, "\ndocument.body.innerHTML = '';\n");
      },
    },
    {
      name: "disallowed eval/console.log/var/TODO in JS",
      expect: /JS \[assets\/site\.js:\d+\]: disallowed eval\(\)/,
      mutate: (dir) => {
        const p = path.join(dir, "assets", "site.js");
        fs.appendFileSync(p, "\nvar x = eval('1'); console.log(x); // TODO remove\n");
      },
    },
    {
      name: "inline onclick handler in HTML",
      expect: /index\.html: found forbidden inline event handler/,
      mutate: (dir) => {
        const p = path.join(dir, "index.html");
        fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("<main id=\"content\">", "<main id=\"content\" onclick=\"void(0)\">"));
      },
    },
    {
      name: 'target="_blank" missing rel="noopener noreferrer"',
      expect: /index\.html: target="_blank" link .* missing rel="noopener noreferrer"/,
      mutate: (dir) => {
        const p = path.join(dir, "index.html");
        fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace('rel="noopener noreferrer"', 'rel="noopener"'));
      },
    },
    {
      name: "<img> missing alt attribute",
      expect: /index\.html: <img> .* missing non-empty alt attribute/,
      mutate: (dir) => {
        const p = path.join(dir, "index.html");
        fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace('alt="Halftone RTX 3090 GPU diagram"', 'alt=""'));
      },
    },
    {
      name: "mixed-content http:// asset URL",
      expect: /index\.html: mixed-content http:\/\/ image src/,
      mutate: (dir) => {
        const p = path.join(dir, "index.html");
        fs.writeFileSync(
          p,
          fs.readFileSync(p, "utf8").replace('src="assets/rtx-halftone.svg"', 'src="http://example.com/gpu.svg"'),
        );
      },
    },
    {
      name: "broken local link",
      expect: /index\.html: broken local href="missing-page\.html"/,
      mutate: (dir) => {
        const p = path.join(dir, "index.html");
        fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace('href="benchmarks.html"', 'href="missing-page.html"'));
      },
    },
    {
      name: "missing _headers file",
      expect: /Missing Cloudflare Pages _headers security file/,
      mutate: (dir) => {
        fs.rmSync(path.join(dir, "_headers"), { force: true });
      },
    },
    {
      name: "_headers missing X-Frame-Options: DENY",
      expect: /_headers: missing required security directive "X-Frame-Options: DENY"/,
      mutate: (dir) => {
        const p = path.join(dir, "_headers");
        fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(/X-Frame-Options.*\n?/i, ""));
      },
    },
    {
      name: "hardcoded secret token",
      expect: /SECRET \[assets\/site\.js:\d+\]: matched possible GitHub token/,
      mutate: (dir) => {
        const p = path.join(dir, "assets", "site.js");
        fs.appendFileSync(p, `\nconst leaked = "${"ghp_" + "A".repeat(36)}";\n`);
      },
    },
    {
      name: "OPSEC local path + private IP + Tailscale IP",
      expect: /OPSEC \[index\.html:\d+\]: matched forbidden local macOS path/,
      mutate: (dir) => {
        const p = path.join(dir, "index.html");
        const bad = `${"/Users/" + "alice/dev"} 100.88.1.2 192.168.1.42`;
        fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("Atlanta, GA", bad));
      },
    },
    {
      name: "OPSEC hashed phrase blocklist",
      expect: /OPSEC \[index\.html:\d+\]: matched blocked sensitive term/,
      mutate: (dir) => {
        const p = path.join(dir, "index.html");
        fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("Atlanta, GA", "canary opsec token"));
      },
    },
  ];

  let passed = 0;
  const selfTestErrors = [];

  try {
    // 0. Baseline clean copy must pass with 0 failures
    const baseDir = path.join(tmpBase, "clean");
    copyFixture(sourceRoot, baseDir);
    const baseFailures = auditSite(baseDir, { blockedHashes: testHashes });
    if (baseFailures.length > 0) {
      selfTestErrors.push(`Baseline clean copy failed unexpectedly: ${baseFailures.join("; ")}`);
    }

    for (let i = 0; i < cases.length; i += 1) {
      const tc = cases[i];
      const caseDir = path.join(tmpBase, `case-${i}`);
      copyFixture(sourceRoot, caseDir);
      tc.mutate(caseDir);
      const result = auditSite(caseDir, { blockedHashes: testHashes });
      const matched = result.some((msg) => tc.expect.test(msg));
      if (!matched) {
        selfTestErrors.push(
          `Negative test "${tc.name}" DID NOT catch expected violation (${tc.expect}). Got: ${JSON.stringify(result)}`,
        );
      } else {
        passed += 1;
      }
    }
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }

  if (selfTestErrors.length > 0) {
    console.error("Audit self-test FAILED:");
    for (const err of selfTestErrors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(`Audit self-test PASSED: baseline clean + ${passed}/${cases.length} negative violation traps verified.`);
}

function runCheckFile(targetPath) {
  const full = path.resolve(targetPath);
  if (!fs.existsSync(full)) {
    console.error(`File not found: ${full}`);
    process.exit(1);
  }
  const raw = fs.readFileSync(full, "utf8");
  const label = path.basename(full);
  const failures = [];
  auditSecurityAndOpsecText(label, raw, failures, BLOCKED_PHRASE_HASHES);
  auditProseText(label, raw, failures);
  if (failures.length > 0) {
    console.error(`File audit FAILED for ${full}:`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(`File audit PASSED: ${full} (0 prose/AI-tell/secret/OPSEC violations).`);
}

const args = process.argv.slice(2);
if (args.includes("--self-test")) {
  runSelfTests(defaultRepoRoot);
} else if (args[0] === "--check-file" && args[1]) {
  runCheckFile(args[1]);
} else {
  const failures = auditSite(defaultRepoRoot);
  if (failures.length > 0) {
    console.error("Website audit FAILED:");
    for (const failure of failures) {
      console.error(`  - ${failure}`);
    }
    process.exit(1);
  }
  console.log(
    "Website audit PASSED: prose/AI-tell clean, JS/HTML hygiene clean, _headers security verified, 0 secrets/OPSEC leaks, Pattern 26 (#FFD60A) tokens verified, 1200x630 OG card wired, benchmarks.json & rss.xml valid.",
  );
}
