// Phone screenshots of the zone chart from the saved 15:05 replay payloads.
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
const zones = await load("lib/zones.ts");
const polycab = JSON.parse(readFileSync(join(root, "fixtures/liveboard/polycab-1505.json"), "utf8"));
const bank = JSON.parse(readFileSync(join(root, "fixtures/liveboard/bankbaroda-1505.json"), "utf8"));

const THEMES = {
  dark: { bg: "#000", card: "#10161F", surface: "#070B12", text: "#E2E8F0", dim: "#708097", soft: "#94A3B8", green: "#22C55E", red: "#F87171", accent: "#4D9FFF", hair: "rgba(255,255,255,0.08)" },
  light: { bg: "#F5F5F0", card: "#FFFFFF", surface: "#EEEEE8", text: "#1A1A1A", dim: "#666660", soft: "#999990", green: "#15803D", red: "#DC2626", accent: "#1D6FE8", hair: "rgba(26,26,26,0.08)" },
};

const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));

function page(themeName, payload) {
  const t = THEMES[themeName];
  const candles = payload.candles_5m;
  const price = payload.ltp;
  const drawnZones = zones.selectZones([...payload.order_blocks, ...payload.fvgs], price, false);
  const levels = zones.selectLiquidity(payload.liquidity, price, false);
  const marks = zones.selectStructure(payload.structure, false);
  const extra = [...drawnZones.flatMap((z) => [z.top, z.bottom]), ...levels.map((l) => l.price)];
  const laid = geo.layoutIntradayCandles(candles, 362, 220, { extraPrices: extra });
  const bands = drawnZones.map((zone) => {
    const at = candles.findIndex((cd) => cd.t === zone.t);
    const origin = at >= 0 ? laid.candles[at] : null;
    const x = origin ? origin.x - laid.bodyWidth / 2 : laid.plotLeft;
    const y = laid.yAt(zone.top);
    const h = Math.max(2, laid.yAt(zone.bottom) - y);
    const bull = zone.side !== "bearish";
    const color = bull ? t.green : t.red;
    const fvg = zone.kind === "fvg";
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0, laid.plotRight - x).toFixed(1)}" height="${h.toFixed(1)}" fill="${color}" fill-opacity="${fvg ? 0.1 : 0.18}" stroke="${color}" stroke-opacity="${fvg ? 0.5 : 0.35}" ${fvg ? 'stroke-dasharray="3 3"' : ""}/>`;
  }).join("");
  const candlesSvg = laid.candles.map((cd) => {
    const color = cd.up ? t.green : t.red;
    return `<line x1="${cd.x}" x2="${cd.x}" y1="${cd.wickTop}" y2="${cd.wickBot}" stroke="${color}" stroke-width="1"/>` +
      `<rect x="${cd.x - laid.bodyWidth / 2}" y="${cd.bodyTop}" width="${laid.bodyWidth}" height="${Math.max(1, cd.bodyBot - cd.bodyTop)}" fill="${color}"/>`;
  }).join("");
  const liq = levels.map((level) => {
    const y = laid.yAt(level.price);
    if (y < laid.plotTop - 4 || y > laid.plotBot + 4) return "";
    const label = zones.liquidityLabel(level.kind) + (level.swept ? " swept" : "");
    return `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${y}" y2="${y}" stroke="${t.soft}" stroke-dasharray="3 3" stroke-opacity="${level.swept ? 0.35 : 0.75}"/>` +
      `<text x="${laid.plotRight + 4}" y="${y + 3}" font-size="8" fill="${t.dim}">${esc(label)}</text>`;
  }).join("");
  const structure = marks.map((mark) => {
    const at = candles.findIndex((cd) => cd.t === mark.t);
    if (at < 0) return "";
    const x = laid.candles[at].x;
    const y = Math.max(laid.plotTop + 8, laid.yAt(mark.price) - 8);
    return `<text x="${x}" y="${y}" font-size="8" font-weight="700" fill="${t.soft}" text-anchor="middle">${esc(mark.kind)}</text>`;
  }).join("");
  const side = payload.entry?.side === "bearish" ? t.red : t.green;
  const setup = payload.entry_flag && payload.entry
    ? `<section class="card" style="border-color:${t.hair};background:${t.card}">
        <div style="width:4px;background:${side}"></div>
        <div>
          <b>${esc(zones.entryTitle(payload.entry))}</b>
          <span style="color:${side}"> ${esc(payload.entry.side)}</span>
          <p>Entry ${payload.entry.entry} · Stop ${payload.entry.stop} · Target ${payload.entry.target} · R:R ${payload.entry.rr.toFixed(1)}</p>
          <p class="dim">${esc(zones.entryBlurb(payload.entry))}</p>
        </div>
      </section>`
    : "";
  const chip = zones.zoneChipText(payload.nearest_zone);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box} body{margin:0;width:390px;background:${t.bg};color:${t.text};font-family:-apple-system,sans-serif}
    header{height:52px;display:flex;align-items:center;justify-content:center;font-weight:800}
    .back{position:absolute;left:14px;color:${t.accent}}
    main{padding:12px 14px 28px}
    .sub{color:${t.dim};font-size:12px;font-weight:700}
    .px{font-size:28px;font-weight:800;margin-top:8px}
    .chart{margin-top:12px;border:1px solid ${t.hair};border-radius:12px;background:${t.surface};overflow:hidden}
    .card{display:flex;gap:10px;margin-top:12px;border:1px solid;border-radius:16px;overflow:hidden}
    .card p{margin:6px 0 0;font-size:12px;line-height:17px}
    .dim{color:${t.dim}}
    .chip{display:inline-block;margin-top:8px;padding:3px 8px;border-radius:99px;border:1px solid ${t.accent};color:${t.accent};font-size:11px;font-weight:700}
  </style></head><body>
    <header><span class="back">‹</span>${esc(payload.symbol)}</header>
    <main>
      <div class="sub">Market closed · replay 15:05 IST</div>
      <div class="px">${payload.ltp.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</div>
      ${chip ? `<div class="chip">${esc(chip)}${payload.entry_flag ? " · Setup" : ""}</div>` : ""}
      <div class="chart"><svg width="362" height="220" viewBox="0 0 362 220">${bands}${candlesSvg}${liq}${structure}</svg></div>
      ${setup}
    </main>
  </body></html>`;
}

mkdirSync("/tmp/zone-preview", { recursive: true });
mkdirSync(shotDir, { recursive: true });
const pages = {
  "zones-polycab-dark": page("dark", polycab),
  "zones-polycab-light": page("light", polycab),
  "zones-bankbaroda-dark": page("dark", bank),
  "zones-bankbaroda-light": page("light", bank),
};
for (const [name, html] of Object.entries(pages)) writeFileSync(`/tmp/zone-preview/${name}.html`, html);

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});
try {
  const tab = await browser.newPage();
  await tab.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  for (const name of Object.keys(pages)) {
    await tab.goto("file:///tmp/zone-preview/" + name + ".html", { waitUntil: "load" });
    const file = join(shotDir, `${name}.png`);
    await tab.screenshot({ path: file });
    console.log(file);
  }
} finally {
  await browser.close();
}
