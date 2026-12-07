// Screenshots of the plain stock chart: an open signal, and a chart without one.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shotDir = "/opt/cursor/artifacts";

async function load(rel) {
  const src = readFileSync(join(root, rel), "utf8");
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import("data:text/javascript," + encodeURIComponent(js));
}

const geo = await load("lib/boardGeometry.ts");
const marks = await load("lib/chartMarks.ts");
const bank = JSON.parse(readFileSync(join(root, "fixtures/liveboard/bankindia-1450.json"), "utf8"));
const poly = JSON.parse(readFileSync(join(root, "fixtures/liveboard/polycab-1450.json"), "utf8"));
const book = JSON.parse(readFileSync(join(root, "fixtures/liveboard/signals-1450.json"), "utf8"));

const THEMES = {
  dark: { bg: "#000", surface: "#070B12", text: "#E2E8F0", dim: "#708097", green: "#22C55E", red: "#F87171", hair: "rgba(255,255,255,0.08)" },
  light: { bg: "#F5F5F0", surface: "#EEEEE8", text: "#1A1A1A", dim: "#666660", green: "#15803D", red: "#DC2626", hair: "rgba(26,26,26,0.12)" },
};
const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));

function page(themeName, payload) {
  const t = THEMES[themeName];
  const chartH = 490;
  const width = 362;
  const signal = marks.activeSignal(book.signals, payload.symbol);
  const plan = marks.chartPlan([...(payload.order_blocks ?? []), ...(payload.fvgs ?? [])], payload.ltp, signal);
  const extra = [
    ...plan.bands.flatMap((band) => [band.top, band.bottom]),
    ...(plan.stop != null ? [plan.stop] : []),
    ...(plan.target != null ? [plan.target] : []),
  ];
  const laid = geo.layoutIntradayCandles(payload.candles_5m, width, chartH, { extraPrices: extra });
  const bands = plan.bands.map((band) => {
    const y = laid.yAt(band.top);
    const bot = laid.yAt(band.bottom);
    const color = band.label === "Sell zone" ? t.red : t.green;
    const w = laid.plotRight - laid.plotLeft;
    return `<rect x="${laid.plotLeft}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(2, bot - y).toFixed(1)}" fill="${color}" fill-opacity="0.16"/>` +
      `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${color}"/>` +
      `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${bot.toFixed(1)}" y2="${bot.toFixed(1)}" stroke="${color}"/>`;
  }).join("");
  const levels =
    (plan.stop != null
      ? `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${laid.yAt(plan.stop)}" y2="${laid.yAt(plan.stop)}" stroke="${t.red}" stroke-dasharray="4 3"/>`
      : "") +
    (plan.target != null
      ? `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${laid.yAt(plan.target)}" y2="${laid.yAt(plan.target)}" stroke="${t.green}"/>`
      : "");
  const candles = laid.candles.map((cd) => {
    const color = cd.up ? t.green : t.red;
    return `<line x1="${cd.x}" x2="${cd.x}" y1="${cd.wickTop}" y2="${cd.wickBot}" stroke="${color}"/>` +
      `<rect x="${cd.x - laid.bodyWidth / 2}" y="${cd.bodyTop}" width="${laid.bodyWidth}" height="${Math.max(1, cd.bodyBot - cd.bodyTop)}" fill="${color}"/>`;
  }).join("");
  const raw = [
    ...plan.bands.map((band) => ({
      id: band.id,
      y: (laid.yAt(band.top) + laid.yAt(band.bottom)) / 2,
      text: plan.active ? band.label : `${band.label}  ${band.range}`,
      fill: band.label === "Sell zone" ? t.red : t.green,
    })),
    ...(plan.stop != null ? [{ id: "stop", y: laid.yAt(plan.stop), text: `Stop ${plan.stop.toFixed(2)}`, fill: t.red }] : []),
    ...(plan.target != null ? [{ id: "target", y: laid.yAt(plan.target), text: `Target ${plan.target.toFixed(2)}`, fill: t.green }] : []),
  ];
  // Inline the same 14px gap the chart uses, without importing the zone helper.
  const sorted = [...raw].sort((a, b) => a.y - b.y);
  for (let i = 1; i < sorted.length; i += 1) if (sorted[i].y - sorted[i - 1].y < 14) sorted[i].y = sorted[i - 1].y + 14;
  const labels = sorted.map((label) => `<text x="${laid.plotRight - 6}" y="${label.y + 3}" font-size="10" fill="${label.fill}" text-anchor="end">${esc(label.text)}</text>`).join("");
  const axis = laid.axis.map((mark) => `<text x="${width - 4}" y="${mark.y + 3}" font-size="9" fill="${t.dim}" text-anchor="end">${esc(mark.text)}</text>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box} body{margin:0;width:390px;background:${t.bg};color:${t.text};font-family:-apple-system,sans-serif}
    header{height:52px;display:flex;align-items:center;justify-content:center;font-weight:800}
    main{padding:12px 14px 24px}
    .px{font-size:28px;font-weight:800}
    .sub{color:${t.dim};font-size:12px;font-weight:700;margin-bottom:8px}
    .chart{margin-top:12px;border:1px solid ${t.hair};border-radius:12px;background:${t.surface};overflow:hidden}
  </style></head><body>
    <header>${esc(payload.symbol)}</header>
    <main>
      <div class="sub">Replay 14:50 · 4 Dec</div>
      <div class="px">${Number(payload.ltp).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
      <div class="chart"><svg width="${width}" height="${chartH}" viewBox="0 0 ${width} ${chartH}">${bands}${levels}${candles}${axis}${labels}</svg></div>
    </main>
  </body></html>`;
}

mkdirSync("/tmp/plain-preview", { recursive: true });
mkdirSync(shotDir, { recursive: true });
const pages = {
  "chart-bankindia-signal-dark": page("dark", bank),
  "chart-bankindia-signal-light": page("light", bank),
  "chart-polycab-zones-dark": page("dark", poly),
  "chart-polycab-zones-light": page("light", poly),
};
for (const [name, html] of Object.entries(pages)) writeFileSync(`/tmp/plain-preview/${name}.html`, html);
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});
try {
  const tab = await browser.newPage();
  await tab.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  for (const name of Object.keys(pages)) {
    await tab.goto("file:///tmp/plain-preview/" + name + ".html", { waitUntil: "load" });
    const file = join(shotDir, `${name}.png`);
    await tab.screenshot({ path: file });
    console.log(file);
  }
} finally {
  await browser.close();
}
