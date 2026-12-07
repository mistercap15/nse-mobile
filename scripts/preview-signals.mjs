// Phone screenshots of the 15:15 trade-idea list.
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
const payload = JSON.parse(readFileSync(join(root, "fixtures/liveboard/signals-1515.json"), "utf8"));

const THEMES = {
  dark: { bg: "#000", card: "#10161F", text: "#E2E8F0", dim: "#708097", soft: "#94A3B8", green: "#22C55E", red: "#F87171", accent: "#4D9FFF", amber: "#FCD34D", hair: "rgba(255,255,255,0.08)" },
  light: { bg: "#F5F5F0", card: "#FFFFFF", text: "#1A1A1A", dim: "#666660", soft: "#999990", green: "#15803D", red: "#DC2626", accent: "#1D6FE8", amber: "#B45309", hair: "rgba(26,26,26,0.08)" },
};
const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));
const money = (n) => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function page(name) {
  const t = THEMES[name];
  const list = signals.sortSignals(payload.signals);
  const cards = list.map((signal) => {
    const long = signal.side !== "bearish";
    const side = long ? t.green : t.red;
    const status = signal.status === "target hit" || signal.status === "triggered" ? t.green : signal.status === "stop hit" ? t.red : signal.status === "pending" ? t.amber : t.dim;
    const dim = signals.isSignalFinished(signal.status) ? 0.5 : 1;
    const chip = (text, color) => `<span class="chip" style="color:${color};border-color:${color}">${esc(text)}</span>`;
    return `<article style="opacity:${dim};border-color:${t.hair};background:${t.card}">
      <div class="stripe" style="background:${side}"></div>
      <div>
        <div class="head"><b>${esc(signal.symbol)}</b>${chip(signals.signalSideLabel(signal.side), side)}${chip(signal.grade, t.accent)}${chip(signals.signalStatusLabel(signal.status), status)}</div>
        <div class="nums">
          <div><small>ENTRY</small>${money(signal.entry)}</div>
          <div><small>STOP</small>${money(signal.stop)}</div>
          <div><small>TARGET</small>${money(signal.target)}</div>
          <div><small>R:R</small>${signal.rr.toFixed(2)}</div>
        </div>
      </div>
    </article>`;
  }).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box} body{margin:0;width:390px;background:${t.bg};color:${t.text};font-family:-apple-system,sans-serif}
    header{height:52px;display:flex;align-items:center;justify-content:center;font-weight:800}
    main{padding:16px 14px 28px}
    h2{margin:0;font-size:13px;letter-spacing:.4px}
    .sum{color:${t.dim};font-size:12px;font-weight:600;margin:4px 0 8px}
    article{display:flex;border:1px solid;border-radius:16px;overflow:hidden;margin-top:8px}
    .stripe{width:4px}
    article>div:last-child{flex:1;padding:10px 12px}
    .head{display:flex;align-items:center;gap:6px}
    .head b{flex:1;font-size:15px}
    .chip{border:1px solid;border-radius:99px;padding:2px 7px;font-size:10px;font-weight:800}
    .nums{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px}
    .nums small{display:block;color:${t.dim};font-size:9px;font-weight:800;letter-spacing:.3px}
    .nums div{min-width:72px;font-size:13px;font-weight:800}
  </style></head><body>
    <header>Live Board</header>
    <main>
      <h2>TRADE IDEAS</h2>
      <div class="sum">${esc(signals.signalsSummaryLine(payload.summary))}</div>
      ${cards}
    </main>
  </body></html>`;
}

mkdirSync("/tmp/signals-preview", { recursive: true });
mkdirSync(shotDir, { recursive: true });
const pages = { "signals-1515-dark": page("dark"), "signals-1515-light": page("light") };
for (const [name, html] of Object.entries(pages)) writeFileSync(`/tmp/signals-preview/${name}.html`, html);
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});
try {
  const tab = await browser.newPage();
  await tab.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  for (const name of Object.keys(pages)) {
    await tab.goto("file:///tmp/signals-preview/" + name + ".html", { waitUntil: "load" });
    const file = join(shotDir, `${name}.png`);
    await tab.screenshot({ path: file, fullPage: true });
    console.log(file);
  }
} finally {
  await browser.close();
}
