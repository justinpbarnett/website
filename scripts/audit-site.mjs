#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const cssPath = path.join(repoRoot, "assets", "styles.css");
const jsPath = path.join(repoRoot, "assets", "site.js");
const sitePages = ["index.html", "work.html", "contact.html"];

const REQUIRED_TOKENS = [
  ["--void", "#0C0E10"],
  ["--well", "#080A0C"],
  ["--panel", "#13171A"],
  ["--elev", "#191F24"],
  ["--line", "#232A30"],
  ["--bevel", "#313B42"],
  ["--ret", "#435059"],
  ["--grid", "#1A2025"],
  ["--ink", "#E7EAED"],
  ["--ink2", "#8E99A2"],
  ["--dim", "#59646D"],
  ["--amber", "#E5A93C"],
  ["--green", "#38B87C"],
  ["--red", "#D9534F"],
  ["--bar", "58px"],
];

const EXTERNAL_SCHEMES = /^(?:https?:|mailto:|tel:|data:|javascript:|\/\/|#)/i;

const stripCssComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "");
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, "");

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

function auditStylesheet(failures) {
  if (!fs.existsSync(cssPath)) {
    failures.push("Missing shared stylesheet assets/styles.css.");
    return;
  }

  const css = stripCssComments(fs.readFileSync(cssPath, "utf8"));

  for (const [token, expected] of REQUIRED_TOKENS) {
    const re = new RegExp(`${token}\\s*:\\s*${expected}\\b`, "i");
    if (!re.test(css)) {
      failures.push(`assets/styles.css: missing SOFTWARE.md token ${token}: ${expected}.`);
    }
  }

  if (/#ffd60a\b/i.test(css)) {
    failures.push("assets/styles.css: found harsh Pattern 26 yellow #FFD60A; use --amber (#E5A93C).");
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

function auditLocalLinks(page, html, failures) {
  for (const [, attr, dq, sq] of html.matchAll(/\b(href|src)\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)) {
    const target = (dq ?? sq ?? "").trim();
    if (!target || EXTERNAL_SCHEMES.test(target)) continue;
    const cleanPath = target.split("#")[0].split("?")[0];
    if (!cleanPath) continue;
    const resolved = path.join(repoRoot, cleanPath);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      failures.push(`${page}: broken local ${attr}="${target}" (file not found).`);
    }
  }
}

function auditHtmlPage(page, html, failures) {
  const links = findTags(html, "link");
  const metas = findTags(html, "meta");
  const anchors = findTags(html, "a");

  const hasStylesheet = links.some(
    (a) => a.get("rel")?.toLowerCase() === "stylesheet" && a.get("href") === "assets/styles.css",
  );
  if (!hasStylesheet) {
    failures.push(`${page}: must link shared stylesheet assets/styles.css.`);
  }

  const hasFavicon = links.some(
    (a) =>
      a.get("rel")?.toLowerCase() === "icon" &&
      a.get("href") === "assets/favicon.svg",
  );
  if (!hasFavicon) {
    failures.push(`${page}: missing SVG favicon link assets/favicon.svg.`);
  }

  const hasThemeColor = metas.some(
    (a) =>
      a.get("name")?.toLowerCase() === "theme-color" &&
      a.get("content")?.toUpperCase() === "#0C0E10",
  );
  if (!hasThemeColor) {
    failures.push(`${page}: missing <meta name="theme-color" content="#0C0E10" />.`);
  }

  if (/<style\b/i.test(html)) {
    failures.push(`${page}: found inline <style> block; keep styles in assets/styles.css.`);
  }
  if (/#ffd60a\b/i.test(html)) {
    failures.push(`${page}: found #FFD60A; use SOFTWARE.md amber #E5A93C.`);
  }
  if (/<fieldset\b/i.test(html)) {
    failures.push(`${page}: found <fieldset>; use clean .panel cards instead.`);
  }
  for (const [headerHtml] of html.matchAll(/<header\b[^>]*>(?:(?!<\/header>)[\s\S])*<\/header>/gi)) {
    if (/<kbd\b/i.test(headerHtml)) {
      failures.push(`${page}: found <kbd> in header; put shortcuts in title tooltips only.`);
    }
  }
  if (/IntersectionObserver/i.test(html)) {
    failures.push(`${page}: found IntersectionObserver scroll-hide script; render immediately on first load.`);
  }

  const brkTags = [...html.matchAll(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].filter(
    ([, dq, sq]) => /\bbrk\b/.test(dq ?? sq ?? ""),
  );
  if (brkTags.length !== 1) {
    failures.push(`${page}: expected exactly 1 focal .brk panel, found ${brkTags.length}.`);
  }

  const currentLinks = anchors.filter((a) => a.get("aria-current") === "page");
  if (currentLinks.length !== 1) {
    failures.push(`${page}: expected exactly 1 aria-current="page" nav link, found ${currentLinks.length}.`);
  } else if (currentLinks[0].get("href") !== page) {
    failures.push(`${page}: aria-current="page" nav link does not point to ${page}.`);
  }

  for (const landmark of ["<header", "<nav", "<main", "<footer", 'class="skip-link"']) {
    if (!html.includes(landmark)) {
      failures.push(`${page}: missing required semantic element ${landmark}.`);
    }
  }

  auditLocalLinks(page, html, failures);
}

function auditWorkIntegration(workHtml, failures) {
  const scripts = findTags(workHtml, "script");
  if (!scripts.some((a) => a.get("src") === "assets/site.js")) {
    failures.push("work.html: must load assets/site.js for Markdown export.");
  }

  for (const hook of [
    'id="copy-work-markdown"',
    'id="copy-work-status"',
    "data-md-section",
    'class="timeline-item"',
    'class="project-card"',
    'class="subtitle"',
    "download",
  ]) {
    if (!workHtml.includes(hook)) {
      failures.push(`work.html: missing Markdown export hook ${hook}.`);
    }
  }

  if (!fs.existsSync(jsPath)) {
    failures.push("Missing assets/site.js.");
    return;
  }

  const js = fs.readFileSync(jsPath, "utf8");
  if (/IntersectionObserver/i.test(js)) {
    failures.push("assets/site.js: do not hide sections with IntersectionObserver.");
  }
  if (!js.includes("window.buildWorkMarkdown")) {
    failures.push("assets/site.js: missing window.buildWorkMarkdown export.");
  }
}

const failures = [];
const pageHtml = new Map(
  sitePages.map((page) => [page, stripHtmlComments(fs.readFileSync(path.join(repoRoot, page), "utf8"))]),
);

auditStylesheet(failures);
for (const [page, html] of pageHtml) {
  auditHtmlPage(page, html, failures);
}
auditWorkIntegration(pageHtml.get("work.html"), failures);

if (failures.length > 0) {
  console.error("Website audit FAILED:");
  for (const failure of failures) {
    console.error(`  - ${failure}`);
  }
  process.exit(1);
}

console.log(
  "Website audit PASSED: SOFTWARE.md tokens verified, shared CSS enforced, 1 focal .brk panel per page, local links & Markdown hooks intact.",
);
