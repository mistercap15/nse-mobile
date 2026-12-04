// Pure layout for the Live Board. No clock, no network, no theme — the screen
// paints whatever this returns, and the fixture tests lock the geometry.

export const FUNNEL_HEIGHT = 308;
export const FLOW_LINE_CAP = 64;
/** Visible threads in the left fan. Enough to read as the whole book, few enough to stay sharp. */
export const FAN_LINE_CAP = 72;
/** Streaks that actually animate. The rest of the fan is a static picture. */
export const PULSE_STREAK_CAP = 28;

/**
 * One clock cycle for the funnel streaks. Top-name speeds sit near 1.1–1.5,
 * so a pass lands between 10 and 14 seconds. That is a bit over 3× the old
 * 4 second clock, which the speed multiplier was finishing even sooner.
 */
export const FUNNEL_CLOCK_MS = 15_500;
export const FUNNEL_NAMED = 5;
export const BOARD_ROW_H = 108;
export const CANDLE_CHART_H = 220;

export interface FlowPath {
  s: string;
  p: (number | null)[];
  side: "bullish" | "bearish" | null;
  top20: boolean;
  choppy: boolean;
  strength: number | null;
}

export interface Pt {
  x: number;
  y: number;
}

export interface FunnelCard {
  key: string;
  symbol: string;
  side: "bullish" | "bearish";
  rank: number | null;
  x: number;
  y: number;
  w: number;
  h: number;
  more: boolean;
}

export interface FunnelCurve {
  key: string;
  side: "bullish" | "bearish";
  symbol: string;
  d: string;
  points: Pt[];
  /** A traveling dot. Only the leading curves, so the animation stays cheap. */
  dot: boolean;
}

export interface FunnelLine {
  key: string;
  symbol: string;
  /** Bullish green, bearish red, chop or flat grey. */
  tone: "up" | "down" | "flat";
  up: boolean;
  top: boolean;
  d: string;
  /** Samples along the left fan, start at the left edge and end at the node. */
  points: Pt[];
  /** Left fan, across the node, then out to that name's card. Set for the top 20. */
  flow: Pt[] | null;
  /** The moving streak. Null on grey chop lines. */
  pulse: FunnelPulse | null;
}

export interface FunnelPulse {
  d: string;
  length: number;
  /** 0–1, stable per symbol so neighbouring threads don't march together. */
  phase: number;
  /** Multiplier on the shared clock. Top-20 run faster. */
  speed: number;
}

export interface FunnelGeometry {
  width: number;
  height: number;
  label: string;
  pill: { x: number; y: number; w: number; h: number };
  bracket: { x: number; y1: number; y2: number };
  lines: FunnelLine[];
  curves: FunnelCurve[];
  cards: FunnelCard[];
}

export interface OhlcBar {
  t?: string;
  o: number;
  h: number;
  l: number;
  c: number;
}

export interface CandleMark {
  x: number;
  up: boolean;
  wickTop: number;
  wickBot: number;
  bodyTop: number;
  bodyBot: number;
}

export interface CandleLayout {
  width: number;
  height: number;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBot: number;
  bodyWidth: number;
  yAt: (price: number) => number;
  candles: CandleMark[];
  vwapY: number | null;
  highY: number | null;
  lowY: number | null;
  axis: { y: number; text: string }[];
  dates: { x: number; label: string; anchor: "start" | "middle" | "end" }[];
}

/** 5s while the cash market is open, otherwise a minute. */
export function pollIntervalMs(state: string | undefined): number {
  return state === "open" ? 5_000 : 60_000;
}

/** Paths are heavier than the ranked board, so they refresh a little slower. */
export function flowPollIntervalMs(state: string | undefined): number {
  return state === "open" ? 15_000 : 60_000;
}

export function marketLabel(state: string | undefined): { live: boolean; text: string } {
  if (state === "open") return { live: true, text: "Live" };
  if (state === "pre_open") return { live: false, text: "Pre-open" };
  return { live: false, text: "Market closed" };
}

export function formatAsof(asof: string | null | undefined): string {
  if (!asof) return "";
  const m = /T(\d{2}:\d{2})/.exec(asof);
  return m ? `${m[1]} IST` : "";
}

export function statusLine(board: {
  market_state?: string;
  mode?: string;
  asof?: string | null;
} | null | undefined): string {
  if (!board?.market_state && !board?.asof) return "";
  const label = marketLabel(board.market_state).text;
  const time = formatAsof(board.asof);
  const clock = time ? `${board.mode === "replay" ? "replay " : ""}${time}` : "";
  return [label, clock].filter(Boolean).join(" · ");
}

/** Bar fill for a strength score. 2.5 ATR-from-open reads as a full bar. */
export function strengthBarPct(strength: number | null | undefined, scale = 2.5): number {
  if (strength == null || !Number.isFinite(strength) || scale <= 0) return 0;
  return Math.max(4, Math.min(100, (Math.abs(strength) / scale) * 100));
}

export type OiTone = "up" | "down" | "flat";

export function oiTagTone(tag: string | null | undefined): OiTone {
  if (tag === "long buildup" || tag === "short covering") return "up";
  if (tag === "short buildup" || tag === "long unwinding") return "down";
  return "flat";
}

export function vwapBadge(pos: string | null | undefined): string | null {
  if (pos === "above") return "Above VWAP";
  if (pos === "below") return "Below VWAP";
  if (pos === "at") return "At VWAP";
  return null;
}

/**
 * Pixel offset a row should start at when its rank changes, so it can slide
 * into the new slot. Positive means the row was lower on screen.
 */
export function rankShifts(prev: string[], next: string[], rowH: number): Map<string, number> {
  const index = new Map(prev.map((s, i) => [s, i]));
  const out = new Map<string, number>();
  next.forEach((symbol, i) => {
    const from = index.get(symbol);
    if (from != null && from !== i) out.set(symbol, (from - i) * rowH);
  });
  return out;
}

/**
 * Changes only when a line would move or change colour. A price tick that
 * stays in the same strength bucket does not rebuild the fan.
 */
export function fanRankKey(series: FlowPath[]): string {
  let out = "";
  for (const s of series) {
    const bucket =
      s.choppy || s.strength == null || !Number.isFinite(s.strength) || Math.abs(s.strength) < 0.05
        ? "0"
        : s.strength > 0
          ? "+"
          : "-";
    out += `${s.s}${bucket}${s.top20 ? "T" : "."}`;
  }
  return out;
}

/** The top names on each side, capped so the overlay stays a small set of paths. */
export function planPulses(lines: FunnelLine[], cap = PULSE_STREAK_CAP): FunnelLine[] {
  const bulls = lines.filter((line) => line.top && line.tone === "up" && line.pulse);
  const bears = lines.filter((line) => line.top && line.tone === "down" && line.pulse);
  const half = Math.floor(cap / 2);
  return [...bulls.slice(0, half), ...bears.slice(0, cap - half)];
}

export function choppyFooter(count: number | null | undefined): string {
  const n = count ?? 0;
  return `${n} choppy ${n === 1 ? "name" : "names"} hidden`;
}

/**
 * Top-20 paths always win a slot. The rest of the cap is the strongest
 * non-chop names, then choppy paths, so a mid-range phone never strokes
 * all 218 lines.
 */
export function selectFlowSeries(series: FlowPath[], cap = FLOW_LINE_CAP): FlowPath[] {
  const limit = Math.max(0, cap);
  const top = series
    .filter((s) => s.top20)
    .sort((a, b) => Math.abs(b.strength ?? 0) - Math.abs(a.strength ?? 0));
  const picked = top.slice(0, limit);
  if (picked.length >= limit) return picked;
  const rest = series.filter((s) => !s.top20 && s.p.some((v) => typeof v === "number" && Number.isFinite(v)));
  rest.sort((a, b) => {
    if (a.choppy !== b.choppy) return a.choppy ? 1 : -1;
    return Math.abs(b.strength ?? 0) - Math.abs(a.strength ?? 0);
  });
  return picked.concat(rest.slice(0, limit - picked.length));
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function forwardFill(path: (number | null)[]): number[] {
  const out: number[] = [];
  let last: number | null = null;
  for (const v of path) {
    if (typeof v === "number" && Number.isFinite(v)) last = v;
    if (last != null) out.push(last);
  }
  return out;
}

function thin(values: number[], max: number): number[] {
  if (values.length <= max) return values;
  const out: number[] = [];
  const step = (values.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(values[Math.round(i * step)]);
  return out;
}

function pathFrom(pts: Pt[]): string {
  if (!pts.length) return "";
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) d += ` L${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
  return d;
}

function symbolPhase(symbol: string): number {
  let h = 2166136261;
  for (let i = 0; i < symbol.length; i++) {
    h ^= symbol.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

function polyLength(points: Pt[]): number {
  let n = 0;
  for (let i = 1; i < points.length; i++) {
    n += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return n;
}

function crisp(n: number, ratio: number): number {
  const r = ratio > 0 ? ratio : 1;
  return Math.round(n * r) / r;
}

/** Same route the ranked rows and the pick cards push. */
export function boardSymbolHref(symbol: string): string {
  return `/board/${encodeURIComponent(symbol.trim().toUpperCase())}`;
}

/** Full-screen skeleton only before the first payload. A refresh keeps the last board. */
export function shouldShowBoardLoader(hasData: boolean, isPending: boolean): boolean {
  return isPending && !hasData;
}

function cubic(t: number, p0: Pt, p1: Pt, p2: Pt, p3: Pt): Pt {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

function curveBetween(x0: number, y0: number, x1: number, y1: number): { d: string; points: Pt[] } {
  const p0 = { x: x0, y: y0 };
  const p3 = { x: x1, y: y1 };
  const p1 = { x: x0 + (x1 - x0) * 0.58, y: y0 };
  const p2 = { x: x0 + (x1 - x0) * 0.32, y: y1 };
  const steps = 16;
  const points: Pt[] = [];
  for (let i = 0; i <= steps; i++) points.push(cubic(i / steps, p0, p1, p2, p3));
  const d =
    `M${p0.x.toFixed(1)} ${p0.y.toFixed(1)} ` +
    `C${p1.x.toFixed(1)} ${p1.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}, ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`;
  return { d, points };
}

function fanTone(series: FlowPath): "up" | "down" | "flat" {
  if (series.choppy || series.strength == null || !Number.isFinite(series.strength)) return "flat";
  if (Math.abs(series.strength) < 0.05) return "flat";
  return series.strength > 0 ? "up" : "down";
}

/** Keep every top-20 name, then spread the spare slots evenly through the rest of the band. */
function takeBand(items: FlowPath[], cap: number): FlowPath[] {
  const sorted = items.slice().sort((a, b) => (b.strength ?? 0) - (a.strength ?? 0));
  if (sorted.length <= cap) return sorted;
  const top = sorted.filter((s) => s.top20);
  const rest = sorted.filter((s) => !s.top20);
  const room = Math.max(0, cap - top.length);
  const picked: FlowPath[] = [];
  if (room > 0 && rest.length) {
    for (let i = 0; i < room; i++) {
      const idx = Math.round(((i + 0.5) * rest.length) / room - 0.5);
      picked.push(rest[clamp(idx, 0, rest.length - 1)]);
    }
  }
  const seen = new Set<string>();
  const out: FlowPath[] = [];
  for (const series of room > 0 ? [...top, ...picked] : top.slice(0, cap)) {
    if (seen.has(series.s)) continue;
    seen.add(series.s);
    out.push(series);
  }
  return out.sort((a, b) => (b.strength ?? 0) - (a.strength ?? 0));
}

/**
 * One nested cubic per name. Starts are evenly spaced in strength order
 * (bulls, then greys, then bears) and every curve ends on the same node, so
 * the threads cannot cross.
 */
function buildFan(args: {
  series: FlowPath[];
  height: number;
  centerY: number;
  pixelRatio: number;
  x0: number;
  x1: number;
}): FunnelLine[] {
  const bulls = takeBand(args.series.filter((s) => fanTone(s) === "up"), 28);
  const greys = takeBand(args.series.filter((s) => fanTone(s) === "flat"), 16);
  const bears = takeBand(args.series.filter((s) => fanTone(s) === "down"), 28);
  const ordered = [...bulls, ...greys, ...bears];
  const n = ordered.length;
  const pad = 12;
  const y1 = crisp(args.centerY, args.pixelRatio);
  const x0 = crisp(args.x0, args.pixelRatio);
  const x1 = crisp(args.x1, args.pixelRatio);
  return ordered.map((series, i) => {
    const y0 = crisp(n === 1 ? args.centerY : pad + ((args.height - pad * 2) * i) / (n - 1), args.pixelRatio);
    const tone = fanTone(series);
    const built = curveBetween(x0, y0, x1, y1);
    return {
      key: series.s,
      symbol: series.s,
      tone,
      up: tone === "up",
      top: series.top20,
      d: built.d,
      points: built.points,
      flow: null,
      pulse: null,
    };
  });
}

function emptyFunnel(width: number): FunnelGeometry {
  return {
    width,
    height: FUNNEL_HEIGHT,
    label: "",
    pill: { x: 0, y: 0, w: 0, h: 0 },
    bracket: { x: 0, y1: 0, y2: 0 },
    lines: [],
    curves: [],
    cards: [],
  };
}

export function buildFunnel(args: {
  width: number;
  series: FlowPath[];
  universe: number;
  shortlist: number;
  bullish: string[];
  bearish: string[];
  /** Device pixel ratio. Coordinates snap to that grid so strokes stay sharp. */
  pixelRatio?: number;
}): FunnelGeometry {
  const width = args.width;
  const pixelRatio = args.pixelRatio ?? 1;
  if (width < 40) return emptyFunnel(width);
  const height = FUNNEL_HEIGHT;
  const centerY = height / 2;
  const cardW = clamp(Math.round(width * 0.27), 74, 108);
  const cardX = width - cardW - 4;
  const label = `${args.universe} → ${args.shortlist}`;
  const pillW = clamp(label.length * 6.6 + 14, 74, cardX - 36);
  const pillH = 22;
  const bracketX = clamp(Math.round(width * 0.34), 96, cardX - pillW - 28);
  const pill = {
    x: bracketX - pillW / 2,
    y: centerY - pillH / 2,
    w: pillW,
    h: pillH,
  };
  const lines = buildFan({
    series: args.series,
    height,
    centerY,
    pixelRatio,
    x0: 2,
    x1: pill.x + 2,
  });

  const curveStartX = pill.x + pill.w + 6;
  const cards: FunnelCard[] = [];
  const curves: FunnelCurve[] = [];

  const place = (side: "bullish" | "bearish", symbols: string[]) => {
    const named = symbols.slice(0, FUNNEL_NAMED);
    const extra = Math.max(0, symbols.length - named.length);
    const slots = named.length + (extra > 0 ? 1 : 0);
    if (!slots) return;
    const regionTop = side === "bullish" ? 8 : centerY + 16;
    const regionBot = side === "bullish" ? centerY - 16 : height - 8;
    const gap = 3;
    const h = Math.min(22, (regionBot - regionTop - gap * (slots - 1)) / slots);
    const y0 = regionTop;
    const slotCards: FunnelCard[] = named.map((symbol, i) => ({
      key: `${side}-${symbol}`,
      symbol,
      side,
      rank: i + 1,
      x: cardX,
      y: y0 + i * (h + gap),
      w: cardW,
      h,
      more: false,
    }));
    if (extra > 0) {
      slotCards.push({
        key: `${side}-more`,
        symbol: `+${extra}`,
        side,
        rank: null,
        x: cardX,
        y: y0 + named.length * (h + gap),
        w: cardW,
        h,
        more: true,
      });
    }
    cards.push(...slotCards);
    const yStart = centerY;
    slotCards.forEach((card, i) => {
      if (card.more) {
        symbols.slice(FUNNEL_NAMED).forEach((symbol, j, arr) => {
          const spread = card.h - 4;
          const y = card.y + 2 + (arr.length === 1 ? spread / 2 : (j / (arr.length - 1)) * spread);
          const built = curveBetween(curveStartX, yStart, card.x - 1, y);
          curves.push({ key: `${side}-${symbol}`, side, symbol, dot: false, ...built });
        });
        return;
      }
      const built = curveBetween(curveStartX, yStart, card.x - 1, card.y + card.h / 2);
      curves.push({ key: card.key, side, symbol: card.symbol, dot: i < 4, ...built });
    });
  };

  place("bullish", args.bullish);
  place("bearish", args.bearish);

  const rightBySymbol = new Map(curves.map((curve) => [curve.symbol, curve]));
  for (const line of lines) {
    if (line.tone === "flat") continue;
    let pts = line.points;
    if (line.top) {
      const right = rightBySymbol.get(line.symbol);
      const across: Pt[] = [
        { x: pill.x + pill.w * 0.35, y: centerY },
        { x: pill.x + pill.w * 0.7, y: centerY },
        { x: curveStartX, y: centerY },
      ];
      pts = right ? [...line.points, ...across, ...right.points] : [...line.points, ...across];
      line.flow = pts;
    }
    const phase = symbolPhase(line.symbol);
    line.pulse = {
      d: pathFrom(pts),
      length: Math.max(1, polyLength(pts)),
      phase,
      speed: (line.top ? 1.32 : 0.88) * (0.84 + (1 - phase) * 0.32),
    };
  }

  return {
    width,
    height,
    label,
    pill,
    bracket: { x: bracketX, y1: centerY - 26, y2: centerY + 26 },
    lines,
    curves,
    cards,
  };
}

export function sparklinePath(values: (number | null)[] | undefined, w: number, h: number): string {
  if (!values?.length) return "";
  const filled = forwardFill(values);
  if (filled.length < 2) return "";
  const samples = thin(filled, 24);
  const min = Math.min(...samples);
  const max = Math.max(...samples);
  const span = max - min || 1;
  const pts = samples.map((v, i) => ({
    x: (i / (samples.length - 1)) * w,
    y: h - 1 - ((v - min) / span) * (h - 2),
  }));
  return pathFrom(pts);
}

function priceText(n: number): string {
  const digits = Math.abs(n) >= 1000 ? 0 : Math.abs(n) >= 100 ? 1 : 2;
  return n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/**
 * Price window for one session. A wick that jumps more than three median
 * candle-ranges past the next extreme is clipped, so one opening spike does
 * not flatten the rest of the day. Extra prices (a zone, VWAP) join the
 * window only when they sit inside that same fence.
 */
export function candleScale(
  candles: { h: number; l: number }[],
  extra: number[] = [],
): { lo: number; hi: number } {
  const ranges = candles
    .map((cd) => cd.h - cd.l)
    .filter((n) => Number.isFinite(n) && n >= 0)
    .sort((a, b) => a - b);
  const median = ranges[Math.floor(ranges.length / 2)] || 1;
  const fence = Math.max(median * 3, Math.abs(candles[0]?.h ?? 1) * 0.002);
  const highs = candles.map((cd) => cd.h).filter((n) => Number.isFinite(n)).sort((a, b) => b - a);
  const lows = candles.map((cd) => cd.l).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!highs.length || !lows.length) return { lo: 0, hi: 1 };
  let hi = highs[0];
  let lo = lows[0];
  if (highs.length > 1 && highs[0] - highs[1] > fence) hi = highs[1];
  if (lows.length > 1 && lows[1] - lows[0] > fence) lo = lows[1];
  for (const price of extra) {
    if (!Number.isFinite(price)) continue;
    if (price > hi && price - hi <= fence) hi = price;
    if (price < lo && lo - price <= fence) lo = price;
  }
  if (!(hi > lo)) {
    hi = Math.max(hi, lo) + fence;
    lo = Math.min(hi, lo);
  }
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.004 || 1;
  return { lo: lo - pad, hi: hi + pad };
}

export function layoutIntradayCandles(
  candles: OhlcBar[],
  width: number,
  height: number,
  levels: { vwap?: number | null; high?: number | null; low?: number | null; extraPrices?: number[] },
): CandleLayout | null {
  if (width < 40 || !candles.length) return null;
  const plotLeft = 8;
  const plotRight = Math.max(plotLeft + 20, width - 96);
  const plotTop = 14;
  const plotBot = height - 22;
  const extra: number[] = [];
  if (levels.vwap != null && Number.isFinite(levels.vwap)) extra.push(levels.vwap);
  if (levels.high != null && Number.isFinite(levels.high)) extra.push(levels.high);
  if (levels.low != null && Number.isFinite(levels.low)) extra.push(levels.low);
  for (const price of levels.extraPrices ?? []) extra.push(price);
  const { lo, hi } = candleScale(candles, extra);
  const yOf = (price: number) => {
    const t = (price - lo) / (hi - lo);
    return plotBot - t * (plotBot - plotTop);
  };
  const clampY = (y: number) => Math.min(plotBot, Math.max(plotTop, y));
  const slot = (plotRight - plotLeft) / candles.length;
  const bodyWidth = clamp(slot * 0.62, 1.5, 8);
  const drawn: CandleMark[] = candles.map((cd, i) => {
    const up = cd.c >= cd.o;
    return {
      x: plotLeft + slot * (i + 0.5),
      up,
      wickTop: clampY(yOf(cd.h)),
      wickBot: clampY(yOf(cd.l)),
      bodyTop: clampY(yOf(Math.max(cd.o, cd.c))),
      bodyBot: clampY(yOf(Math.min(cd.o, cd.c))),
    };
  });
  const axis = [0, 1, 2, 3, 4].map((step) => {
    const price = hi - ((hi - lo) * step) / 4;
    return { y: yOf(price), text: priceText(price) };
  });
  const dates: CandleLayout["dates"] = [];
  if (candles[0]?.t) dates.push({ x: plotLeft, label: candles[0].t as string, anchor: "start" });
  const mid = candles[Math.floor(candles.length / 2)];
  if (mid?.t) dates.push({ x: (plotLeft + plotRight) / 2, label: mid.t, anchor: "middle" });
  const last = candles[candles.length - 1];
  if (last?.t) dates.push({ x: plotRight, label: last.t, anchor: "end" });
  return {
    width,
    height,
    plotLeft,
    plotRight,
    plotTop,
    plotBot,
    bodyWidth,
    yAt: yOf,
    candles: drawn,
    vwapY: levels.vwap != null && Number.isFinite(levels.vwap) ? yOf(levels.vwap) : null,
    highY: levels.high != null && Number.isFinite(levels.high) ? yOf(levels.high) : null,
    lowY: levels.low != null && Number.isFinite(levels.low) ? yOf(levels.low) : null,
    axis,
    dates,
  };
}
