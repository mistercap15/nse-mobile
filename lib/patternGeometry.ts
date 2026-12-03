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

export interface LaidTag {
  key: LevelLine["key"];
  /** Left edge of the price tag, in the right-hand scale. */
  x: number;
  /** Vertical centre, on the level line. */
  y: number;
  width: number;
  height: number;
  text: string;
}

export interface LaidChart {
  width: number;
  height: number;
  plotLeft: number;
  plotRight: number;
  bodyWidth: number;
  /** Horizontal grid lines across the plot, at the price ticks. */
  grid: { y: number }[];
  /** Price labels in the right scale that don't sit on a level tag. */
  axis: { y: number; text: string }[];
  candles: LaidCandle[];
  polylines: { x: number; y: number }[][];
  dots: { x: number; y: number }[];
  boxes: { x: number; y: number; width: number; height: number }[];
  levels: { key: LevelLine["key"]; y: number; price: number }[];
  tags: LaidTag[];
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
  "Head and shoulder pivots are not in the published snapshot: the scanner builds points.swings and then drops that array before publish. Only the neckline, target and stop are marked. Keeping swings (bar index, price, and H or L) would put the head and shoulders on the wicks.";

const PIVOTS =
  "Each pivot sits on the high or the low of its bar. Bottoms use the low, tops use the high.";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const CHART_HEIGHT = 360;
const PAD_L = 8;
const PAD_R = 68;
const PAD_T = 16;
const PAD_B = 26;
const TAG_H = 16;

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
  if (finite(hit.invalidation)) out.push({ key: "invalidation", label: "Stop", price: hit.invalidation });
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

function swingPoints(v: unknown): { index: number; price: number; kind: "H" | "L" }[] | null {
  if (!Array.isArray(v) || v.length < 3) return null;
  const out: { index: number; price: number; kind: "H" | "L" }[] = [];
  for (const row of v) {
    if (!Array.isArray(row) || row.length < 3) return null;
    const index = row[0];
    const price = row[1];
    const kind = String(row[2] ?? "").toUpperCase();
    if (!finite(index) || !finite(price) || index < 0) return null;
    if (kind !== "H" && kind !== "L") return null;
    out.push({ index, price, kind });
  }
  return out;
}

/**
 * Scanner index → candle index.
 *
 * Every anchor that names a date has to be in this series, and they all have
 * to imply the same shift. A missing date is not "close enough" — drawing on
 * a guessed bar is how a pivot ends up floating between candles.
 */
export function alignOffset(
  bars: PatternBar[],
  anchors: { index: number; date: string | null }[],
): number | null {
  const dated = anchors.filter((a) => a.date && finite(a.index));
  if (!dated.length) return null;
  const found: number[] = [];
  for (const a of dated) {
    const at = bars.findIndex((b) => b.date === a.date);
    if (at < 0) return null;
    found.push(at - a.index);
  }
  if (found.some((o) => o !== found[0])) return null;
  return found[0];
}

/** Bottoms and troughs sit on the low. Tops and rims sit on the high. */
function wick(bars: PatternBar[], index: number, extreme: "high" | "low"): number {
  return extreme === "high" ? bars[index].high : bars[index].low;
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
  if (bars[ai].date !== barDay(hit.start) || bars[bi].date !== barDay(hit.end)) return null;

  // W bottoms are lows and the neck is a high. M is the mirror.
  const bottoms: "high" | "low" = String(points.kind).toUpperCase() === "M" ? "high" : "low";
  const neckExtreme: "high" | "low" = bottoms === "low" ? "high" : "low";
  const line: PlotPoint[] = [
    { index: ai, price: wick(bars, ai, bottoms) },
    { index: bi, price: wick(bars, bi, bottoms) },
  ];
  if (finite(points.neck_i)) {
    const ni = place(bars, offset, points.neck_i);
    if (ni != null) line.splice(1, 0, { index: ni, price: wick(bars, ni, neckExtreme) });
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

  // The published neckline prices are not candle highs or lows. Drawing them
  // as a polyline leaves a line that doesn't touch a wick. Without swings,
  // the honest picture is the horizontal neckline, target and stop.
  if (!swings) {
    return { mode: "partial", polylines: [], boxes: [], focus: [], note: HS_PARTIAL };
  }

  const line: PlotPoint[] = [];
  for (const s of swings) {
    const at = place(bars, offset, s.index);
    if (at == null) continue;
    line.push({ index: at, price: wick(bars, at, s.kind === "H" ? "high" : "low") });
  }
  if (line.length < 3) return { mode: "partial", polylines: [], boxes: [], focus: [], note: HS_PARTIAL };
  line.sort((p, q) => p.index - q.index);
  return { mode: "pivots", polylines: [line], boxes: [], focus: pointsOf(line), note: PIVOTS };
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

  const cups: { index: number; extreme: "high" | "low" }[] = [
    { index: left[0], extreme: "high" },
    { index: low[0], extreme: "low" },
    { index: right[0], extreme: "high" },
  ];
  const line: PlotPoint[] = [];
  for (const p of cups) {
    const at = place(bars, offset, p.index);
    if (at == null) return null;
    line.push({ index: at, price: wick(bars, at, p.extreme) });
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
      line.push({ index: at, price: wick(bars, at, "low") });
    }
  }

  line.sort((p, q) => p.index - q.index);
  return { mode: "pivots", polylines: [line], boxes: [], focus: pointsOf(line), note: PIVOTS };
}

/** About two to six months of daily bars, always ending on the last candle. */
export const WINDOW_MIN = 60;
export const WINDOW_MAX = 120;
const WINDOW_LEAD = 10;

export function chartWindow(barCount: number, focus: number[]): { from: number; to: number } {
  if (barCount <= 0) return { from: 0, to: 0 };
  const to = barCount - 1;
  const pivots = focus.filter((n) => n >= 0 && n < barCount);
  const first = pivots.length ? Math.min(...pivots) : null;
  let from = first != null ? Math.max(0, first - WINDOW_LEAD) : Math.max(0, to - (WINDOW_MIN - 1));
  if (to - from + 1 < WINDOW_MIN) from = Math.max(0, to - (WINDOW_MIN - 1));
  if (to - from + 1 > WINDOW_MAX) from = to - (WINDOW_MAX - 1);
  // A pivot that still fits in the last 120 sessions stays on screen.
  if (first != null && first < from && to - first <= WINDOW_MAX - 1) {
    from = Math.max(0, first - WINDOW_LEAD);
    if (to - from + 1 > WINDOW_MAX) from = to - (WINDOW_MAX - 1);
  }
  return { from, to };
}

function yAt(price: number, min: number, max: number, height: number): number {
  const span = max - min || 1;
  const inner = height - PAD_T - PAD_B;
  return PAD_T + (1 - (price - min) / span) * inner;
}

/** Indian grouping, trimmed so a price tag fits the right scale. */
export function formatChartPrice(n: number): string {
  const digits = Math.abs(n) >= 1000 ? 1 : 2;
  const neg = n < 0;
  const [intRaw, frac] = Math.abs(n).toFixed(digits).split(".");
  let head = intRaw;
  if (head.length > 3) {
    const tail3 = head.slice(-3);
    let lead = head.slice(0, -3);
    lead = lead.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    head = `${lead},${tail3}`;
  }
  return `${neg ? "-" : ""}${head}${frac != null ? `.${frac}` : ""}`;
}

function tickStep(span: number): number {
  if (!(span > 0)) return 1;
  const rough = span / 5;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const n = rough / pow;
  const nice = n >= 7 ? 10 : n >= 3 ? 5 : n >= 1.5 ? 2 : 1;
  return nice * pow;
}

function tagWidth(text: string): number {
  return Math.ceil(text.length * 5.7 + 12);
}

function scaleChrome(
  levels: LevelLine[],
  min: number,
  max: number,
  width: number,
  height: number,
): Pick<LaidChart, "grid" | "axis" | "levels" | "tags"> {
  const plotRight = width - PAD_R;
  const laid = levels.map((lv) => ({
    key: lv.key,
    y: yAt(lv.price, min, max, height),
    price: lv.price,
  }));
  const tags: LaidTag[] = laid.map((lv) => {
    const text = formatChartPrice(lv.price);
    const w = tagWidth(text);
    return { key: lv.key, x: plotRight + 6, y: lv.y, width: w, height: TAG_H, text };
  });
  // Nudge tags that would paint on top of each other.
  const ordered = [...tags].sort((a, b) => a.y - b.y);
  for (let i = 1; i < ordered.length; i++) {
    const prev = ordered[i - 1];
    if (ordered[i].y - prev.y < TAG_H + 2) ordered[i].y = prev.y + TAG_H + 2;
  }

  const step = tickStep(max - min);
  const grid: { y: number }[] = [];
  const axis: { y: number; text: string }[] = [];
  const start = Math.ceil(min / step) * step;
  for (let price = start; price <= max + step * 0.001; price += step) {
    const y = yAt(price, min, max, height);
    if (y < PAD_T - 1 || y > height - PAD_B + 1) continue;
    grid.push({ y });
    if (tags.some((t) => Math.abs(t.y - y) < TAG_H)) continue;
    axis.push({ y, text: formatChartPrice(price) });
  }
  return { grid, axis, levels: laid, tags };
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
  const pad = (max - min) * 0.06 || Math.abs(max) * 0.02 || 1;
  min -= pad;
  max += pad;

  const plotRight = width - PAD_R;
  const inner = Math.max(1, plotRight - PAD_L);
  const slot = inner / Math.max(1, win.to - win.from + 1);
  const xLeft = (index: number) => PAD_L + (index - win.from) * slot;
  const xCenter = (index: number) => xLeft(index) + slot / 2;
  // Eighty percent of the slot, capped at 9px. A 60-bar window on a phone
  // is about 4px wide — enough to see the body — and neighbours still have a gap.
  const bodyWidth = Math.min(9, slot * 0.8);

  const candles: LaidCandle[] = slice.map((b, i) => {
    const index = win.from + i;
    const x = xCenter(index);
    const openY = yAt(b.open, min, max, height);
    const closeY = yAt(b.close, min, max, height);
    const top = Math.min(openY, closeY);
    return {
      x,
      wickTop: yAt(b.high, min, max, height),
      wickBot: yAt(b.low, min, max, height),
      bodyTop: top,
      bodyBot: Math.max(openY, closeY, top + 1),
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

  const chrome = scaleChrome(overlay.levels, min, max, width, height);

  const marks = [win.from, win.to];
  const span = win.to - win.from;
  if (span >= 12) {
    marks.splice(1, 0, win.from + Math.round(span / 3), win.from + Math.round((2 * span) / 3));
  }
  const dates: LaidChart["dates"] = [];
  let lastX = -Infinity;
  marks.forEach((index, i) => {
    const last = i === marks.length - 1;
    const x = last ? plotRight : i === 0 ? PAD_L : xCenter(index);
    if (!last && x - lastX < 48) return;
    dates.push({
      x,
      label: formatChartDay(bars[index].date),
      anchor: i === 0 ? "start" : last ? "end" : "middle",
    });
    lastX = x;
  });

  return {
    width,
    height,
    plotLeft: PAD_L,
    plotRight,
    bodyWidth,
    candles,
    polylines,
    dots,
    boxes,
    dates,
    sketch: false,
    ...chrome,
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
    dates: [],
    sketch: true,
    ...scaleChrome(levels, min, max, width, height),
  };
}

export interface ChartPalette {
  background: string;
  grid: string;
  axis: string;
  up: string;
  down: string;
  pattern: string;
  neckline: string;
  target: string;
  stop: string;
  tagText: string;
  box: string;
}

/** Dark theme tokens, so a headless render matches the app. */
export const DARK_CHART: ChartPalette = {
  background: "#070B12",
  grid: "rgba(255,255,255,0.07)",
  axis: "#708097",
  up: "#22C55E",
  down: "#F87171",
  pattern: "#4D9FFF",
  neckline: "#FCD34D",
  target: "#22C55E",
  stop: "#F87171",
  tagText: "#0B1220",
  box: "#8B5CF6",
};

function levelStroke(palette: ChartPalette, key: LevelLine["key"]): string {
  if (key === "target") return palette.target;
  if (key === "invalidation") return palette.stop;
  return palette.neckline;
}

function xml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** The same picture PatternChart paints, as SVG. Headless previews use this. */
export function renderPatternChartSvg(chart: LaidChart, palette: ChartPalette = DARK_CHART): string {
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${chart.width}" height="${chart.height}" viewBox="0 0 ${chart.width} ${chart.height}">`,
  );
  parts.push(`<rect width="100%" height="100%" fill="${palette.background}"/>`);
  for (const g of chart.grid) {
    parts.push(
      `<line x1="${chart.plotLeft}" y1="${g.y}" x2="${chart.plotRight}" y2="${g.y}" stroke="${palette.grid}" stroke-width="1"/>`,
    );
  }
  for (const b of chart.boxes) {
    parts.push(
      `<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" fill="${palette.box}" fill-opacity="0.14" stroke="${palette.box}" stroke-width="1"/>`,
    );
  }
  for (const cd of chart.candles) {
    const color = cd.up ? palette.up : palette.down;
    const h = Math.max(1, cd.bodyBot - cd.bodyTop);
    parts.push(
      `<line x1="${cd.x}" y1="${cd.wickTop}" x2="${cd.x}" y2="${cd.wickBot}" stroke="${color}" stroke-width="1"/>`,
    );
    parts.push(
      `<rect x="${cd.x - chart.bodyWidth / 2}" y="${cd.bodyTop}" width="${chart.bodyWidth}" height="${h}" fill="${color}"/>`,
    );
  }
  for (const lv of chart.levels) {
    parts.push(
      `<line x1="${chart.plotLeft}" y1="${lv.y}" x2="${chart.plotRight}" y2="${lv.y}" stroke="${levelStroke(palette, lv.key)}" stroke-width="1.25" stroke-dasharray="5 4"/>`,
    );
  }
  for (const line of chart.polylines) {
    const d = line.map((pt, i) => `${i ? "L" : "M"}${pt.x.toFixed(2)},${pt.y.toFixed(2)}`).join(" ");
    parts.push(
      `<path d="${d}" fill="none" stroke="${palette.pattern}" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"/>`,
    );
  }
  for (const d of chart.dots) {
    parts.push(
      `<circle cx="${d.x}" cy="${d.y}" r="3.2" fill="${palette.background}" stroke="${palette.pattern}" stroke-width="1.75"/>`,
    );
  }
  for (const a of chart.axis) {
    parts.push(
      `<text x="${chart.plotRight + 6}" y="${a.y + 3}" fill="${palette.axis}" font-size="10" font-family="ui-sans-serif, sans-serif">${xml(a.text)}</text>`,
    );
  }
  for (const t of chart.tags) {
    const color = levelStroke(palette, t.key);
    parts.push(
      `<rect x="${t.x}" y="${t.y - t.height / 2}" width="${t.width}" height="${t.height}" rx="3" fill="${color}"/>`,
    );
    parts.push(
      `<text x="${t.x + t.width / 2}" y="${t.y + 3.5}" fill="${palette.tagText}" font-size="10" font-weight="700" text-anchor="middle" font-family="ui-sans-serif, sans-serif">${xml(t.text)}</text>`,
    );
  }
  for (const d of chart.dates) {
    parts.push(
      `<text x="${d.x}" y="${chart.height - 8}" fill="${palette.axis}" font-size="10" text-anchor="${d.anchor}" font-family="ui-sans-serif, sans-serif">${xml(d.label)}</text>`,
    );
  }
  parts.push("</svg>");
  return parts.join("");
}
