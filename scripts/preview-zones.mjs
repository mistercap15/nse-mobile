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

function money(n) {
  return Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function page(themeName, payload) {
  const t = THEMES[themeName];
  const candles = payload.candles_5m;
  const price = payload.ltp;
  const chartH = zones.zoneChartHeight(844);
  const drawnZones = zones.selectZones([...payload.order_blocks, ...payload.fvgs], price, false);
  const levels = zones.selectLiquidity(payload.liquidity, price, false);
  const marks = zones.selectStructure(payload.structure, false);
  const extra = [...drawnZones.flatMap((z) => [z.top, z.bottom]), ...levels.map((l) => l.price)];
  const laid = geo.layoutIntradayCandles(candles, 362, chartH, { extraPrices: extra });
  const bands = drawnZones.map((zone) => {
    const at = candles.findIndex((cd) => cd.t === zone.t);
    const origin = at >= 0 ? laid.candles[at] : null;
    const x = origin ? origin.x - laid.bodyWidth / 2 : laid.plotLeft;
    const y = laid.yAt(zone.top);
    const bot = laid.yAt(zone.bottom);
    const h = Math.max(2, bot - y);
    const color = zone.side === "bearish" ? t.red : t.green;
    const w = Math.max(0, laid.plotRight - x);
    const fade = zone.status === "mitigated" ? 0.45 : 0.9;
    const fill = zone.kind === "fvg" ? 0.08 : 0.14;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${color}" fill-opacity="${fill}"/>` +
      `<line x1="${x.toFixed(1)}" x2="${(x + w).toFixed(1)}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${color}" stroke-opacity="${fade}" stroke-width="1"/>` +
      `<line x1="${x.toFixed(1)}" x2="${(x + w).toFixed(1)}" y1="${bot.toFixed(1)}" y2="${bot.toFixed(1)}" stroke="${color}" stroke-opacity="${fade}" stroke-width="1"/>`;
  }).join("");
  const candlesSvg = laid.candles.map((cd) => {
    const color = cd.up ? t.green : t.red;
    return `<line x1="${cd.x}" x2="${cd.x}" y1="${cd.wickTop}" y2="${cd.wickBot}" stroke="${color}" stroke-width="1"/>` +
      `<rect x="${cd.x - laid.bodyWidth / 2}" y="${cd.bodyTop}" width="${laid.bodyWidth}" height="${Math.max(1, cd.bodyBot - cd.bodyTop)}" fill="${color}"/>`;
  }).join("");
  const liq = levels.map((level) => {
    const y = laid.yAt(level.price);
    if (y < laid.plotTop - 4 || y > laid.plotBot + 4) return "";
    return `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${y}" y2="${y}" stroke="${t.soft}" stroke-dasharray="3 3" stroke-opacity="${level.swept ? 0.35 : 0.65}"/>`;
  }).join("");
  const edge = zones.spreadLabels(
    [
      ...drawnZones.map((zone) => ({
        id: zone.id,
        y: (laid.yAt(zone.top) + laid.yAt(zone.bottom)) / 2,
        text: zones.zoneEdgeLabel(zone),
        fill: zone.side === "bearish" ? t.red : t.green,
      })),
      ...levels.map((level) => ({
        id: level.id,
        y: laid.yAt(level.price),
        text: zones.liquidityTag(level.kind, level.swept),
        fill: t.dim,
      })),
    ].filter((item) => item.y >= laid.plotTop - 2 && item.y <= laid.plotBot + 2),
    13,
    laid.plotTop + 8,
    laid.plotBot - 6,
  ).map((label) => `<text x="${laid.plotRight + 4}" y="${label.y + 3}" font-size="9" fill="${label.fill}">${esc(label.text)}</text>`).join("");
  const axis = laid.axis.map((mark) => `<text x="${362 - 4}" y="${mark.y + 3}" font-size="9" fill="${t.dim}" text-anchor="end">${esc(mark.text)}</text>`).join("");
  const structure = zones.spreadLabels(marks.flatMap((mark) => {
    const at = candles.findIndex((cd) => cd.t === mark.t);
    if (at < 0) return [];
    const cd = laid.candles[at];
    const above = cd.wickTop - 12;
    const y = above >= laid.plotTop + 8 ? above : Math.min(laid.plotBot - 8, cd.wickBot + 14);
    return [{ id: mark.id, y, text: mark.kind, x: cd.x }];
  }), 12, laid.plotTop + 8, laid.plotBot - 6)
    .map((mark) => `<text x="${mark.x}" y="${mark.y}" font-size="8" fill="${t.soft}" text-anchor="middle">${esc(mark.text)}</text>`)
    .join("");
  const side = payload.entry?.side === "bearish" ? t.red : t.green;
  const row = (label, value, color) =>
    `<div class="row"><span>${label}</span><b style="color:${color || t.text}">${esc(value)}</b></div>`;
  const setup = payload.entry_flag && payload.entry
    ? `<section class="card" style="border-color:${t.hair};background:${t.card}">
        <div style="width:4px;background:${side}"></div>
        <div style="flex:1">
          <div class="head"><b>${esc(zones.entryTitle(payload.entry))}</b><span class="tag" style="color:${side};border-color:${side}">${esc(payload.entry.side === "bearish" ? "Bearish" : "Bullish")}</span></div>
          ${row("Entry", money(payload.entry.entry))}
          ${row("Stop", money(payload.entry.stop), t.red)}
          ${row("Target", money(payload.entry.target), t.green)}
          ${row("R:R", payload.entry.rr.toFixed(1), side)}
          <p class="dim">${esc(zones.entryBlurb(payload.entry))}</p>
        </div>
      </section>`
    : "";
  const levelRows = zones.chartLevelRows(drawnZones, levels, price).map((level) =>
    `<div class="lvl"><span class="k">${esc(level.label)}</span><span>${esc(level.detail)}</span><span class="dim">${esc(level.distance)}</span></div>`,
  ).join("");
  const chip = zones.zoneChipText(payload.nearest_zone);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box} body{margin:0;width:390px;background:${t.bg};color:${t.text};font-family:-apple-system,sans-serif}
    header{height:52px;display:flex;align-items:center;justify-content:center;font-weight:800}
    .back{position:absolute;left:14px;color:${t.accent}}
    main{padding:12px 14px 28px}
    .sub{color:${t.dim};font-size:12px;font-weight:700}
    .px{font-size:28px;font-weight:800;margin-top:8px}
    .chart{margin-top:12px;border:1px solid ${t.hair};border-radius:12px;background:${t.surface};overflow:hidden}
    .card{display:flex;gap:10px;margin-top:12px;border:1px solid;border-radius:16px;overflow:hidden;padding-right:12px}
    .head{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .tag{border:1px solid;border-radius:99px;padding:2px 8px;font-size:12px;font-weight:800}
    .row{display:flex;justify-content:space-between;align-items:baseline;padding:6px 0}
    .row b{font-size:20px}
    .card p{margin:4px 0 0;font-size:12px;line-height:17px}
    .dim{color:${t.dim}}
    .levels{margin-top:12px;border:1px solid ${t.hair};border-radius:16px;background:${t.card};padding:12px 14px}
    .lvl{display:flex;gap:8px;padding:5px 0;font-size:13px}
    .lvl .k{width:72px;font-weight:800;color:${t.soft}}
    .lvl span:nth-child(2){flex:1}
    .chip{display:inline-block;margin-top:8px;padding:3px 8px;border-radius:99px;border:1px solid ${t.accent};color:${t.accent};font-size:11px;font-weight:700}
  </style></head><body>
    <header><span class="back">‹</span>${esc(payload.symbol)}</header>
    <main>
      <div class="sub">Market closed · replay 15:05 IST</div>
      <div class="px">${money(payload.ltp)}</div>
      ${chip ? `<div class="chip">${esc(chip)}${payload.entry_flag ? " · Setup" : ""}</div>` : ""}
      <div class="chart"><svg width="362" height="${chartH}" viewBox="0 0 362 ${chartH}">${bands}${liq}${candlesSvg}${axis}${edge}${structure}</svg></div>
      ${setup}
      <section class="levels"><b>Levels</b>${levelRows}</section>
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
    await tab.screenshot({ path: file, fullPage: true });
    console.log(file);
  }
} finally {
  await browser.close();
}
