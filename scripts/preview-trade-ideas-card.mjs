// Live Board card and the Trade ideas screen, dark and light, from the 14:50 book.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shotDir = "/opt/cursor/artifacts";
const src = readFileSync(join(root, "lib/signals.ts"), "utf8");
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const signals = await import("data:text/javascript," + encodeURIComponent(js));
const book = JSON.parse(readFileSync(join(root, "fixtures/liveboard/signals-1450.json"), "utf8"));

const THEMES = {
  dark: { bg: "#000", card: "#10161F", surface: "#070B12", text: "#E2E8F0", dim: "#708097", soft: "#94A3B8", green: "#22C55E", red: "#F87171", accent: "#4D9FFF", amber: "#FCD34D", hair: "rgba(255,255,255,0.10)", accentBg: "rgba(77,159,255,0.12)" },
  light: { bg: "#F5F5F0", card: "#FFFFFF", surface: "#EEEEE8", text: "#1A1A1A", dim: "#666660", soft: "#999990", green: "#15803D", red: "#DC2626", accent: "#1D6FE8", amber: "#B45309", hair: "rgba(26,26,26,0.10)", accentBg: "rgba(29,111,232,0.10)" },
};
const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));
const money = (n) => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function card(t) {
  const line = signals.tradeIdeasCardLine(book.signals);
  return `<article class="entry">
    <div class="mark">⚡</div>
    <div style="flex:1"><b>Trade ideas</b><small>${esc(line)}</small></div>
    <span style="color:${t.dim}">›</span>
  </article>`;
}

function ideaCards(t) {
  return signals.sortSignals(book.signals).map((signal) => {
    const side = signal.side === "bearish" ? t.red : t.green;
    const status = signal.status === "target hit" || signal.status === "triggered" ? t.green : signal.status === "stop hit" ? t.red : signal.status === "pending" ? t.amber : t.dim;
    const dim = signals.isSignalFinished(signal.status) ? 0.55 : 1;
    const chip = (text, color) => `<span class="chip" style="color:${color};border-color:${color}">${esc(text)}</span>`;
    return `<article class="idea" style="opacity:${dim}">
      <div class="stripe" style="background:${side}"></div>
      <div>
        <div class="head"><b>${esc(signal.symbol)}</b>${chip(signals.signalSideLabel(signal.side), side)}${chip(signal.grade, t.accent)}${chip(signals.signalStatusLabel(signal.status), status)}</div>
        <div class="nums">
          <div><small>ENTRY</small>${money(signal.entry)}</div>
          <div><small>STOP</small>${money(signal.stop)}</div>
          <div><small>TARGET</small>${money(signal.target)}</div>
          <div><small>R:R</small>${Number(signal.rr).toFixed(2)}</div>
        </div>
      </div>
    </article>`;
  }).join("");
}

function page(themeName, which) {
  const t = THEMES[themeName];
  const board = `<header><span style="color:${t.accent}">‹</span><div><b>Live Board</b><small style="color:${t.dim}">Market closed · replay</small></div><span>☾</span></header>
    <main>
      <div class="chips"><div><small>NIFTY</small><b>25,698.90</b></div><div><small>BANKNIFTY</small><b>64,118.75</b></div></div>
      <div class="funnel">218 → 40</div>
      ${card(t)}
      <h3>Bullish picks</h3>
      <div class="picks"><span>BANKBARODA</span><span>BANKINDIA</span><span>PETRONET</span></div>
    </main>`;
  const ideas = `<header><span style="color:${t.accent}">‹</span><b>Trade ideas</b><span></span></header>
    <main>
      <div class="tabs"><span class="on">All</span><span>Active</span><span>Finished</span></div>
      <p class="sum">${esc(signals.signalsSummaryLine(book.summary))}</p>
      ${ideaCards(t)}
      <div class="navspace"></div>
    </main>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box} body{margin:0;width:390px;background:${t.bg};color:${t.text};font-family:-apple-system,sans-serif}
    header{height:56px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;font-weight:800}
    header small{display:block;font-size:10px;font-weight:700}
    main{padding:12px 14px 28px}
    .chips{display:flex;gap:8px}
    .chips div,.picks span{flex:1;border:1px solid ${t.hair};background:${t.card};border-radius:14px;padding:10px}
    .chips small{display:block;color:${t.dim};font-size:9px;font-weight:800}
    .funnel{margin-top:12px;height:72px;border-radius:16px;border:1px solid ${t.hair};background:${t.card};display:flex;align-items:center;justify-content:center;color:${t.dim};font-weight:800}
    .entry,.idea{display:flex;align-items:center;gap:14px;margin-top:12px;background:${t.card};border:1px solid ${t.hair};border-radius:18px;padding:14px}
    .mark{width:38px;height:38px;border-radius:12px;background:${t.accentBg};display:flex;align-items:center;justify-content:center}
    .entry b{display:block;font-size:14px}
    .entry small{display:block;color:${t.dim};font-size:11px;margin-top:3px;line-height:15px}
    h3{margin:18px 0 8px;font-size:12px;color:${t.dim}}
    .picks{display:flex;gap:8px}
    .picks span{font-size:12px;font-weight:800}
    .tabs{display:flex;gap:6px;background:${t.surface};border-radius:999px;padding:4px;width:max-content}
    .tabs span{padding:8px 14px;border-radius:999px;font-size:12px;font-weight:700;color:${t.soft}}
    .tabs .on{background:${t.accent};color:${t.bg};font-weight:800}
    .sum{color:${t.dim};font-size:12px;font-weight:600}
    .idea{align-items:stretch;padding:0;overflow:hidden}
    .stripe{width:4px}
    .idea>div:last-child{flex:1;padding:10px 12px}
    .head{display:flex;align-items:center;gap:6px}
    .head b{flex:1}
    .chip{border:1px solid;border-radius:99px;padding:2px 7px;font-size:10px;font-weight:800}
    .nums{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px}
    .nums small{display:block;color:${t.dim};font-size:9px;font-weight:800}
    .nums div{min-width:72px;font-size:13px;font-weight:800}
    .navspace{height:110px}
  </style></head><body>${which === "board" ? board : ideas}</body></html>`;
}

mkdirSync("/tmp/ideas-card-preview", { recursive: true });
mkdirSync(shotDir, { recursive: true });
const pages = {
  "live-board-ideas-card-dark": page("dark", "board"),
  "live-board-ideas-card-light": page("light", "board"),
  "trade-ideas-screen-dark": page("dark", "ideas"),
  "trade-ideas-screen-light": page("light", "ideas"),
};
for (const [name, html] of Object.entries(pages)) writeFileSync(`/tmp/ideas-card-preview/${name}.html`, html);
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});
try {
  const tab = await browser.newPage();
  await tab.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  for (const name of Object.keys(pages)) {
    await tab.goto("file:///tmp/ideas-card-preview/" + name + ".html", { waitUntil: "load" });
    const file = join(shotDir, `${name}.png`);
    await tab.screenshot({ path: file });
    console.log(file);
  }
} finally {
  await browser.close();
}
