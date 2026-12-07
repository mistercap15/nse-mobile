// Trade-idea list for the Live Board. Pure: the screen only paints this.

export interface TradeSignal {
  id: string;
  symbol: string;
  side: string;
  grade: string;
  time: string;
  entry: number;
  stop: number;
  target: number;
  rr: number;
  status: string;
}

export interface SignalsSummary {
  count: number;
  wins: number;
  losses: number;
  open?: number;
  expired?: number;
}

export interface SignalsPayload {
  session?: string;
  through?: string;
  summary: SignalsSummary;
  signals: TradeSignal[];
}

const ACTIVE: Record<string, number> = { triggered: 0, pending: 1 };

export function isSignalFinished(status: string): boolean {
  return ACTIVE[status] == null;
}

/** Pending plus triggered. Matches the Active filter. */
export function activeSignalCount(signals: { status: string }[] | undefined): number {
  return (signals ?? []).filter((signal) => !isSignalFinished(signal.status)).length;
}

export type SignalFilter = "all" | "active" | "finished";

/** Same order as the full book, narrowed to the ideas still open or already done. */
export function filterSignals<T extends { status: string; time: string }>(signals: T[], filter: SignalFilter): T[] {
  const sorted = sortSignals(signals);
  if (filter === "active") return sorted.filter((signal) => !isSignalFinished(signal.status));
  if (filter === "finished") return sorted.filter((signal) => isSignalFinished(signal.status));
  return sorted;
}

/** Triggered, then pending, then the finished book in time order. */
export function sortSignals<T extends { status: string; time: string }>(signals: T[]): T[] {
  return [...signals].sort((a, b) => {
    const rankA = ACTIVE[a.status] ?? 2;
    const rankB = ACTIVE[b.status] ?? 2;
    if (rankA !== rankB) return rankA - rankB;
    if (a.time === b.time) return 0;
    return a.time < b.time ? -1 : 1;
  });
}

export function signalSideLabel(side: string): "Long" | "Short" {
  return side === "bearish" ? "Short" : "Long";
}

export function signalStatusLabel(status: string): string {
  if (!status) return "—";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function signalsSummaryLine(summary: SignalsSummary | null | undefined): string {
  const count = summary?.count ?? 0;
  const wins = summary?.wins ?? 0;
  const losses = summary?.losses ?? 0;
  const signalWord = count === 1 ? "signal" : "signals";
  const winWord = wins === 1 ? "win" : "wins";
  const lossWord = losses === 1 ? "loss" : "losses";
  return `${count} ${signalWord} · ${wins} ${winWord} · ${losses} ${lossWord}`;
}

export const EMPTY_SIGNALS = "No setup yet, waiting for a pullback.";
