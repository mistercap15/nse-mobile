// Chart-link and pattern-geometry checks. Run: npm test
//
// The drawing is index arithmetic against a candle series. A typecheck will
// not notice a pivot landed on the wrong session, or a target drawn below the
// price it is supposed to sit above. This loads the real modules.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

async function load(rel) {
  const src = readFileSync(join(root, rel), "utf8");
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import("data:text/javascript," + encodeURIComponent(js));
}

const tv = await load("lib/tradingview.ts");
const geo = await load("lib/patternGeometry.ts");

let pass = 0;
let fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) {
    pass += 1;
    console.log("  ok   " + name);
  } else {
    fail += 1;
    console.log("  FAIL " + name + (detail ? " — " + detail : ""));
  }
};

function sessions(n, start = "2026-01-05") {
  const bars = [];
  const d = new Date(`${start}T00:00:00Z`);
  while (bars.length < n) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) {
      const i = bars.length;
      const close = 100 + Math.sin(i / 7) * 8;
      bars.push({
        date: d.toISOString().slice(0, 10),
        open: close - 0.4,
        high: close + 1.2,
        low: close - 1.2,
        close,
      });
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return bars;
}

const hitBase = {
  pattern: "W / double bottom",
  direction: "long",
  stage: "retest",
  neckline: 120,
  target: 140,
  invalidation: 95,
  last_close: 118,
  start: null,
  end: null,
};

console.log("tradingview links");
ok("prefixes a bare NSE symbol", tv.tradingViewSymbol(" reliance ") === "NSE:RELIANCE");
ok("leaves an exchange prefix alone", tv.tradingViewSymbol("nse:TCS") === "NSE:TCS");
ok(
  "web url is NSE:SYMBOL plus the daily interval",
  tv.tradingViewWebUrl("HAVELLS", "1D") === "https://www.tradingview.com/chart/?symbol=NSE:HAVELLS&interval=1D",
);
ok(
  "app url uses the tradingview scheme and the same query",
  tv.tradingViewAppUrl("HAVELLS", "1D") === "tradingview://chart?symbol=NSE:HAVELLS&interval=1D",
);
ok(
  "an ampersand in the symbol stays inside the symbol parameter",
  tv.tradingViewWebUrl("M&M", "1D") === "https://www.tradingview.com/chart/?symbol=NSE:M%26M&interval=1D",
);
ok("SMC's timeframe keeps the daily token", tv.tradingViewInterval("1D (1h confirm)") === "1D");
ok("hours become minutes", tv.tradingViewInterval("1h") === "60");
ok("minutes stay a bare number", tv.tradingViewInterval("15m") === "15");
ok("a blank timeframe adds nothing", tv.tradingViewInterval("  ") === null);
ok("patterns default to the daily chart", tv.patternChartInterval(null) === "1D");
ok("a named timeframe overrides the daily default", tv.patternChartInterval("60") === "60");

console.log("pattern geometry");
const bars = sessions(120);
const wHit = {
  ...hitBase,
  start: bars[10].date,
  end: bars[40].date,
  points: { kind: "W", a: [10, 101], b: [40, 102], neck_i: 25, neck: 120, target: 140, inv: 95 },
};
const w = geo.buildPatternOverlay(wHit, bars, bars[119].date);
ok("W pivots line up on the dated bars", w.overlay.mode === "pivots");
const wLine = w.overlay.polylines[0];
ok(
  "W draws bottom, neck, second bottom",
  wLine.length === 3 && wLine[0].index === 10 && wLine[1].index === 25 && wLine[2].index === 40,
  JSON.stringify(wLine),
);
ok("W prices are the scanner's, not the candle's", wLine[0].price === 101 && wLine[1].price === 120 && wLine[2].price === 102);

const shifted = sessions(140);
const shiftedHit = {
  ...wHit,
  start: shifted[30].date,
  end: shifted[60].date,
  points: { kind: "W", a: [10, 101], b: [40, 102], neck_i: 25, neck: 120 },
};
const shiftedDraw = geo.buildPatternOverlay(shiftedHit, shifted, shifted.at(-1).date);
ok(
  "extra history shifts the window instead of using the raw index",
  shiftedDraw.overlay.polylines[0]?.map((p) => p.index).join(",") === "30,45,60",
  JSON.stringify(shiftedDraw.overlay.polylines[0]),
);

const clash = {
  ...wHit,
  points: { kind: "W", a: [12, 101], b: [40, 102], neck_i: 25, neck: 120 },
};
const clashed = geo.buildPatternOverlay(clash, bars, bars.at(-1).date);
ok("disagreeing anchors refuse the drawing", clashed.overlay.mode === "levels" && clashed.overlay.polylines.length === 0);
ok("refused drawing still marks the three levels", clashed.overlay.levels.map((l) => l.key).join(",") === "neckline,target,invalidation");
ok("refused drawing says what the backend would need", /YYYY-MM-DD/.test(clashed.overlay.note));

const bare = geo.buildPatternOverlay({ ...hitBase, start: bars[1].date, end: bars[2].date }, bars, null);
ok("a hit with no points falls back to levels", bare.overlay.mode === "levels");
ok("the empty-points note names the missing field", /no pivot coordinates/.test(bare.overlay.note));

const noBars = geo.buildPatternOverlay(wHit, [], bars.at(-1).date);
ok("missing candles become a price ladder", /didn't load/.test(noBars.overlay.note) && noBars.overlay.levels.length === 3);

const hs = geo.buildPatternOverlay(
  {
    ...hitBase,
    pattern: "Head and shoulders",
    direction: "short",
    neckline: 110,
    start: bars[8].date,
    end: bars[48].date,
    points: {
      kind: "HS",
      neck: [100, 108, 110],
      neck_i: [18, 36, 119],
      target: 90,
      inv: 130,
    },
  },
  bars,
  bars[119].date,
);
ok("published H&S draws the neckline only", hs.overlay.mode === "partial" && hs.overlay.polylines.length === 1);
ok(
  "neckline indexes follow the payload",
  hs.overlay.polylines[0].map((p) => p.index).join(",") === "18,36,119",
);
ok("the note says swings were dropped", /points\.swings/.test(hs.overlay.note));

const hsFull = geo.buildPatternOverlay(
  {
    ...hitBase,
    pattern: "Head and shoulders",
    direction: "short",
    start: bars[8].date,
    end: bars[48].date,
    points: {
      kind: "HS",
      swings: [
        [8, 112, "H"],
        [18, 100, "L"],
        [28, 125, "H"],
        [36, 108, "L"],
        [48, 111, "H"],
      ],
      neck: [100, 108, 110],
      neck_i: [18, 36, 119],
    },
  },
  bars,
  bars[119].date,
);
ok("swings, when present, are the pattern line", hsFull.overlay.mode === "pivots" && hsFull.overlay.polylines[0].length === 5);
ok("the head is the swing the scanner published", hsFull.overlay.polylines[0][2].price === 125 && hsFull.overlay.polylines[0][2].index === 28);

const flagBars = sessions(80);
const flag = geo.buildPatternOverlay(
  {
    ...hitBase,
    pattern: "Bull flag",
    start: flagBars[10].date,
    end: flagBars[32].date,
    points: { kind: "FLAG", dir: "long", pole: [10, 18], box: [19, 30, 112, 104], neck: 112, target: 130, inv: 103 },
  },
  flagBars,
  flagBars.at(-1).date,
);
ok("a flag draws the pole and the box", flag.overlay.mode === "pivots" && flag.overlay.boxes.length === 1);
ok(
  "the pole uses the candle at each index",
  flag.overlay.polylines[0][0].index === 10 &&
    flag.overlay.polylines[0][0].price === flagBars[10].low &&
    flag.overlay.polylines[0][1].price === flagBars[18].high,
);
ok("the box keeps the scanner's high and low", flag.overlay.boxes[0].high === 112 && flag.overlay.boxes[0].low === 104 && flag.overlay.boxes[0].from === 19);

const cupBars = sessions(90);
for (let i = 41; i <= 50; i++) cupBars[i].low = 100 - (i === 46 ? 5 : 0);
const cup = geo.buildPatternOverlay(
  {
    ...hitBase,
    pattern: "Cup and handle",
    start: cupBars[5].date,
    end: cupBars[50].date,
    points: {
      kind: "CUP",
      left: [5, 130],
      right: [40, 129],
      low: [22, 100],
      handle: [41, 50, 108],
      neck: 130,
    },
  },
  cupBars,
  cupBars.at(-1).date,
);
ok("a cup walks left rim, low, right rim, handle", cup.overlay.mode === "pivots");
ok(
  "the handle mark sits on the lowest bar of the handle",
  cup.overlay.polylines[0].map((p) => `${p.index}@${p.price}`).join(" ") === "5@130 22@100 40@129 46@108",
  JSON.stringify(cup.overlay.polylines[0]),
);

const laid = geo.layoutPatternChart(w.overlay, w.bars, 360);
const neckY = laid.levels.find((l) => l.key === "neckline").y;
const targetY = laid.levels.find((l) => l.key === "target").y;
const stopY = laid.levels.find((l) => l.key === "invalidation").y;
ok("a higher price sits above a lower one", targetY < neckY && neckY < stopY, `${targetY} ${neckY} ${stopY}`);
ok("the pattern runs left to right", laid.polylines[0][0].x < laid.polylines[0][1].x && laid.polylines[0][1].x < laid.polylines[0][2].x);
ok("the window reaches the latest candle", laid.candles.length === w.bars.length - (10 - 8));
ok(
  "the first label is the first visible session",
  laid.dates[0].anchor === "start" && laid.dates[0].label === geo.formatChartDay(w.bars[2].date),
);
ok(
  "the last label is the latest session",
  laid.dates.at(-1).anchor === "end" && laid.dates.at(-1).label === geo.formatChartDay(w.bars.at(-1).date),
);
ok("chart day 2026-12-01 is 1 Dec", geo.formatChartDay("2026-12-01") === "1 Dec");

const sketch = geo.layoutPatternChart(noBars.overlay, [], 360);
ok("the ladder still places the target above the stop", sketch.sketch && sketch.levels.find((l) => l.key === "target").y < sketch.levels.find((l) => l.key === "invalidation").y);

writePreview(laid, w.overlay, "pattern-w");
writePreview(geo.layoutPatternChart(hs.overlay, hs.bars, 360), hs.overlay, "pattern-hs");
writePreview(sketch, noBars.overlay, "pattern-levels");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

function writePreview(chart, overlay, name) {
  const color = { neckline: "#FCD34D", target: "#22C55E", invalidation: "#F87171" };
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${chart.width}" height="${chart.height}" viewBox="0 0 ${chart.width} ${chart.height}">`);
  parts.push(`<rect width="100%" height="100%" fill="#10161F"/>`);
  for (const lv of chart.levels) {
    parts.push(`<line x1="${chart.plotLeft}" y1="${lv.y}" x2="${chart.plotRight}" y2="${lv.y}" stroke="${color[lv.key]}" stroke-width="1.25" stroke-dasharray="4 3"/>`);
  }
  for (const b of chart.boxes) {
    parts.push(`<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" fill="#8B5CF6" fill-opacity="0.16" stroke="#8B5CF6"/>`);
  }
  for (const cd of chart.candles) {
    const stroke = cd.up ? "#22C55E" : "#F87171";
    parts.push(`<line x1="${cd.x}" y1="${cd.wickTop}" x2="${cd.x}" y2="${cd.wickBot}" stroke="${stroke}" stroke-width="1"/>`);
    parts.push(`<rect x="${cd.x - chart.bodyWidth / 2}" y="${cd.bodyTop}" width="${chart.bodyWidth}" height="${Math.max(1, cd.bodyBot - cd.bodyTop)}" fill="${stroke}"/>`);
  }
  for (const line of chart.polylines) {
    const d = line.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
    parts.push(`<path d="${d}" fill="none" stroke="#4D9FFF" stroke-width="2" stroke-linecap="round"/>`);
  }
  for (const d of chart.dots) {
    parts.push(`<circle cx="${d.x}" cy="${d.y}" r="3.5" fill="#10161F" stroke="#4D9FFF" stroke-width="2"/>`);
  }
  for (const d of chart.dates) {
    parts.push(`<text x="${d.x}" y="${chart.height - 5}" fill="#708097" font-size="9" text-anchor="${d.anchor}" font-family="sans-serif">${d.label}</text>`);
  }
  parts.push(`</svg>`);
  const file = join("/tmp", `${name}.svg`);
  writeFileSync(file, parts.join("\n"));
  console.log("  svg  " + file + "  " + overlay.mode);
}
