// Turn a /api/patterns hit into something a chart can draw.
//
// The scanner (NSE-Dashboard scripts/patterns/scan_patterns.py) publishes
// pivot *indexes* into its own window — the last 252 sessions plus 40 warmup
// bars — plus a price. It does not publish a date per pivot. `start` and `end`
// on the hit are the dates of two of those indexes, and `asof` is the last bar.
// Head-and-shoulders swings are built and then deleted (`points.swings`) before
// publish, so a live HS hit can only draw its neckline.
//
// TradingView's public chart URL cannot take any of this. The in-app chart is
// the place the lines exist.

export interface PatternBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface PatternChartHit {
  pattern: string;
  direction: string;
  stage: string;
  neckline: number | null;
  target: number | null;
  invalidation: number | null;
  last_close: number | null;
  start: string | null;
  end: string | null;
  breakout_date?: string | null;
  points?: unknown;
}

export interface LevelLine {
  key: "neckline" | "target" | "invalidation";
  label: string;
  price: number;
}

export interface PlotPoint {
  index: number;
  price: number;
}

export interface PlotBox {
  from: number;
  to: number;
  high: number;
  low: number;
}

export type OverlayMode = "pivots" | "partial" | "levels";

export interface PatternOverlay {
  mode: OverlayMode;
  levels: LevelLine[];
  /** Pattern lines in candle-index space (after alignment). */
  polylines: PlotPoint[][];
  boxes: PlotBox[];
  /** Indexes the visible window must include. */
  focus: number[];
  note: string;
}

export interface LaidCandle {
  x: number;
  wickTop: number;
  wickBot: number;
  bodyTop: number;
  bodyBot: number;
  up: boolean;
}

export interface LaidChart {
  width: number;
  height: number;
  plotLeft: number;
  plotRight: number;
  bodyWidth: number;
  candles: LaidCandle[];
  polylines: { x: number; y: number }[][];
  dots: { x: number; y: number }[];
  boxes: { x: number; y: number; width: number; height: number }[];
  levels: { key: LevelLine["key"]; y: number; price: number }[];
  dates: { x: number; label: string; anchor: "start" | "middle" | "end" }[];
  /** Set when there are no candles and the picture is the price ladder. */
  sketch: boolean;
}

const NO_BARS =
  "Daily candles didn't load, so this is the price ladder only — neckline, target and invalidation. The pattern shape needs those candles plus the pivot points.";

const NO_POINTS =
  "This hit has no pivot coordinates. Neckline, target and invalidation are marked as price lines. To draw the pattern, the snapshot needs points with a price and either a date or a bar index tied to one of the dates it already sends (start, end, or asof).";

const NO_ALIGN =
  "These pivots are bar indexes into the scanner's own window (about the last 292 sessions), not dates, and they didn't line up with the daily candles loaded here. Only the neckline, target and invalidation are marked. A YYYY-MM-DD on each pivot would make the lineup exact.";

const HS_PARTIAL =
  "The neckline is drawn. Head and shoulder pivots are not in the published snapshot: the scanner builds points.swings and then drops that array before publish. Keeping swings (bar index, price, and H or L), or sending each pivot as a date and a price, is what would put the head and shoulders on the chart.";

const PIVOTS =
  "Pattern marks use the scanner's pivot prices, lined up to these daily candles by the dates on the hit.";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const CHART_HEIGHT = 268;
const PAD_L = 8;
const PAD_R = 8;
const PAD_T = 12;
const PAD_B = 22;

function finite(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

export function barDay(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(iso.trim());
  return m ? m[1] : null;
}

export function formatChartDay(iso: string): string {
  const day = barDay(iso);
  if (!day) return iso;
  const month = MONTHS[Number(day.slice(5, 7)) - 1];
  if (!month) return day;
  return `${Number(day.slice(8, 10))} ${month}`;
}

export function normalizeBars(bars: PatternBar[]): PatternBar[] {
  const out: PatternBar[] = [];
  for (const b of bars) {
    const date = barDay(b.date);
    if (!date) continue;
    if (![b.open, b.high, b.low, b.close].every(finite)) continue;
    out.push({ date, open: b.open, high: b.high, low: b.low, close: b.close });
  }
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return out;
}

function levelsFrom(hit: PatternChartHit): LevelLine[] {
  const out: LevelLine[] = [];
  if (finite(hit.neckline)) out.push({ key: "neckline", label: "Neckline", price: hit.neckline });
  if (finite(hit.target)) out.push({ key: "target", label: "Target", price: hit.target });
  if (finite(hit.invalidation)) out.push({ key: "invalidation", label: "Invalidation", price: hit.invalidation });
  return out;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  return v as Record<string, unknown>;
}

/** `[index, price]` as the scanner emits it. */
function pair(v: unknown): [number, number] | null {
  if (!Array.isArray(v) || v.length < 2) return null;
  const index = v[0];
  const price = v[1];
  if (!finite(index) || !finite(price) || index < 0) return null;
  return [index, price];
}

function numList(v: unknown): number[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const out: number[] = [];
  for (const x of v) {
    if (!finite(x)) return null;
    out.push(x);
  }
  return out;
}

function swingPoints(v: unknown): { index: number; price: number }[] | null {
  if (!Array.isArray(v) || v.length < 3) return null;
  const out: { index: number; price: number }[] = [];
  for (const row of v) {
    const p = pair(row);
    if (!p) return null;
    out.push({ index: p[0], price: p[1] });
  }
  return out;
}

/**
 * Scanner index → candle index. Every anchor we can actually find must agree.
 * One dated pivot is enough; two that disagree means the series isn't the one
 * the scanner indexed, and the drawing is refused.
 */
export function alignOffset(
  bars: PatternBar[],
  anchors: { index: number; date: string | null }[],
): number | null {
  const found: number[] = [];
  for (const a of anchors) {
    if (!a.date || !finite(a.index)) continue;
    const at = bars.findIndex((b) => b.date === a.date);
    if (at < 0) continue;
    found.push(at - a.index);
  }
  if (!found.length) return null;
  if (found.some((o) => o !== found[0])) return null;
  return found[0];
}

function place(bars: PatternBar[], offset: number, index: number): number | null {
  if (!finite(index) || !finite(offset)) return null;
  const at = Math.round(index + offset);
  if (at < 0 || at >= bars.length) return null;
  return at;
}

function empty(levels: LevelLine[], note: string): PatternOverlay {
  return { mode: "levels", levels, polylines: [], boxes: [], focus: [], note };
}

function pointsOf(line: PlotPoint[]): number[] {
  return line.map((p) => p.index);
}

export function buildPatternOverlay(
  hit: PatternChartHit,
  rawBars: PatternBar[],
  asof?: string | null,
): { bars: PatternBar[]; overlay: PatternOverlay } {
  const bars = normalizeBars(rawBars);
  const levels = levelsFrom(hit);
  if (bars.length < 2) return { bars, overlay: empty(levels, NO_BARS) };

  const points = asRecord(hit.points);
  if (!points) return { bars, overlay: empty(levels, NO_POINTS) };

  const kind = typeof points.kind === "string" ? points.kind.toUpperCase() : "";
  const drawn = drawKind(kind, points, hit, bars, asof ?? null);
  if (!drawn) return { bars, overlay: empty(levels, NO_ALIGN) };

  return {
    bars,
    overlay: {
      mode: drawn.mode,
      levels,
      polylines: drawn.polylines,
      boxes: drawn.boxes,
      focus: drawn.focus,
      note: drawn.note,
    },
  };
}

interface Drawn {
  mode: OverlayMode;
  polylines: PlotPoint[][];
  boxes: PlotBox[];
  focus: number[];
  note: string;
}

function drawKind(
  kind: string,
  points: Record<string, unknown>,
  hit: PatternChartHit,
  bars: PatternBar[],
  asof: string | null,
): Drawn | null {
  if (kind === "W" || kind === "M") return drawDouble(points, hit, bars);
  if (kind === "HS" || kind === "IHS") return drawHeadShoulders(points, hit, bars, asof);
  if (kind === "FLAG") return drawFlag(points, hit, bars);
  if (kind === "CUP") return drawCup(points, hit, bars);
  return null;
}

function drawDouble(points: Record<string, unknown>, hit: PatternChartHit, bars: PatternBar[]): Drawn | null {
  const a = pair(points.a);
  const b = pair(points.b);
  if (!a || !b) return null;
  const offset = alignOffset(bars, [
    { index: a[0], date: barDay(hit.start) },
    { index: b[0], date: barDay(hit.end) },
  ]);
  if (offset == null) return null;
  const ai = place(bars, offset, a[0]);
  const bi = place(bars, offset, b[0]);
  if (ai == null || bi == null) return null;

  const neckIndex = finite(points.neck_i) ? points.neck_i : null;
  const neckPrice = finite(points.neck) ? points.neck : finite(hit.neckline) ? hit.neckline : null;
  const line: PlotPoint[] = [
    { index: ai, price: a[1] },
    { index: bi, price: b[1] },
  ];
  if (neckIndex != null && neckPrice != null) {
    const ni = place(bars, offset, neckIndex);
    if (ni != null) line.splice(1, 0, { index: ni, price: neckPrice });
  }
  line.sort((p, q) => p.index - q.index);
  return {
    mode: "pivots",
    polylines: [line],
    boxes: [],
    focus: pointsOf(line),
    note: PIVOTS,
  };
}

function drawHeadShoulders(
  points: Record<string, unknown>,
  hit: PatternChartHit,
  bars: PatternBar[],
  asof: string | null,
): Drawn | null {
  const swings = swingPoints(points.swings);
  const neckI = numList(points.neck_i);
  const neckPx = numList(points.neck);
  const anchors: { index: number; date: string | null }[] = [];
  if (swings && swings.length) {
    anchors.push({ index: swings[0].index, date: barDay(hit.start) });
    anchors.push({ index: swings[swings.length - 1].index, date: barDay(hit.end) });
  }
  if (neckI && neckI.length) {
    anchors.push({ index: neckI[neckI.length - 1], date: barDay(asof) });
  }
  const offset = alignOffset(bars, anchors);
  if (offset == null) return null;

  const polylines: PlotPoint[][] = [];
  const focus: number[] = [];

  if (neckI && neckPx && neckI.length === neckPx.length && neckI.length >= 2) {
    const neck: PlotPoint[] = [];
    for (let i = 0; i < neckI.length; i++) {
      const at = place(bars, offset, neckI[i]);
      if (at == null) continue;
      neck.push({ index: at, price: neckPx[i] });
    }
    if (neck.length >= 2) {
      neck.sort((p, q) => p.index - q.index);
      polylines.push(neck);
      focus.push(...pointsOf(neck));
    }
  }

  if (swings) {
    const line: PlotPoint[] = [];
    for (const s of swings) {
      const at = place(bars, offset, s.index);
      if (at == null) continue;
      line.push({ index: at, price: s.price });
    }
    if (line.length >= 3) {
      line.sort((p, q) => p.index - q.index);
      polylines.unshift(line);
      focus.push(...pointsOf(line));
      return { mode: "pivots", polylines, boxes: [], focus, note: PIVOTS };
    }
  }

  if (!polylines.length) return null;
  return { mode: "partial", polylines, boxes: [], focus, note: HS_PARTIAL };
}

function drawFlag(points: Record<string, unknown>, hit: PatternChartHit, bars: PatternBar[]): Drawn | null {
  const pole = pair(points.pole);
  const box = numList(points.box);
  if (!pole) return null;
  const offset = alignOffset(bars, [{ index: pole[0], date: barDay(hit.start) }]);
  if (offset == null) return null;

  const polylines: PlotPoint[][] = [];
  const boxes: PlotBox[] = [];
  const focus: number[] = [];
  const start = place(bars, offset, pole[0]);
  const end = place(bars, offset, pole[1]);
  if (start != null && end != null) {
    const bull = String(points.dir ?? hit.direction).toLowerCase() !== "short";
    polylines.push([
      { index: start, price: bull ? bars[start].low : bars[start].high },
      { index: end, price: bull ? bars[end].high : bars[end].low },
    ]);
    focus.push(start, end);
  }

  if (box && box.length >= 4) {
    const from = place(bars, offset, box[0]);
    const to = place(bars, offset, box[1]);
    if (from != null && to != null && finite(box[2]) && finite(box[3])) {
      boxes.push({
        from: Math.min(from, to),
        to: Math.max(from, to),
        high: Math.max(box[2], box[3]),
        low: Math.min(box[2], box[3]),
      });
      focus.push(from, to);
    }
  }

  if (!polylines.length && !boxes.length) return null;
  return { mode: polylines.length && boxes.length ? "pivots" : "partial", polylines, boxes, focus, note: PIVOTS };
}

function drawCup(points: Record<string, unknown>, hit: PatternChartHit, bars: PatternBar[]): Drawn | null {
  const left = pair(points.left);
  const right = pair(points.right);
  const low = pair(points.low);
  const handle = numList(points.handle);
  if (!left || !right || !low) return null;
  const anchors: { index: number; date: string | null }[] = [
    { index: left[0], date: barDay(hit.start) },
  ];
  if (handle && handle.length >= 2) anchors.push({ index: handle[1], date: barDay(hit.end) });
  const offset = alignOffset(bars, anchors);
  if (offset == null) return null;

  const line: PlotPoint[] = [];
  for (const p of [left, low, right]) {
    const at = place(bars, offset, p[0]);
    if (at == null) return null;
    line.push({ index: at, price: p[1] });
  }

  if (handle && handle.length >= 3) {
    const from = place(bars, offset, handle[0]);
    const to = place(bars, offset, handle[1]);
    if (from != null && to != null) {
      let at = from;
      let best = Infinity;
      const lo = Math.min(from, to);
      const hi = Math.max(from, to);
      for (let i = lo; i <= hi; i++) {
        if (bars[i].low < best) {
          best = bars[i].low;
          at = i;
        }
      }
      line.push({ index: at, price: handle[2] });
    }
  }

  line.sort((p, q) => p.index - q.index);
  return { mode: "pivots", polylines: [line], boxes: [], focus: pointsOf(line), note: PIVOTS };
}

export function chartWindow(barCount: number, focus: number[]): { from: number; to: number } {
  if (barCount <= 0) return { from: 0, to: 0 };
  const to = barCount - 1;
  if (!focus.length) return { from: Math.max(0, to - 119), to };
  const min = Math.min(...focus);
  return { from: Math.max(0, min - 8), to };
}

function yAt(price: number, min: number, max: number, height: number): number {
  const span = max - min || 1;
  const inner = height - PAD_T - PAD_B;
  return PAD_T + (1 - (price - min) / span) * inner;
}

export function layoutPatternChart(
  overlay: PatternOverlay,
  bars: PatternBar[],
  width: number,
  height = CHART_HEIGHT,
): LaidChart {
  if (bars.length < 2) return layoutLevelSketch(overlay.levels, width, height);

  const win = chartWindow(bars.length, overlay.focus);
  const slice = bars.slice(win.from, win.to + 1);
  const prices: number[] = [];
  for (const b of slice) prices.push(b.high, b.low);
  for (const lv of overlay.levels) prices.push(lv.price);
  for (const line of overlay.polylines) {
    for (const p of line) {
      if (p.index >= win.from && p.index <= win.to) prices.push(p.price);
    }
  }
  for (const box of overlay.boxes) prices.push(box.high, box.low);
  let min = Math.min(...prices);
  let max = Math.max(...prices);
  const pad = (max - min) * 0.08 || Math.abs(max) * 0.02 || 1;
  min -= pad;
  max += pad;

  const inner = Math.max(1, width - PAD_L - PAD_R);
  const slot = inner / (win.to - win.from + 1);
  const xLeft = (index: number) => PAD_L + (index - win.from) * slot;
  const xCenter = (index: number) => xLeft(index) + slot / 2;

  const bodyWidth = Math.min(8, Math.max(0.6, slot * 0.62));
  const candles: LaidCandle[] = slice.map((b, i) => {
    const index = win.from + i;
    const x = xCenter(index);
    const openY = yAt(b.open, min, max, height);
    const closeY = yAt(b.close, min, max, height);
    return {
      x,
      wickTop: yAt(b.high, min, max, height),
      wickBot: yAt(b.low, min, max, height),
      bodyTop: Math.min(openY, closeY),
      bodyBot: Math.max(openY, closeY, Math.min(openY, closeY) + 1),
      up: b.close >= b.open,
    };
  });

  const polylines = overlay.polylines
    .map((line) =>
      line
        .filter((p) => p.index >= win.from && p.index <= win.to)
        .map((p) => ({ x: xCenter(p.index), y: yAt(p.price, min, max, height) })),
    )
    .filter((line) => line.length >= 2);

  const dots = polylines.flat();

  const boxes = overlay.boxes
    .filter((b) => b.to >= win.from && b.from <= win.to)
    .map((b) => {
      const from = Math.max(b.from, win.from);
      const to = Math.min(b.to, win.to);
      const y = yAt(b.high, min, max, height);
      const bot = yAt(b.low, min, max, height);
      return { x: xLeft(from), y, width: Math.max(1, xLeft(to) + slot - xLeft(from)), height: Math.max(1, bot - y) };
    });

  const levels = overlay.levels.map((lv) => ({
    key: lv.key,
    y: yAt(lv.price, min, max, height),
    price: lv.price,
  }));

  const dates: LaidChart["dates"] = [
    { x: PAD_L, label: formatChartDay(bars[win.from].date), anchor: "start" },
  ];
  const lastX = width - PAD_R;
  if (lastX - PAD_L >= 52) {
    dates.push({ x: lastX, label: formatChartDay(bars[win.to].date), anchor: "end" });
  }
  if (overlay.focus.length) {
    const midIndex = Math.min(...overlay.focus);
    const midX = xCenter(midIndex);
    const right = dates.length > 1 ? dates[dates.length - 1].x : Infinity;
    if (midX - dates[0].x >= 56 && right - midX >= 56) {
      dates.splice(1, 0, { x: midX, label: formatChartDay(bars[midIndex].date), anchor: "middle" });
    }
  }

  return {
    width,
    height,
    plotLeft: PAD_L,
    plotRight: width - PAD_R,
    bodyWidth,
    candles,
    polylines,
    dots,
    boxes,
    levels,
    dates,
    sketch: false,
  };
}

function layoutLevelSketch(levels: LevelLine[], width: number, height: number): LaidChart {
  const prices = levels.map((lv) => lv.price);
  let min = prices.length ? Math.min(...prices) : 0;
  let max = prices.length ? Math.max(...prices) : 1;
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.18 || 1;
  min -= pad;
  max += pad;
  return {
    width,
    height,
    plotLeft: PAD_L,
    plotRight: width - PAD_R,
    bodyWidth: 3,
    candles: [],
    polylines: [],
    dots: [],
    boxes: [],
    levels: levels.map((lv) => ({ key: lv.key, y: yAt(lv.price, min, max, height), price: lv.price })),
    dates: [],
    sketch: true,
  };
}
