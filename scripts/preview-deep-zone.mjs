// TATAELXSI with a mocked buy zone under the session, dark and light.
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
const payload = JSON.parse(readFileSync(join(root, "fixtures/liveboard/tataelxsi-buy-zone.json"), "utf8"));

const THEMES = {
  dark: { bg: "#000", surface: "#070B12", text: "#E2E8F0", dim: "#708097", green: "#22C55E", red: "#F87171", hair: "rgba(255,255,255,0.08)" },
  light: { bg: "#F5F5F0", surface: "#EEEEE8", text: "#1A1A1A", dim: "#666660", green: "#15803D", red: "#DC2626", hair: "rgba(26,26,26,0.12)" },
};
const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));

function page(themeName) {
  const t = THEMES[themeName];
  const chartH = 490;
  const width = 362;
  const plan = marks.chartPlan([], payload.ltp, null, payload);
  const extra = plan.bands.flatMap((band) => [band.top, band.bottom]);
  const laid = geo.layoutIntradayCandles(payload.candles_5m, width, chartH, { extraPrices: extra });
  const bands = plan.bands.map((band) => {
    const y = laid.yAt(band.top);
    const bot = laid.yAt(band.bottom);
    const color = band.label === "Sell zone" ? t.red : t.green;
    const w = laid.plotRight - laid.plotLeft;
    return `<rect x="${laid.plotLeft}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(2, bot - y).toFixed(1)}" fill="${color}" fill-opacity="0.16"/>` +
      `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${color}"/>` +
      `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${bot.toFixed(1)}" y2="${bot.toFixed(1)}" stroke="${color}"/>` +
      `<text x="${laid.plotRight - 6}" y="${((y + bot) / 2 + 3).toFixed(1)}" font-size="10" fill="${color}" text-anchor="end">${esc(`${band.label}  ${band.range}`)}</text>`;
  }).join("");
  const candles = laid.candles.map((cd) => {
    const color = cd.up ? t.green : t.red;
    return `<line x1="${cd.x}" x2="${cd.x}" y1="${cd.wickTop}" y2="${cd.wickBot}" stroke="${color}"/>` +
      `<rect x="${cd.x - laid.bodyWidth / 2}" y="${cd.bodyTop}" width="${laid.bodyWidth}" height="${Math.max(1, cd.bodyBot - cd.bodyTop)}" fill="${color}"/>`;
  }).join("");
  const axis = laid.axis.map((mark) => `<text x="${width - 4}" y="${mark.y + 3}" font-size="9" fill="${t.dim}" text-anchor="end">${esc(mark.text)}</text>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box} body{margin:0;width:390px;background:${t.bg};color:${t.text};font-family:-apple-system,sans-serif}
    header{height:52px;display:flex;align-items:center;justify-content:center;font-weight:800}
    main{padding:12px 14px 24px}
    .px{font-size:28px;font-weight:800}
    .sub{color:${t.dim};font-size:12px;font-weight:700;margin-bottom:8px}
    .chart{margin-top:12px;border:1px solid ${t.hair};border-radius:12px;background:${t.surface};overflow:hidden}
  </style></head><body>
    <header>TATAELXSI</header>
    <main>
      <div class="sub">7 Dec · buy zone 3,964–3,980</div>
      <div class="px">${Number(payload.ltp).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
      <div class="chart"><svg width="${width}" height="${chartH}" viewBox="0 0 ${width} ${chartH}">${bands}${candles}${axis}</svg></div>
    </main>
  </body></html>`;
}

mkdirSync("/tmp/deep-zone-preview", { recursive: true });
mkdirSync(shotDir, { recursive: true });
const pages = { "tataelxsi-buy-zone-dark": page("dark"), "tataelxsi-buy-zone-light": page("light") };
for (const [name, html] of Object.entries(pages)) writeFileSync(`/tmp/deep-zone-preview/${name}.html`, html);
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});
try {
  const tab = await browser.newPage();
  await tab.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  for (const name of Object.keys(pages)) {
    await tab.goto("file:///tmp/deep-zone-preview/" + name + ".html", { waitUntil: "load" });
    const file = join(shotDir, `${name}.png`);
    await tab.screenshot({ path: file });
    console.log(file, "zoneY", "see image");
  }
} finally {
  await browser.close();
}
