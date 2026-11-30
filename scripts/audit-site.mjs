#!/usr/bin/env node
/**
 * Static site hygiene and SOFTWARE.md regression guard for justinpbarnett.com.
 * Prevents style drift, palette regressions, cluttered chrome, and broken local assets:
 *  1. Required SOFTWARE.md tokens and restrained radii (<= 4px or 50%) in assets/styles.css
 *  2. Shared stylesheet usage with no duplicated inline <style> blocks
 *  3. Calm first-load structure: 1 focal .brk panel, 1 active nav link, no <fieldset>/<kbd>
 *  4. Local href/src integrity and work.html Markdown export hooks
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const cssPath = path.join(repoRoot, "assets", "styles.css");
const jsPath = path.join(repoRoot, "assets", "site.js");
const sitePages = ["index.html", "work.html", "contact.html"];

const failures = [];

function stripCssComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "");
}

// 1. SOFTWARE.md tokens & restrained radii
if (!fs.existsSync(cssPath)) {
  failures.push("Missing shared stylesheet assets/styles.css.");
} else {
  const css = stripCssComments(fs.readFileSync(cssPath, "utf8"));

  for (const [token, expected] of [
    ["--void", "#0C0E10"],
    ["--well", "#080A0C"],
    ["--panel", "#13171A"],
    ["--ink", "#E7EAED"],
    ["--ink2", "#8E99A2"],
    ["--amber", "#E5A93C"],
    ["--bar", "58px"],
  ]) {
    const re = new RegExp(`${token}\\s*:\\s*${expected}\\b`, "i");
    if (!re.test(css)) {
      failures.push(`assets/styles.css: missing SOFTWARE.md token ${token}: ${expected}.`);
    }
  }

  if (/#ffd60a\b/i.test(css)) {
    failures.push("assets/styles.css: found harsh Pattern 26 yellow #FFD60A; use --amber (#E5A93C).");
  }

  for (const [, valRaw] of css.matchAll(/border-radius\s*:\s*([^;}\n]+)/gi)) {
    const tokens = valRaw.trim().replace(/\s*!important$/i, "").split(/\s+/);
    for (const tok of tokens) {
      if (tok === "50%" || tok === "0") continue;
      const px = tok.match(/^(\d+(?:\.\d+)?)px$/i);
      if (!px || Number(px[1]) > 4) {
        failures.push(
          `assets/styles.css: disallowed border-radius "${valRaw.trim()}" (keep radii <= 4px or 50%).`,
        );
      }
    }
  }
}

// 2. HTML page discipline & local link verification
for (const page of sitePages) {
  const html = fs.readFileSync(path.join(repoRoot, page), "utf8");

  if (!/<link\s+rel="icon"\s+type="image\/svg\+xml"\s+href="assets\/favicon\.svg"\s*\/?>/i.test(html)) {
    failures.push(`${page}: missing SVG favicon link assets/favicon.svg.`);
  }
  if (!/<link\s+rel="stylesheet"\s+href="assets\/styles\.css"\s*\/?>/i.test(html)) {
    failures.push(`${page}: must link shared stylesheet assets/styles.css.`);
  }
  if (/<style\b/i.test(html)) {
    failures.push(`${page}: found inline <style> block; keep styles in assets/styles.css.`);
  }
  if (!/<meta\s+name="theme-color"\s+content="#0C0E10"\s*\/?>/i.test(html)) {
    failures.push(`${page}: missing <meta name="theme-color" content="#0C0E10" />.`);
  }
  if (/#ffd60a\b/i.test(html)) {
    failures.push(`${page}: found #FFD60A; use SOFTWARE.md amber #E5A93C.`);
  }
  if (/<fieldset\b/i.test(html)) {
    failures.push(`${page}: found <fieldset>; use clean .panel cards instead.`);
  }
  if (/<header\b[\s\S]*?<kbd\b[\s\S]*?<\/header>/i.test(html)) {
    failures.push(`${page}: found <kbd> in header; put shortcuts in title tooltips only.`);
  }
  if (/IntersectionObserver/i.test(html)) {
    failures.push(`${page}: found IntersectionObserver scroll-hide script; render immediately on first load.`);
  }

  const brkMatches = [...html.matchAll(/class="[^"]*\bbrk\b[^"]*"/g)];
  if (brkMatches.length !== 1) {
    failures.push(`${page}: expected exactly 1 focal .brk panel, found ${brkMatches.length}.`);
  }

  const currentLinks = [...html.matchAll(/<a\b[^>]*aria-current="page"[^>]*>/gi)];
  if (currentLinks.length !== 1) {
    failures.push(`${page}: expected exactly 1 aria-current="page" nav link, found ${currentLinks.length}.`);
  } else if (!new RegExp(`href="${page.replace(".", "\\.")}"`, "i").test(currentLinks[0][0])) {
    failures.push(`${page}: aria-current="page" nav link does not point to ${page}.`);
  }

  for (const landmark of ["<header", "<nav", "<main", "<footer", 'class="skip-link"']) {
    if (!html.includes(landmark)) {
      failures.push(`${page}: missing required semantic element ${landmark}.`);
    }
  }

  for (const [, attr, rawTarget] of html.matchAll(/\b(href|src)="([^"]+)"/gi)) {
    const target = rawTarget.trim();
    if (
      !target ||
      target.startsWith("#") ||
      target.startsWith("http://") ||
      target.startsWith("https://") ||
      target.startsWith("mailto:")
    ) {
      continue;
    }
    const cleanPath = target.split("#")[0].split("?")[0];
    if (!cleanPath) continue;
    const resolved = path.join(repoRoot, cleanPath);
    if (!fs.existsSync(resolved)) {
      failures.push(`${page}: broken local ${attr}="${rawTarget}" (file not found).`);
    }
  }
}

// 3. Work page Markdown export hooks & site.js checks
const workHtml = fs.readFileSync(path.join(repoRoot, "work.html"), "utf8");
for (const token of ['id="copy-work-markdown"', 'id="copy-work-status"', "data-md-section="]) {
  if (!workHtml.includes(token)) {
    failures.push(`work.html: missing Markdown export hook ${token}.`);
  }
}

if (!fs.existsSync(jsPath)) {
  failures.push("Missing assets/site.js.");
} else {
  const js = fs.readFileSync(jsPath, "utf8");
  if (/IntersectionObserver/i.test(js)) {
    failures.push("assets/site.js: do not hide sections with IntersectionObserver.");
  }
  if (!js.includes("window.buildWorkMarkdown")) {
    failures.push("assets/site.js: missing window.buildWorkMarkdown export.");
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
  "Website audit PASSED: SOFTWARE.md tokens verified, shared CSS enforced, 1 focal .brk panel per page, local links & Markdown hooks intact.",
);
