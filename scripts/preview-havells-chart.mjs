// Render the real pattern chart for HAVELLS from Yahoo Finance daily bars.
// The SVG is renderPatternChartSvg(), the same picture PatternChart paints.
//
//   node scripts/preview-havells-chart.mjs
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const src = readFileSync(join(root, "lib/patternGeometry.ts"), "utf8");
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const geo = await import("data:text/javascript," + encodeURIComponent(js));

const period1 = Math.floor(Date.UTC(2026, 5, 1) / 1000);
const period2 = Math.floor(Date.UTC(2026, 11, 4) / 1000);
const url =
  `https://query1.finance.yahoo.com/v8/finance/chart/HAVELLS.NS` +
  `?interval=1d&period1=${period1}&period2=${period2}&includePrePost=false`;
const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
if (!res.ok) throw new Error(`Yahoo Finance ${res.status}`);
const payload = await res.json();
const result = payload.chart.result[0];
const quote = result.indicators.quote[0];
const bars = [];
for (let i = 0; i < result.timestamp.length; i++) {
  const open = quote.open[i];
  const high = quote.high[i];
  const low = quote.low[i];
  const close = quote.close[i];
  if (open == null || high == null || low == null || close == null) continue;
  const date = new Date(result.timestamp[i] * 1000).toISOString().slice(0, 10);
  bars.push({ date, open, high, low, close });
}

// Published scanner indexes for this W. start/end dates shift them onto
// this candle series; the marks then snap to the wick.
const hit = {
  pattern: "W / double bottom",
  direction: "long",
  stage: "retest",
  neckline: 1138.7,
  target: 1270.3,
  invalidation: 994.34,
  last_close: bars.at(-1).close,
  start: "2026-09-30",
  end: "2026-10-27",
  points: {
    kind: "W",
    a: [248, 1015.1],
    b: [265, 999.2],
    neck_i: 259,
    neck: 1138.7,
    target: 1270.3,
    inv: 994.34,
  },
};

const built = geo.buildPatternOverlay(hit, bars, bars.at(-1).date);
const line = built.overlay.polylines[0];
if (!line || line.length !== 3) {
  throw new Error("HAVELLS W did not line up: " + JSON.stringify(built.overlay));
}
const [a, neck, b] = line;
const bar = (index) => built.bars[index];
const near = (x, y) => Math.abs(x - y) < 0.2;
if (bar(a.index).date !== "2026-09-30" || !near(a.price, bar(a.index).low)) {
  throw new Error(`first bottom ${bar(a.index).date} ${a.price} vs low ${bar(a.index).low}`);
}
if (bar(b.index).date !== "2026-10-27" || !near(b.price, bar(b.index).low)) {
  throw new Error(`second bottom ${bar(b.index).date} ${b.price} vs low ${bar(b.index).low}`);
}
if (bar(neck.index).date !== "2026-10-16" || !near(neck.price, 1138.7) || !near(neck.price, bar(neck.index).high)) {
  throw new Error(`neck ${bar(neck.index).date} ${neck.price} vs high ${bar(neck.index).high}`);
}

const width = 390;
const laid = geo.layoutPatternChart(built.overlay, built.bars, width);
if (laid.candles.length < 60 || laid.candles.length > 120) {
  throw new Error(`window ${laid.candles.length} bars`);
}
if (laid.dates.at(-1).label !== geo.formatChartDay(built.bars.at(-1).date)) {
  throw new Error("window does not end on the last session");
}
const svg = geo.renderPatternChartSvg(laid);
const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  html,body { margin:0; background:#000; color:#E2E8F0; font-family: ui-sans-serif, sans-serif; }
  .wrap { width:390px; padding:16px 0 20px; }
  h1 { font-size:17px; font-weight:800; margin:0 16px 4px; letter-spacing:-0.3px; }
  p { color:#708097; font-size:11px; line-height:16px; margin:8px 16px 0; }
</style></head><body><div class="wrap">
  <h1>HAVELLS · W / double bottom</h1>
  ${svg}
  <p>Daily candles from Yahoo Finance (HAVELLS.NS). Pivots sit on the 30 Sep and 27 Oct lows and the 16 Oct high. Neckline 1,138.7, target 1,270.3, stop 994.34.</p>
</div></body></html>`;
writeFileSync("/tmp/havells-preview.html", html);
writeFileSync("/tmp/havells-chart.svg", svg);
console.log(JSON.stringify({
  bars: built.bars.length,
  window: laid.candles.length,
  bodyWidth: Number(laid.bodyWidth.toFixed(2)),
  first: bar(a.index).date,
  neck: bar(neck.index).date,
  second: bar(b.index).date,
  last: built.bars.at(-1).date,
  tags: laid.tags.map((t) => t.text),
}, null, 2));
