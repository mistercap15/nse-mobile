// "What to do now" rows. Missing fields stay empty so an older server still loads.

export type ActionState = "WAIT" | "WATCH" | "CONFIRMING" | "ENTER" | "IN_TRADE" | "AVOID";

export interface PriceBand {
  top: number;
  bottom: number;
}

export interface ActionPlan {
  entry: number;
  stop: number;
  target: number;
  rr: number;
  valid_until?: string | null;
}

export interface ActionRow {
  symbol: string;
  side: "long" | "short";
  state: ActionState;
  reason: string;
  ltp: number | null;
  pullback_zone: PriceBand | null;
  deep_zone: PriceBand | null;
  plan: ActionPlan | null;
  distance_to_entry_pct: number | null;
  distance_adr: number | null;
  grade: string | null;
  updated_at: string | null;
}

export interface ActionsPayload {
  updated_at?: string | null;
  rule_version?: string | null;
  paper_test?: boolean;
  actions?: unknown;
  rows?: unknown;
}

const STATES: ActionState[] = ["ENTER", "IN_TRADE", "CONFIRMING", "WATCH", "WAIT", "AVOID"];

export const ACTION_STATE_LABEL: Record<ActionState, string> = {
  ENTER: "Enter now",
  IN_TRADE: "In trade",
  CONFIRMING: "In zone",
  WATCH: "Watch",
  WAIT: "Wait",
  AVOID: "Avoid",
};

const OPEN_GROUPS: ActionState[] = ["ENTER", "IN_TRADE", "CONFIRMING", "WATCH"];

export function actionGroupOrder(): { state: ActionState; folded: boolean; title: string }[] {
  return [
    ...OPEN_GROUPS.map((state) => ({ state, folded: false, title: ACTION_STATE_LABEL[state] })),
    { state: "WAIT", folded: true, title: "Waiting" },
    { state: "AVOID", folded: true, title: "Avoid" },
  ];
}

function numOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function band(value: unknown): PriceBand | null {
  if (!value || typeof value !== "object") return null;
  const zone = value as { top?: unknown; bottom?: unknown };
  const top = numOrNull(zone.top);
  const bottom = numOrNull(zone.bottom);
  if (top == null || bottom == null || !(top > bottom)) return null;
  return { top, bottom };
}

function plan(value: unknown): ActionPlan | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as { entry?: unknown; stop?: unknown; target?: unknown; rr?: unknown; valid_until?: unknown };
  const entry = numOrNull(raw.entry);
  const stop = numOrNull(raw.stop);
  const target = numOrNull(raw.target);
  const rr = numOrNull(raw.rr);
  if (entry == null || stop == null || target == null || rr == null) return null;
  return {
    entry,
    stop,
    target,
    rr,
    valid_until: typeof raw.valid_until === "string" ? raw.valid_until : null,
  };
}

function asState(value: unknown): ActionState {
  return typeof value === "string" && (STATES as string[]).includes(value) ? (value as ActionState) : "WAIT";
}

function asSide(value: unknown): "long" | "short" {
  if (value === "short" || value === "bearish") return "short";
  return "long";
}

export function normalizeAction(raw: unknown): ActionRow | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.symbol !== "string" || !row.symbol.trim()) return null;
  return {
    symbol: row.symbol.trim().toUpperCase(),
    side: asSide(row.side),
    state: asState(row.state),
    reason: typeof row.reason === "string" ? row.reason : "",
    ltp: numOrNull(row.ltp),
    pullback_zone: band(row.pullback_zone),
    deep_zone: band(row.deep_zone),
    plan: plan(row.plan),
    distance_to_entry_pct: numOrNull(row.distance_to_entry_pct),
    distance_adr: numOrNull(row.distance_adr),
    grade: typeof row.grade === "string" ? row.grade : null,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
  };
}

export function normalizeActions(payload: ActionsPayload | null | undefined): ActionRow[] {
  const list = Array.isArray(payload?.actions) ? payload.actions : Array.isArray(payload?.rows) ? payload.rows : [];
  return list.map(normalizeAction).filter((row): row is ActionRow => row != null);
}

export function groupActions(rows: ActionRow[]): { state: ActionState; folded: boolean; title: string; rows: ActionRow[] }[] {
  return actionGroupOrder()
    .map((group) => ({
      ...group,
      rows: rows.filter((row) => row.state === group.state),
    }))
    .filter((group) => group.rows.length > 0);
}

function sessionClock(hhmm: string | null | undefined, now: number): string {
  return hhmm && /^\d{2}:\d{2}$/.test(hhmm) ? hhmm : istHHmm(now);
}

/** Nothing to act on until 09:45 IST. Prefer the feed's clock when it sent one. */
export function ideasAreForming(hhmm: string | null | undefined, now = Date.now()): boolean {
  return sessionClock(hhmm, now) < "09:45";
}

/** New entries stop at 11:30 IST. Open trades are still managed. */
export function entriesAreClosed(hhmm: string | null | undefined, now = Date.now()): boolean {
  return sessionClock(hhmm, now) >= "11:30";
}

export function isPaperTest(payload: { paper_test?: unknown } | null | undefined): boolean {
  return payload?.paper_test === true;
}

export function istHHmm(now = Date.now()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

export const ZONES_FORMING = "Zones forming, nothing to do until 9:45";
export const NO_NEW_ENTRIES = "No new entries after 11:30 - managing open trades only";
export const PAPER_NOTE = "Paper test - not proven yet. Don't trade with real money.";

export function actionForSymbol(rows: ActionRow[], symbol: string): ActionRow | null {
  const name = symbol.trim().toUpperCase();
  return rows.find((row) => row.symbol === name && row.plan) ?? null;
}
