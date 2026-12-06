// Pictogrammes de l'app : extrait les tracés de Phosphor Icons (licence MIT) et écrit web/js/icons.js.
//   npm i --no-save @phosphor-icons/core@2.1.1 && node scripts/pictos.mjs [dossier du paquet]
// Trait gras partout ; version pleine pour l'onglet actif et quelques pictogrammes pleins (lecture, flamme).
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PKG = process.argv[2] || join(ROOT, "node_modules", "@phosphor-icons", "core");
const BOLD = ["airplane-tilt", "cards", "microphone", "chart-bar", "trophy", "user-plus", "target", "chats-circle", "briefcase", "music-notes", "heart", "x", "caret-left", "caret-right", "arrow-right", "check",
  "car", "sparkle", "newspaper", "bookmark-simple", "table", "speaker-high", "gear", "user", "book-open", "warning-circle", "headphones", "pencil-simple", "clock",
  "gift", "house-line", "coffee", "fork-knife", "shopping-bag", "map-pin", "storefront", "camera", "confetti", "house", "train", "cooking-pot", "suitcase-rolling", "mask-happy", "users", "chat-circle",
  "bell", "timer", "star", "speaker-slash", "wrench", "exam", "globe-hemisphere-west", "bank", "chart-line-up", "cpu", "flask", "film-slate", "soccer-ball", "basketball", "heartbeat", "t-shirt",
  "shopping-cart", "users-three", "leaf", "moon", "sun", "fire"];
const FILL = ["airplane-tilt", "cards", "microphone", "chart-bar", "play", "fire", "star", "stop", "paper-plane-right"];
const inner = (style, n) => { const s = readFileSync(join(PKG, "assets", style, n + "-" + style + ".svg"), "utf8"); const m = s.match(/<svg[^>]*>([\s\S]*)<\/svg>/); if (!m) throw new Error("svg illisible : " + n); return m[1].trim(); };
const map = (style, list) => "{" + list.map((n) => JSON.stringify(n) + ":" + JSON.stringify(inner(style, n))).join(",") + "}";
const out = "/* Pictogrammes : Phosphor Icons 2.1.1 (licence MIT, phosphoricons.com). Généré par scripts/pictos.mjs : ne pas modifier à la main. */\n" +
  "window.PHI=(function(){const B=" + map("bold", BOLD) + ",F=" + map("fill", FILL) + ";" +
  "const w=(d)=>'<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\">'+d+\"</svg>\";" +
  "const f=(n)=>w(B[n]||F[n]||\"\");f.fill=(n)=>w(F[n]||B[n]||\"\");f.has=(n)=>!!(B[n]||F[n]);return f})();\n";
writeFileSync(join(ROOT, "web", "js", "icons.js"), out);
console.log("web/js/icons.js : " + BOLD.length + " pictogrammes, " + FILL.length + " pleins, " + out.length + " caractères");
