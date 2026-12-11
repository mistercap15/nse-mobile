// Pure shaping for the Today screen. No clock reads beyond the timestamp the
// caller passes, no network, no theme — the screen paints whatever this returns.

const OPEN_MIN = 9 * 60 + 15;
const CLOSE_MIN = 15 * 60 + 30;

const ACTION_RANK = ["ENTER", "IN_TRADE", "CONFIRMING", "WATCH", "WAIT", "AVOID"];
const CLOSED_SETUP = new Set(["stopped", "target_hit", "invalidated"]);

export interface IstClock {
  year: number;
  month: number;
  day: number;
  /** "Mon" … "Sun", from the Asia/Kolkata calendar. */
  weekday: string;
  /** Minutes since midnight in IST. */
  minutes: number;
  /** YYYY-MM-DD in IST. */
  ymd: string;
}

export interface BoardSessionHint {
  market_state?: string | null;
  mode?: string | null;
}

export interface TodayAction {
  symbol: string;
  state: string;
  reason: string;
  side: string;
}

export interface TodaySetup {
  id: string;
  symbol: string;
  status: string;
  status_label: string;
  zone_type: string;
  in_zone: boolean;
  approaching?: boolean;
  dist_atr?: number | null;
  score?: number | null;
}

export interface PulseLabel {
  value: string;
  label: string;
}

/** Asia/Kolkata wall clock for `now`. Hour "24" from some Intl builds is midnight. */
export function istClock(now = Date.now()): IstClock {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  let hour = Number(get("hour"));
  const minute = Number(get("minute"));
  if (hour === 24) hour = 0;
  const weekday = get("weekday").replace(/\.$/, "");
  return {
    year,
    month,
    day,
    weekday,
    minutes: hour * 60 + minute,
    ymd: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
  };
}

function ymdFrom(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  return match ? match[1] : null;
}

/**
 * Dates the rankings calendar already marks as a market holiday. Anything that
 * is not explicitly a holiday is left alone — a festival that is still a
 * trading day must not close the screen.
 */
export function holidayDates(events: readonly Record<string, unknown>[] | null | undefined): string[] {
  if (!events?.length) return [];
  const out: string[] = [];
  for (const event of events) {
    const bits = ["title", "name", "type", "kind", "label", "event"]
      .map((key) => (typeof event[key] === "string" ? (event[key] as string) : ""))
      .join(" ");
    const flagged =
      event.holiday === true ||
      event.isHoliday === true ||
      /holiday|market closed|trading holiday/i.test(bits);
    if (!flagged) continue;
    const ymd = ymdFrom(event.date ?? event.on ?? event.day);
    if (ymd && !out.includes(ymd)) out.push(ymd);
  }
  return out;
}

/** Weekday cash session, 09:15–15:30 IST, skipping dates in `holidays`. */
export function isWeekdayCashWindow(now: number, holidays: readonly string[]): boolean {
  const clock = istClock(now);
  if (clock.weekday === "Sat" || clock.weekday === "Sun") return false;
  if (holidays.includes(clock.ymd)) return false;
  return clock.minutes >= OPEN_MIN && clock.minutes < CLOSE_MIN;
}

/**
 * Cash session for the Today layout.
 *
 * The window is Mon–Fri 09:15–15:30 IST. A live board that reports the market
 * closed inside that window is a holiday or a halt — the feed already knows,
 * and the app does not keep its own holiday table. Replay mode is ignored so a
 * recorded session does not flip the screen.
 */
export function isCashSessionOpen(
  now: number,
  holidays: readonly string[],
  board?: BoardSessionHint | null,
): boolean {
  if (!isWeekdayCashWindow(now, holidays)) return false;
  if (!board || board.mode === "replay" || !board.market_state) return true;
  return board.market_state === "open" || board.market_state === "pre_open";
}

/** Most actionable rows first. Avoid is skipped while anything else exists. */
export function topActions(rows: readonly TodayAction[], n = 3): TodayAction[] {
  const rank = (state: string) => {
    const i = ACTION_RANK.indexOf(state);
    return i === -1 ? ACTION_RANK.length : i;
  };
  const sorted = [...rows].sort(
    (a, b) => rank(a.state) - rank(b.state) || a.symbol.localeCompare(b.symbol),
  );
  const open = sorted.filter((row) => row.state !== "AVOID");
  return (open.length ? open : sorted).slice(0, n);
}

export function isNearZone(setup: Pick<TodaySetup, "status" | "in_zone" | "approaching">): boolean {
  if (CLOSED_SETUP.has(setup.status)) return false;
  return setup.in_zone === true || setup.approaching === true || setup.status === "ready" || setup.status === "watch";
}

function setupRank(setup: TodaySetup): number {
  if (setup.in_zone || setup.status === "ready") return 0;
  if (setup.status === "triggered") return 1;
  if (setup.approaching || setup.status === "watch") return 2;
  return 3;
}

/** Closest actionable SMC names: in the zone, then approaching. */
export function topNearZone(setups: readonly TodaySetup[], n = 2): TodaySetup[] {
  return setups
    .filter(isNearZone)
    .sort((a, b) => {
      const byRank = setupRank(a) - setupRank(b);
      if (byRank !== 0) return byRank;
      const ad = a.dist_atr == null || !Number.isFinite(a.dist_atr) ? Number.POSITIVE_INFINITY : a.dist_atr;
      const bd = b.dist_atr == null || !Number.isFinite(b.dist_atr) ? Number.POSITIVE_INFINITY : b.dist_atr;
      if (ad !== bd) return ad - bd;
      const as = a.score == null || !Number.isFinite(a.score) ? -Infinity : a.score;
      const bs = b.score == null || !Number.isFinite(b.score) ? -Infinity : b.score;
      if (as !== bs) return bs - as;
      return a.symbol.localeCompare(b.symbol);
    })
    .slice(0, n);
}

export function retestCount(hits: readonly { stage?: string | null }[] | null | undefined): number {
  return (hits ?? []).filter((hit) => String(hit.stage ?? "").toLowerCase() === "retest").length;
}

export function liveSignalPulse(active: number): PulseLabel {
  const n = Number.isFinite(active) ? Math.max(0, Math.round(active)) : 0;
  return { value: String(n), label: n === 1 ? "Live signal" : "Live signals" };
}

/** Wins minus losses for the session that just closed. */
export function sessionNetPulse(wins: number, losses: number): PulseLabel & { net: number } {
  const w = Number.isFinite(wins) ? wins : 0;
  const l = Number.isFinite(losses) ? losses : 0;
  const net = w - l;
  const sign = net > 0 ? "+" : "";
  return { value: `${sign}${net}`, label: "Session net", net };
}

export function zonePulse(count: number): PulseLabel {
  const n = Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0;
  return { value: String(n), label: "Near a zone" };
}

export function expiryPulse(daysAway: number | null | undefined): PulseLabel {
  if (daysAway == null || !Number.isFinite(daysAway)) return { value: "—", label: "To expiry" };
  const days = Math.max(0, Math.round(daysAway));
  if (days === 0) return { value: "0", label: "Expiry today" };
  return { value: String(days), label: days === 1 ? "Day to expiry" : "Days to expiry" };
}

export function expiryLine(daysAway: number | null | undefined, date?: string | null): string {
  if (daysAway == null || !Number.isFinite(daysAway)) return "Expiry date unavailable";
  const days = Math.max(0, Math.round(daysAway));
  const when = date ? ` · ${date}` : "";
  if (days === 0) return `Expiry today${when}`;
  const noun = days === 1 ? "day" : "days";
  return `Expiry in ${days} ${noun}${when}`;
}

function firstSentence(text: string | null | undefined): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const end = clean.search(/[.!?](\s|$)/);
  const sentence = end === -1 ? clean : clean.slice(0, end + 1);
  if (sentence.length <= 140) return sentence;
  return `${sentence.slice(0, 137).trimEnd()}…`;
}

/** One calm line under the dial. The server's sentence when it sent one. */
export function moodSummary(mood: {
  regime_label?: string | null;
  historical_context?: string | null;
  error?: string | null;
  pct_off_high?: number | null;
  window_sessions?: number | null;
} | null | undefined): string {
  if (!mood || !mood.regime_label || mood.regime_label === "Unknown") {
    const err = mood?.error?.replace(/\s+/g, " ").trim();
    return err || "Waiting on the Nifty's place against its high.";
  }
  const sentence = firstSentence(mood.historical_context);
  if (sentence) return sentence;
  if (mood.pct_off_high != null && Number.isFinite(mood.pct_off_high)) {
    const sessions = mood.window_sessions && mood.window_sessions > 0 ? mood.window_sessions : 252;
    return `${mood.pct_off_high.toFixed(1)}% below its ${sessions}-session high.`;
  }
  return "Nifty's distance from its trailing high.";
}

/** 0–1 fill for the paper-test bar. */
export function paperFraction(fills: number, target: number): number {
  if (!Number.isFinite(fills) || !Number.isFinite(target) || target <= 0) return 0;
  return Math.max(0, Math.min(1, fills / target));
}

// ── Today hero wash ─────────────────────────────────────────────────────────
// The card's ambient colour follows the server's regime label. Loading and
// Unknown stay on the bull's brand purple. Dark paints a veil over black.
// Light paints the same pigment into white, pale enough that the readout
// stays ink. These are paints, not a second reading of the market — the word
// in the well is still the label the API sent.

export const HERO_BRAND = "#292177";

export interface HeroWash {
  /** Brighter bloom behind the arc, and the card shadow on the dark ground. */
  glow: string;
  /** Top of the diagonal wash. */
  top: string;
  /** Mid stop. */
  mid: string;
  /** Lowest stop. Transparent on the black card; a pale tint on the light card. */
  base: string;
  border: string;
}

const BRAND_WASH: HeroWash = {
  glow: HERO_BRAND,
  top: "rgba(41,33,119,0.55)",
  mid: "rgba(41,33,119,0.16)",
  base: "rgba(0,0,0,0)",
  border: "rgba(41,33,119,0.72)",
};

const MOOD_WASH: Record<string, HeroWash> = {
  "Extreme Greed": {
    glow: "#0F766E",
    top: "rgba(15,118,110,0.62)",
    mid: "rgba(6,78,59,0.28)",
    base: "rgba(0,0,0,0)",
    border: "rgba(45,212,191,0.45)",
  },
  Greed: {
    glow: "#166534",
    top: "rgba(22,101,52,0.62)",
    mid: "rgba(20,83,45,0.26)",
    base: "rgba(0,0,0,0)",
    border: "rgba(74,222,128,0.40)",
  },
  Fear: {
    glow: "#9A3412",
    top: "rgba(154,52,18,0.62)",
    mid: "rgba(124,45,18,0.28)",
    base: "rgba(0,0,0,0)",
    border: "rgba(251,146,60,0.45)",
  },
  "Extreme Fear": {
    glow: "#991B1B",
    top: "rgba(153,27,27,0.66)",
    mid: "rgba(69,10,10,0.32)",
    base: "rgba(0,0,0,0)",
    border: "rgba(248,113,113,0.45)",
  },
};

// Same pigments, mixed into white. A 0.62 veil over black is a slab on the
// light page; these alphas stay in the pastel range so ink still clears them.
const LIGHT_BRAND_WASH: HeroWash = {
  glow: HERO_BRAND,
  top: "rgba(41,33,119,0.20)",
  mid: "rgba(41,33,119,0.12)",
  base: "rgba(41,33,119,0.07)",
  border: "rgba(41,33,119,0.24)",
};

const LIGHT_MOOD_WASH: Record<string, HeroWash> = {
  "Extreme Greed": {
    glow: "#0F766E",
    top: "rgba(15,118,110,0.30)",
    mid: "rgba(15,118,110,0.18)",
    base: "rgba(15,118,110,0.10)",
    border: "rgba(15,118,110,0.28)",
  },
  Greed: {
    glow: "#166534",
    top: "rgba(22,101,52,0.28)",
    mid: "rgba(22,101,52,0.16)",
    base: "rgba(22,101,52,0.09)",
    border: "rgba(22,101,52,0.26)",
  },
  Fear: {
    glow: "#9A3412",
    top: "rgba(154,52,18,0.26)",
    mid: "rgba(154,52,18,0.15)",
    base: "rgba(154,52,18,0.08)",
    border: "rgba(154,52,18,0.28)",
  },
  "Extreme Fear": {
    glow: "#991B1B",
    top: "rgba(153,27,27,0.24)",
    mid: "rgba(153,27,27,0.14)",
    base: "rgba(153,27,27,0.08)",
    border: "rgba(153,27,27,0.26)",
  },
};

/** Regime word on the light card. Darker than the arc stroke, so it clears the pastel. */
const LIGHT_TITLE: Record<string, string> = {
  "Extreme Greed": "#115E59",
  Greed: "#14532D",
  Fear: "#9A3412",
  "Extreme Fear": "#7F1D1D",
};

export function heroTitleInk(label: string | null | undefined): string {
  if (!label) return HERO_BRAND;
  return LIGHT_TITLE[label] ?? HERO_BRAND;
}

export function heroMoodWash(label: string | null | undefined, isDark = true): HeroWash {
  const table = isDark ? MOOD_WASH : LIGHT_MOOD_WASH;
  const fallback = isDark ? BRAND_WASH : LIGHT_BRAND_WASH;
  if (!label) return fallback;
  return table[label] ?? fallback;
}

// ── Today hero facts ────────────────────────────────────────────────────────
// A compact row under the dial. Every value is a field the screen already
// has: the regime payload, the live board's bull/bear counts, the heavier
// side's sector, or the open ideas' long/short split. Missing data is left
// out — a dash would look like a reading.

export interface HeroFact {
  label: string;
  value: string;
}

export interface HeroFactInput {
  trailingHigh?: number | null;
  windowSessions?: number | null;
  niftyPrice?: number | null;
  sma50?: number | null;
  sma200?: number | null;
  above50?: boolean | null;
  above200?: boolean | null;
  bullish?: number | null;
  bearish?: number | null;
  leadSector?: string | null;
  activeLongs?: number | null;
  activeShorts?: number | null;
}

function finite(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

function inr(n: number): string {
  return Math.round(n).toLocaleString("en-IN");
}

function signedPct(n: number): string {
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(1)}%`;
}

/** Percent the price sits from an MA. Null when either input can't support it. */
function maDistance(price: number | null | undefined, sma: number | null | undefined): number | null {
  if (!finite(price) || !finite(sma) || sma === 0) return null;
  return ((price - sma) / sma) * 100;
}

function maWord(above: boolean | null | undefined, distance: number | null): string | null {
  if (distance != null) return signedPct(distance);
  if (above === true) return "Above";
  if (above === false) return "Below";
  return null;
}

function dmaFact(input: HeroFactInput): HeroFact | null {
  const left = maWord(input.above50, maDistance(input.niftyPrice, input.sma50));
  const right = maWord(input.above200, maDistance(input.niftyPrice, input.sma200));
  if (left && right) return { label: "50 · 200 DMA", value: `${left} · ${right}` };
  if (left) return { label: "50 DMA", value: left };
  if (right) return { label: "200 DMA", value: right };
  return null;
}

/** Sector named most often on the heavier of the two live-board sides. */
export function leadSector(
  bullish: readonly { sector?: string | null }[] | null | undefined,
  bearish: readonly { sector?: string | null }[] | null | undefined,
): string | null {
  const bulls = bullish ?? [];
  const bears = bearish ?? [];
  const rows = bears.length > bulls.length ? bears : bulls;
  const counts = new Map<string, number>();
  for (const row of rows) {
    const sector = row.sector?.trim();
    if (!sector) continue;
    counts.set(sector, (counts.get(sector) ?? 0) + 1);
  }
  let best: string | null = null;
  let n = 0;
  for (const [sector, count] of counts) {
    if (count > n) {
      best = sector;
      n = count;
    }
  }
  return best;
}

/** Up to three facts, in reading order. Later sources fill a hole, they don't pile on. */
export function heroFacts(input: HeroFactInput | null | undefined): HeroFact[] {
  if (!input) return [];
  const facts: HeroFact[] = [];

  if (finite(input.trailingHigh)) {
    const sessions = finite(input.windowSessions) && input.windowSessions > 0
      ? Math.round(input.windowSessions)
      : null;
    facts.push({
      label: sessions ? `${sessions}d high` : "Trail high",
      value: inr(input.trailingHigh),
    });
  }

  const dma = dmaFact(input);
  if (dma) facts.push(dma);

  if (finite(input.bullish) && finite(input.bearish)) {
    facts.push({
      label: "Bull · bear",
      value: `${Math.round(input.bullish)} · ${Math.round(input.bearish)}`,
    });
  }

  const sector = input.leadSector?.trim();
  if (facts.length < 3 && sector) facts.push({ label: "Lead sector", value: sector });

  if (
    facts.length < 3
    && finite(input.activeLongs)
    && finite(input.activeShorts)
    && input.activeLongs + input.activeShorts > 0
  ) {
    facts.push({
      label: "Long · short",
      value: `${Math.round(input.activeLongs)} · ${Math.round(input.activeShorts)}`,
    });
  }

  return facts.slice(0, 3);
}
