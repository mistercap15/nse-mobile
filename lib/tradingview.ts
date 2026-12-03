// TradingView chart links. The SMC screen already opens
// https://www.tradingview.com/chart/?symbol=NSE:SYMBOL (the URL the scanner
// puts on each setup). Patterns reuse that shape, add the pattern's timeframe
// when we know it, and try the app scheme before the website.
//
// Public chart URLs and the app scheme cannot carry drawings. A pattern mark
// has to be drawn in the app; this link is the unmarked chart.

const SYMBOL_SAFE = /[^A-Za-z0-9:._-]/g;

/** `NSE:RELIANCE`. A symbol that already names an exchange is left alone. */
export function tradingViewSymbol(symbol: string): string {
  const s = symbol.trim().toUpperCase();
  if (!s) return "NSE:";
  return s.includes(":") ? s : `NSE:${s}`;
}

/**
 * Keep `NSE:SYMBOL` readable, and still escape anything that would break the
 * query (`M&M` must not become a second parameter).
 */
function encodeTvSymbol(symbol: string): string {
  return tradingViewSymbol(symbol).replace(SYMBOL_SAFE, (ch) => encodeURIComponent(ch));
}

/**
 * TradingView's `interval` query. Minutes are a bare number (`60` = 1h).
 * Daily / weekly use `1D` / `1W`. A leading token is enough — SMC's timeframe
 * reads `1D (1h confirm)`.
 */
export function tradingViewInterval(timeframe: string | null | undefined): string | null {
  if (!timeframe) return null;
  const head = timeframe.trim().split(/[\s(]/)[0]?.toLowerCase() ?? "";
  if (!head) return null;
  if (head === "d" || head === "1d" || head === "daily" || head === "day") return "1D";
  if (head === "w" || head === "1w" || head === "weekly" || head === "week") return "1W";
  if (head === "mo" || head === "1mo" || head === "month" || head === "monthly") return "1M";
  const mins = /^(\d+)m(?:in)?$/.exec(head);
  if (mins) return String(Number(mins[1]));
  const hours = /^(\d+)h$/.exec(head);
  if (hours) return String(Number(hours[1]) * 60);
  if (/^\d+$/.test(head)) return head;
  if (/^\d+d$/i.test(head)) return head.toUpperCase();
  if (/^\d+w$/i.test(head)) return head.toUpperCase();
  return null;
}

/** The pattern scan is daily. A hit that names its own timeframe wins. */
export function patternChartInterval(timeframe: string | null | undefined): string {
  return tradingViewInterval(timeframe) ?? "1D";
}

export function tradingViewWebUrl(symbol: string, interval?: string | null): string {
  const base = `https://www.tradingview.com/chart/?symbol=${encodeTvSymbol(symbol)}`;
  return interval ? `${base}&interval=${encodeURIComponent(interval)}` : base;
}

export function tradingViewAppUrl(symbol: string, interval?: string | null): string {
  const base = `tradingview://chart?symbol=${encodeTvSymbol(symbol)}`;
  return interval ? `${base}&interval=${encodeURIComponent(interval)}` : base;
}
