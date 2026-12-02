// Link previews (Discord, WhatsApp, etc.)
// 1. Renders og.html to assets/og-image.png with a headless Chrome/Edge (no npm installs needed).
// 2. Rewrites the link-preview <meta> tags in index.html with this year's numbers.
//
// Usage:  node scripts/build-og.mjs --url https://<you>.github.io/kermaperseet-wrapped/
// The --url is the address where the site is hosted. Discord needs an absolute image URL,
// so previews only show an image once the site is deployed and --url points at it.
// Set CHROME_PATH if your browser isn't found automatically.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const urlArg = args.includes("--url") ? args[args.indexOf("--url") + 1] : null;
const siteUrl = urlArg ? urlArg.replace(/\/?$/, "/") : null;

const candidates = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);
const browser = candidates.find((p) => fs.existsSync(p));

const D = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "wrapped.json"), "utf8"));
const sum = (f) => D.players.reduce((s, p) => s + (f(p) || 0), 0);
const xp = sum((p) => p.g.overall);
const kills = sum((p) => D.metrics.bosses.reduce((s, b) => s + (p.g[b] || 0), 0));
const n99 = sum((p) => Object.values(p.lv).filter(([a, b]) => b === 99 && a < 99).length);
const xpText = xp >= 1e9 ? `${(xp / 1e9).toFixed(1)}B` : `${Math.round(xp / 1e6)}M`;

// 1. Image
const out = path.join(ROOT, "assets", "og-image.png");
if (!browser) {
  console.warn("No Chrome or Edge found. Set CHROME_PATH to render assets/og-image.png. Skipping the image.");
} else {
  execFileSync(browser, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--window-size=1200,630",
    "--virtual-time-budget=8000",
    "--allow-file-access-from-files",
    `--screenshot=${out}`,
    pathToFileURL(path.join(ROOT, "og.html")).href,
  ], { stdio: "ignore" });
  console.log(`Rendered ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
}

// 2. Meta tags
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const title = `${D.meta.name} Wrapped ${D.meta.year}`;
const desc = `${xpText} XP, ${Math.round(kills / 1000)}K boss kills and ${n99} new 99s. Watch the clan's year, find your own Wrapped, and battle a clanmate.`;
const image = siteUrl ? `${siteUrl}assets/og-image.png` : "assets/og-image.png";
const tags = [
  `<meta name="theme-color" content="#0b0b0f">`,
  `<meta property="og:type" content="website">`,
  `<meta property="og:site_name" content="${esc(D.meta.name)} Wrapped">`,
  `<meta property="og:title" content="${esc(title)}">`,
  `<meta property="og:description" content="${esc(desc)}">`,
  siteUrl && `<meta property="og:url" content="${esc(siteUrl)}">`,
  `<meta property="og:image" content="${esc(image)}">`,
  `<meta property="og:image:width" content="1200">`,
  `<meta property="og:image:height" content="630">`,
  `<meta name="twitter:card" content="summary_large_image">`,
].filter(Boolean);

const indexPath = path.join(ROOT, "index.html");
const html = fs.readFileSync(indexPath, "utf8");
const start = "<!-- link-preview:start (rewritten by scripts/build-og.mjs) -->";
const end = "<!-- link-preview:end -->";
const a = html.indexOf(start);
const b = html.indexOf(end);
if (a < 0 || b < 0) throw new Error("index.html is missing the link-preview markers");
const next = html.slice(0, a + start.length) + "\n  " + tags.join("\n  ") + "\n  " + html.slice(b);
fs.writeFileSync(indexPath, next);
console.log(`Updated link-preview tags in index.html${siteUrl ? ` for ${siteUrl}` : ". Pass --url <site address> once it's hosted so Discord can load the image."}`);
