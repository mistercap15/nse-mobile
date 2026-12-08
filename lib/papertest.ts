// Paper-test scorecard. A missing or older feed normalises to null and the card stays hidden.

export interface PaperDay {
  date: string;
  backfilled: boolean;
  fills: number;
  wins: number;
  losses: number;
  net_r: number | null;
}

export interface PaperTotals {
  sessions: number;
  ideas: number;
  fills: number;
  wins: number;
  losses: number;
  expired: number;
  net_r: number | null;
  net_r_after_costs: number | null;
  win_rate: number | null;
  avg_r: number | null;
  max_losing_streak: number;
}

export interface PaperTestPayload {
  rule_version: string | null;
  target_trades: number;
  totals: PaperTotals;
  days: PaperDay[];
}

function numOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function numOrZero(value: unknown): number {
  return numOrNull(value) ?? 0;
}

function day(raw: unknown): PaperDay | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.date !== "string" || !row.date.trim()) return null;
  return {
    date: row.date.trim(),
    backfilled: row.backfilled === true,
    fills: numOrZero(row.fills),
    wins: numOrZero(row.wins),
    losses: numOrZero(row.losses),
    net_r: numOrNull(row.net_r),
  };
}

export function normalizePaperTest(raw: unknown): PaperTestPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  if (!body.totals || typeof body.totals !== "object") return null;
  const totals = body.totals as Record<string, unknown>;
  const days = Array.isArray(body.days) ? body.days.map(day).filter((row): row is PaperDay => row != null) : [];
  days.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const target = numOrNull(body.target_trades);
  return {
    rule_version: typeof body.rule_version === "string" ? body.rule_version : null,
    target_trades: target != null && target > 0 ? target : 100,
    totals: {
      sessions: numOrZero(totals.sessions),
      ideas: numOrZero(totals.ideas),
      fills: numOrZero(totals.fills),
      wins: numOrZero(totals.wins),
      losses: numOrZero(totals.losses),
      expired: numOrZero(totals.expired),
      net_r: numOrNull(totals.net_r),
      net_r_after_costs: numOrNull(totals.net_r_after_costs),
      win_rate: numOrNull(totals.win_rate),
      avg_r: numOrNull(totals.avg_r),
      max_losing_streak: numOrZero(totals.max_losing_streak),
    },
    days,
  };
}

/** A rate of 0.62 and a rate of 62 both read as 62%. */
export function paperWinRatePct(rate: number | null | undefined): number | null {
  if (rate == null || !Number.isFinite(rate)) return null;
  if (rate >= 0 && rate <= 1) return rate * 100;
  return rate;
}

export function paperR(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}R`;
}

export function paperProgress(fills: number, target: number): string {
  const goal = target > 0 ? target : 100;
  const noun = goal === 1 ? "trade" : "trades";
  return `${fills} of ${goal} ${noun}`;
}
