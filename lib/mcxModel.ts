// ─────────────────────────────────────────────────────────────────────────────
// Auto MCX payload shaping. Pure functions so a missing Droplet, a partial
// status body, or a mixed paper/live ledger never crashes the screen.
// ─────────────────────────────────────────────────────────────────────────────

export type McxMode = "OFF" | "PAPER" | "LIVE";
export type McxSymbol = "GOLDM" | "SILVERM";
export type McxBias = "LONG" | "SHORT" | "NO_TRADE";
export type McxIdeaStatus = "WAITING" | "OPEN" | "BE_LOCKED" | "CLOSED" | "NO_TRADE";
export type McxTradeMode = "PAPER" | "LIVE";
export type McxSide = "LONG" | "SHORT";
export type McxLedgerFilter = "all" | "gold" | "silver" | "paper" | "live";

export interface McxUpstoxToken {
  connected: boolean;
  expires_at: string | null;
  mcx_orders_enabled: boolean;
  login_url: string | null;
}

export interface McxOpenPosition {
  side: McxSide | null;
  lots: number | null;
  entry_price: number | null;
  stop_price: number | null;
  unrealized_pnl: number | null;
  be_locked: boolean;
}

export interface McxIdea {
  symbol: McxSymbol;
  contract: string | null;
  bias: McxBias;
  status: McxIdeaStatus;
  trigger_price: number | null;
  stop_price: number | null;
  be_price: number | null;
  target_price: number | null;
  atr14: number | null;
  ltp: number | null;
  open_position: McxOpenPosition | null;
}

export interface McxSummary {
  total_trades: number;
  wins: number;
  losses: number;
  win_rate: number | null;
  net_pnl: number | null;
  today_pnl: number | null;
}

export interface McxStatus {
  mode: McxMode;
  armed: boolean;
  live_ready: boolean;
  upstox_token: McxUpstoxToken;
  session_date: string | null;
  last_tick_at: string | null;
  ideas: McxIdea[];
  summary: McxSummary;
}

export interface McxTrade {
  id: string;
  session_date: string | null;
  symbol: McxSymbol | string;
  contract: string | null;
  mode: McxTradeMode;
  side: McxSide | string;
  lots: number | null;
  entry_price: number | null;
  exit_price: number | null;
  stop_price: number | null;
  target_price: number | null;
  exit_reason: string | null;
  gross_pnl: number | null;
  costs: number | null;
  net_pnl: number | null;
  entered_at: string | null;
  exited_at: string | null;
}

export interface McxTradesResponse {
  trades: McxTrade[];
}

export interface McxStatusView extends McxStatus {
  connected: boolean;
  waitingReason: string | null;
}

export const MCX_SYMBOLS: McxSymbol[] = ["GOLDM", "SILVERM"];

export const STRATEGY_RULES = [
  "T2-B1 prior-day breakout on Gold Mini and Silver Mini.",
  "Long above the prior-day high; short below the prior-day low.",
  "Initial stop sits 0.35× ATR(14) from entry.",
  "At 1.5R the stop locks to breakeven.",
  "Target is 2.5R. Anything still open is flattened at the session end.",
] as const;

const EMPTY_TOKEN: McxUpstoxToken = {
  connected: false,
  expires_at: null,
  mcx_orders_enabled: false,
  login_url: null,
};

const EMPTY_SUMMARY: McxSummary = {
  total_trades: 0,
  wins: 0,
  losses: 0,
  win_rate: null,
  net_pnl: null,
  today_pnl: null,
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function asBool(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asNum(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function asMode(value: unknown): McxMode {
  const raw = String(value ?? "").toUpperCase();
  if (raw === "OFF" || raw === "PAPER" || raw === "LIVE") return raw;
  return "PAPER";
}

function asSymbol(value: unknown): McxSymbol | null {
  const raw = String(value ?? "").toUpperCase();
  if (raw === "GOLDM" || raw === "SILVERM") return raw;
  return null;
}

function asBias(value: unknown): McxBias {
  const raw = String(value ?? "").toUpperCase();
  if (raw === "LONG" || raw === "SHORT" || raw === "NO_TRADE") return raw;
  return "NO_TRADE";
}

function asIdeaStatus(value: unknown): McxIdeaStatus {
  const raw = String(value ?? "").toUpperCase().replace(/\s+/g, "_");
  if (raw === "WAITING" || raw === "OPEN" || raw === "BE_LOCKED" || raw === "CLOSED" || raw === "NO_TRADE") {
    return raw;
  }
  return "WAITING";
}

function asTradeMode(value: unknown): McxTradeMode {
  return String(value ?? "").toUpperCase() === "LIVE" ? "LIVE" : "PAPER";
}

function asSide(value: unknown): McxSide | string {
  const raw = String(value ?? "").toUpperCase();
  if (raw === "LONG" || raw === "SHORT") return raw;
  return raw || "LONG";
}

export function placeholderIdea(symbol: McxSymbol): McxIdea {
  return {
    symbol,
    contract: null,
    bias: "NO_TRADE",
    status: "WAITING",
    trigger_price: null,
    stop_price: null,
    be_price: null,
    target_price: null,
    atr14: null,
    ltp: null,
    open_position: null,
  };
}

export function emptyStatus(reason: string | null = null): McxStatusView {
  return {
    connected: false,
    waitingReason: reason,
    mode: "PAPER",
    armed: false,
    live_ready: false,
    upstox_token: { ...EMPTY_TOKEN },
    session_date: null,
    last_tick_at: null,
    ideas: MCX_SYMBOLS.map(placeholderIdea),
    summary: { ...EMPTY_SUMMARY },
  };
}

function normalizeToken(raw: unknown): McxUpstoxToken {
  const row = asRecord(raw);
  if (!row) return { ...EMPTY_TOKEN };
  return {
    connected: asBool(row.connected),
    expires_at: asString(row.expires_at),
    mcx_orders_enabled: asBool(row.mcx_orders_enabled),
    login_url: asString(row.login_url),
  };
}

function normalizePosition(raw: unknown): McxOpenPosition | null {
  const row = asRecord(raw);
  if (!row) return null;
  const sideRaw = String(row.side ?? "").toUpperCase();
  return {
    side: sideRaw === "LONG" || sideRaw === "SHORT" ? sideRaw : null,
    lots: asNum(row.lots),
    entry_price: asNum(row.entry_price),
    stop_price: asNum(row.stop_price),
    unrealized_pnl: asNum(row.unrealized_pnl ?? row.pnl),
    be_locked: asBool(row.be_locked) || asIdeaStatus(row.status) === "BE_LOCKED",
  };
}

function normalizeIdea(raw: unknown, fallback: McxSymbol): McxIdea {
  const row = asRecord(raw);
  if (!row) return placeholderIdea(fallback);
  const symbol = asSymbol(row.symbol) ?? fallback;
  return {
    symbol,
    contract: asString(row.contract),
    bias: asBias(row.bias),
    status: asIdeaStatus(row.status),
    trigger_price: asNum(row.trigger_price),
    stop_price: asNum(row.stop_price),
    be_price: asNum(row.be_price),
    target_price: asNum(row.target_price),
    atr14: asNum(row.atr14),
    ltp: asNum(row.ltp),
    open_position: normalizePosition(row.open_position),
  };
}

function normalizeSummary(raw: unknown): McxSummary {
  const row = asRecord(raw);
  if (!row) return { ...EMPTY_SUMMARY };
  const wins = asNum(row.wins) ?? 0;
  const losses = asNum(row.losses) ?? 0;
  const total = asNum(row.total_trades) ?? wins + losses;
  const winRate = asNum(row.win_rate);
  return {
    total_trades: total,
    wins,
    losses,
    win_rate: winRate == null ? (total > 0 ? (wins / total) * 100 : null) : winRate <= 1 ? winRate * 100 : winRate,
    net_pnl: asNum(row.net_pnl),
    today_pnl: asNum(row.today_pnl),
  };
}

/** Accept a live status body, or fall back to the waiting-state shell. */
export function normalizeStatus(raw: unknown, waitingReason: string | null = null): McxStatusView {
  const row = asRecord(raw);
  if (!row || (row.mode == null && !Array.isArray(row.ideas))) {
    return emptyStatus(waitingReason ?? "Waiting for Droplet connection");
  }

  const ideasRaw = Array.isArray(row.ideas) ? row.ideas : [];
  const bySymbol = new Map<McxSymbol, McxIdea>();
  for (const item of ideasRaw) {
    const idea = normalizeIdea(item, "GOLDM");
    bySymbol.set(idea.symbol, idea);
  }

  return {
    connected: waitingReason == null,
    waitingReason,
    mode: asMode(row.mode),
    armed: asBool(row.armed),
    live_ready: asBool(row.live_ready),
    upstox_token: normalizeToken(row.upstox_token),
    session_date: asString(row.session_date),
    last_tick_at: asString(row.last_tick_at),
    ideas: MCX_SYMBOLS.map((symbol) => bySymbol.get(symbol) ?? placeholderIdea(symbol)),
    summary: normalizeSummary(row.summary),
  };
}

function normalizeTrade(raw: unknown, index: number): McxTrade | null {
  const row = asRecord(raw);
  if (!row) return null;
  const symbol = asSymbol(row.symbol) ?? asString(row.symbol) ?? "GOLDM";
  return {
    id: asString(row.id) ?? `${symbol}-${index}`,
    session_date: asString(row.session_date),
    symbol,
    contract: asString(row.contract),
    mode: asTradeMode(row.mode),
    side: asSide(row.side),
    lots: asNum(row.lots),
    entry_price: asNum(row.entry_price),
    exit_price: asNum(row.exit_price),
    stop_price: asNum(row.stop_price),
    target_price: asNum(row.target_price),
    exit_reason: asString(row.exit_reason),
    gross_pnl: asNum(row.gross_pnl),
    costs: asNum(row.costs),
    net_pnl: asNum(row.net_pnl),
    entered_at: asString(row.entered_at),
    exited_at: asString(row.exited_at),
  };
}

export function normalizeTrades(raw: unknown): McxTrade[] {
  const row = asRecord(raw);
  const list = Array.isArray(raw) ? raw : Array.isArray(row?.trades) ? row!.trades : [];
  return list.map(normalizeTrade).filter((trade): trade is McxTrade => trade != null);
}

export function filterTrades(trades: McxTrade[], filter: McxLedgerFilter): McxTrade[] {
  switch (filter) {
    case "gold":
      return trades.filter((t) => String(t.symbol).toUpperCase() === "GOLDM");
    case "silver":
      return trades.filter((t) => String(t.symbol).toUpperCase() === "SILVERM");
    case "paper":
      return trades.filter((t) => t.mode === "PAPER");
    case "live":
      return trades.filter((t) => t.mode === "LIVE");
    default:
      return trades;
  }
}

export function symbolLabel(symbol: string): string {
  const raw = symbol.toUpperCase();
  if (raw === "GOLDM") return "Gold Mini";
  if (raw === "SILVERM") return "Silver Mini";
  return symbol;
}

export function biasLabel(bias: McxBias): string {
  if (bias === "NO_TRADE") return "NO TRADE";
  return bias;
}

export function statusLabel(status: McxIdeaStatus): string {
  if (status === "BE_LOCKED") return "BE LOCKED";
  if (status === "NO_TRADE") return "NO TRADE";
  return status;
}

export function exitReasonLabel(reason: string | null | undefined): string {
  const raw = String(reason ?? "").toUpperCase().replace(/\s+/g, "_");
  if (!raw) return "—";
  if (raw === "TP" || raw === "TP_2.5R" || raw === "TARGET" || raw === "TP2.5R") return "TP 2.5R";
  if (raw === "SL" || raw === "STOP" || raw === "STOP_LOSS") return "SL";
  if (raw === "BE" || raw === "BREAKEVEN" || raw === "BE_LOCKED") return "BE";
  if (raw === "EOD" || raw === "SESSION_END" || raw === "FLATTEN") return "EOD";
  return reason ?? "—";
}

export function liveBlockers(status: McxStatusView): string[] {
  const blockers: string[] = [];
  if (!status.connected) blockers.push("The Droplet is not connected yet.");
  if (!status.live_ready) blockers.push("Live trading is not marked ready on the server.");
  if (!status.upstox_token.connected) blockers.push("Today's Upstox token is not connected.");
  if (!status.upstox_token.mcx_orders_enabled) blockers.push("MCX order placement is not enabled on this token.");
  return blockers;
}

export function isUnconfiguredStatus(httpStatus: number, message = ""): boolean {
  if (httpStatus === 404 || httpStatus === 410 || httpStatus === 501 || httpStatus === 502 || httpStatus === 503) {
    return true;
  }
  return /not found|unconfigured|not deployed|droplet|econnrefused|can't reach/i.test(message);
}
