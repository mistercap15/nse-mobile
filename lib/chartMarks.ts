// Plain marks for the Live Board stock chart. No order-block vocabulary.

export interface MarkZone {
  id: string;
  side: string;
  top: number;
  bottom: number;
  status?: string;
  mitigated?: boolean;
  invalidated?: boolean;
  filled?: boolean;
}

export interface MarkSignal {
  symbol: string;
  side: string;
  status: string;
  time: string;
  stop: number;
  target: number;
  zone?: { top: number; bottom: number } | null;
}

/** Deepest untouched zone from /api/zones. Null means the server looked and found none. */
export interface PublishedZone {
  kind?: string;
  t?: string;
  top: number;
  bottom: number;
  mid?: number;
  members?: number;
}

export interface ChartBand {
  id: string;
  label: "Buy zone" | "Sell zone";
  top: number;
  bottom: number;
  range: string;
}

export interface ChartPlan {
  /** True when the marks are the stock's open signal, so stop and target are drawn. */
  active: boolean;
  bands: ChartBand[];
  stop: number | null;
  target: number | null;
}

function zoneIsUsable(zone: MarkZone): boolean {
  if (zone.invalidated || zone.status === "invalidated") return false;
  if (zone.filled || zone.status === "filled") return false;
  if (zone.mitigated || zone.status === "mitigated") return false;
  return Number.isFinite(zone.top) && Number.isFinite(zone.bottom) && zone.top > zone.bottom;
}

function rangeText(top: number, bottom: number): string {
  const digits = Math.abs(top) >= 1000 ? 1 : 2;
  const fmt = (n: number) =>
    n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${fmt(bottom)}–${fmt(top)}`;
}

function band(id: string, label: ChartBand["label"], top: number, bottom: number): ChartBand {
  return { id, label, top, bottom, range: rangeText(top, bottom) };
}

/** The stock's pending or triggered idea, if it has one. Triggered wins. */
export function activeSignal(signals: MarkSignal[] | undefined, symbol: string): MarkSignal | null {
  const name = symbol.trim().toUpperCase();
  const hits = (signals ?? []).filter(
    (signal) => signal.symbol.toUpperCase() === name && (signal.status === "pending" || signal.status === "triggered"),
  );
  hits.sort((a, b) => {
    const rank = (status: string) => (status === "triggered" ? 0 : 1);
    const byStatus = rank(a.status) - rank(b.status);
    if (byStatus !== 0) return byStatus;
    return a.time < b.time ? 1 : a.time > b.time ? -1 : 0;
  });
  return hits[0] ?? null;
}

function readPublished(value: unknown): { top: number; bottom: number } | null {
  if (!value || typeof value !== "object") return null;
  const zone = value as { top?: number; bottom?: number };
  if (!Number.isFinite(zone.top) || !Number.isFinite(zone.bottom) || !(zone.top! > zone.bottom!)) return null;
  return { top: zone.top!, bottom: zone.bottom! };
}

/**
 * One open setup, or else the server's deepest buy and sell zones.
 * An older payload with neither field falls back to the nearest untouched
 * demand zone under the price and supply zone over it.
 */
export function chartPlan(
  zones: MarkZone[],
  price: number,
  signal: MarkSignal | null,
  source?: object | null,
): ChartPlan {
  const setup = signal?.zone;
  if (signal && setup && Number.isFinite(setup.top) && Number.isFinite(setup.bottom) && setup.top > setup.bottom) {
    const label = signal.side === "bearish" ? "Sell zone" : "Buy zone";
    return {
      active: true,
      bands: [band("setup", label, setup.top, setup.bottom)],
      stop: Number.isFinite(signal.stop) ? signal.stop : null,
      target: Number.isFinite(signal.target) ? signal.target : null,
    };
  }
  if (source && ("buy_zone" in source || "sell_zone" in source)) {
    const buy = readPublished((source as { buy_zone?: unknown }).buy_zone);
    const sell = readPublished((source as { sell_zone?: unknown }).sell_zone);
    return {
      active: false,
      bands: [
        ...(buy ? [band("buy", "Buy zone", buy.top, buy.bottom)] : []),
        ...(sell ? [band("sell", "Sell zone", sell.top, sell.bottom)] : []),
      ],
      stop: null,
      target: null,
    };
  }
  const usable = zones.filter(zoneIsUsable);
  const demand = usable
    .filter((zone) => zone.side === "bullish" && zone.top < price)
    .sort((a, b) => b.top - a.top)[0];
  const supply = usable
    .filter((zone) => zone.side === "bearish" && zone.bottom > price)
    .sort((a, b) => a.bottom - b.bottom)[0];
  return {
    active: false,
    bands: [
      ...(demand ? [band(demand.id, "Buy zone", demand.top, demand.bottom)] : []),
      ...(supply ? [band(supply.id, "Sell zone", supply.top, supply.bottom)] : []),
    ],
    stop: null,
    target: null,
  };
}
