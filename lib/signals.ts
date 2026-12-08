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
  reason?: string | null;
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
  updated_at?: string | null;
  rule_version?: string | null;
  paper_test?: boolean;
  summary: SignalsSummary;
  signals: TradeSignal[];
}

const ACTIVE: Record<string, number> = {
  filled: 0,
  triggered: 0,
  waiting_fill: 1,
  pending: 1,
  confirming: 1,
};

export function isSignalFinished(status: string): boolean {
  return ACTIVE[status] == null;
}

/** Pending plus triggered. Matches the Active filter. */
export function activeSignalCount(signals: { status: string }[] | undefined): number {
  return (signals ?? []).filter((signal) => !isSignalFinished(signal.status)).length;
}

/** Best open idea: triggered before pending, grade A before B, then the latest. */
export function leadActiveIdea<T extends { status: string; grade?: string; time: string }>(signals: T[] | undefined): T | null {
  const open = (signals ?? []).filter((signal) => !isSignalFinished(signal.status));
  if (!open.length) return null;
  return [...open].sort((a, b) => {
    const statusRank = (status: string) => (status === "triggered" ? 0 : 1);
    const gradeRank = (grade?: string) => (grade === "A" ? 0 : 1);
    const byStatus = statusRank(a.status) - statusRank(b.status);
    if (byStatus !== 0) return byStatus;
    const byGrade = gradeRank(a.grade) - gradeRank(b.grade);
    if (byGrade !== 0) return byGrade;
    return a.time < b.time ? 1 : a.time > b.time ? -1 : 0;
  })[0];
}

export const NO_ACTIVE_IDEAS = "No active ideas yet. They show up after the open, on a pullback.";

export function tradeIdeasCardLine(signals: TradeSignal[] | undefined): string {
  const count = activeSignalCount(signals);
  if (count === 0) return NO_ACTIVE_IDEAS;
  const lead = leadActiveIdea(signals);
  const word = count === 1 ? "active idea" : "active ideas";
  if (!lead) return `${count} ${word}`;
  const grade = lead.grade ? ` ${lead.grade}` : "";
  return `${count} ${word} · ${lead.symbol} ${signalSideLabel(lead.side)}${grade}`;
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
  switch (status) {
    case "waiting_fill":
      return "Waiting fill";
    case "confirming":
      return "In zone";
    case "filled":
      return "Filled";
    case "win":
      return "Win";
    case "loss":
      return "Loss";
    case "missed":
      return "Too fast to enter";
    case "expired":
      return "Expired";
    default:
      if (!status) return "—";
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
}

const FILLED = new Set(["filled", "win", "loss"]);
const NEW_STATUS = new Set(["waiting_fill", "filled", "win", "loss", "missed", "confirming"]);

/** Once the feed uses the new statuses, the headline counts only trades that filled. */
export function filledTradeSummary(signals: TradeSignal[], summary?: SignalsSummary | null): SignalsSummary {
  if (!signals.some((signal) => NEW_STATUS.has(signal.status))) {
    return summary ?? { count: signals.length, wins: 0, losses: 0 };
  }
  return {
    count: signals.filter((signal) => FILLED.has(signal.status)).length,
    wins: signals.filter((signal) => signal.status === "win").length,
    losses: signals.filter((signal) => signal.status === "loss").length,
  };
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
