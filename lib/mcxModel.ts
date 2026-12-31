// ─────────────────────────────────────────────────────────────────────────────
// Auto MCX payload shaping. Pure functions so a missing Droplet, a partial
// status body, or a mixed paper/live ledger never crashes the screen.
// ─────────────────────────────────────────────────────────────────────────────

export type McxMode = "OFF" | "PAPER" | "LIVE";
export type McxSymbol = "GOLDM" | "SILVERM";
export type McxBias = "LONG" | "SHORT" | "NO_TRADE";
export type McxIdeaStatus = "WAITING" | "TRIGGERED" | "OPEN" | "BE_LOCKED" | "CLOSED" | "NO_TRADE" | "TOO_LATE" | "NO_DATA" | "NOT_STARTED" | "UNAVAILABLE";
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
  "Wait for a completed 15-minute candle to close above the prior-day high (long) or below the prior-day low (short).",
  "Entry reference is the next candle open; risk must be positive and no more than one daily ATR. No new entries after 21:00 IST.",
  "Initial stop is 0.35× daily ATR(14) beyond the breakout level, not the entry.",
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
  const raw = String(value ?? "").toUpperCase().replace(/[\s-]+/g, "_");
  // The Python worker exposes watching/triggered/too_late/etc. Do not
  // collapse a confirmed close or terminal state into a generic "waiting".
  switch (raw) {
    case "TRIGGERED":
    case "SIGNAL_PENDING_ENTRY": return "TRIGGERED";
    case "OPEN":
    case "BE_LOCKED":
    case "CLOSED":
    case "NO_TRADE":
    case "NO_DATA":
    case "NOT_STARTED":
    case "UNAVAILABLE": return raw;
    case "NO_ENTRY_TOO_LATE":
    case "TOO_LATE": return "TOO_LATE";
    case "PENDING":
    case "WAITING":
    case "WATCHING": return "WAITING";
    case "KILLED": return "CLOSED";
    default: return "UNAVAILABLE";
  }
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
    entry_price: asNum(row.entry_price ?? row.entry),
    stop_price: asNum(row.stop_price ?? row.stop),
    unrealized_pnl: asNum(row.unrealized_pnl ?? row.pnl),
    be_locked: asBool(row.be_locked) || asBool(row.be_armed) || asIdeaStatus(row.status) === "BE_LOCKED",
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
  if (!row || !["PAPER", "OFF", "LIVE"].includes(String(row.mode ?? "").toUpperCase()) || !Array.isArray(row.ideas)) {
    return emptyStatus(waitingReason ?? "Waiting for Droplet connection");
  }

  const ideasRaw = Array.isArray(row.ideas) ? row.ideas : [];
  const bySymbol = new Map<McxSymbol, McxIdea>();
  for (const item of ideasRaw) {
    const symbol = asSymbol(asRecord(item)?.symbol);
    if (symbol) bySymbol.set(symbol, normalizeIdea(item, symbol));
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
    id: asString(row.id) ?? (typeof row.id === "number" && Number.isFinite(row.id) ? String(row.id) : `${symbol}-${index}`),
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
  if (status === "TRIGGERED") return "CONFIRMED";
  return status.replace(/_/g, " ");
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

// Manual dashboard view. These are signal states, never a broker fill or order.
// The backend supplies the plan and owns confirmation; the handset only
// interprets it. Never turn a price touch or a notification into confirmation.
export type McxManualStage =
  | "WAITING" | "CONFIRMED" | "TRACKING" | "BREAKEVEN" | "CLOSED"
  | "NO_TRADE" | "TOO_LATE" | "UPCOMING" | "STALE" | "UNAVAILABLE";

export interface McxManualCall {
  stage: McxManualStage;
  label: string;
  detail: string;
  side: "BUY" | "SELL" | null;
  showLevels: boolean;
  referenceEntry: number | null;
  stop: number | null;
  target: number | null;
  breakeven: number | null;
  indicative: boolean;
}

const MCX_FRESH_MS = 20 * 60_000;

export function mcxSessionDate(now: number): string {
  return new Date(now + 330 * 60_000).toISOString().slice(0, 10);
}

export function isMcxWorkerFresh(status: McxStatusView, now: number): boolean {
  const tick = status.last_tick_at;
  if (!status.connected || !tick || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(tick)) return false;
  const age = now - Date.parse(tick);
  return Number.isFinite(age) && age >= -60_000 && age <= MCX_FRESH_MS;
}

function positive(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

export function manualMcxCall(status: McxStatusView, idea: McxIdea, now: number): McxManualCall {
  const side = idea.bias === "LONG" ? "BUY" : idea.bias === "SHORT" ? "SELL" : null;
  const pos = idea.open_position;
  const tracking = idea.status === "OPEN" || idea.status === "BE_LOCKED";
  const referenceEntry = tracking ? pos?.entry_price ?? null : idea.trigger_price;
  const stop = tracking ? pos?.stop_price ?? idea.stop_price : idea.stop_price;
  const target = idea.target_price;
  const breakeven = idea.be_price;
  const validLevels = Boolean(side && idea.contract && positive(referenceEntry) && positive(stop) &&
    positive(target) && positive(breakeven) &&
    (side === "BUY" ? target > referenceEntry : target < referenceEntry) &&
    (tracking ? (side === "BUY" ? stop <= referenceEntry : stop >= referenceEntry)
      : (side === "BUY" ? stop < referenceEntry : stop > referenceEntry)) &&
    (side === "BUY" ? breakeven > referenceEntry && breakeven < target : breakeven < referenceEntry && breakeven > target));
  const session = status.session_date;
  const today = mcxSessionDate(now);
  const build = (stage: McxManualStage, label: string, detail: string, showLevels = false): McxManualCall => ({
    stage, label, detail, side: showLevels ? side : null, showLevels,
    referenceEntry: showLevels ? referenceEntry : null,
    stop: showLevels ? stop : null, target: showLevels ? target : null,
    breakeven: showLevels ? breakeven : null, indicative: !tracking,
  });

  if (!status.connected || !session || !/^\d{4}-\d{2}-\d{2}$/.test(session)) {
    return build("UNAVAILABLE", "Feed unavailable", "No verified session data. Refresh before relying on any setup.");
  }
  if (session < today) return build("STALE", "Previous session", "These are not today's trading levels.");
  if (status.mode !== "PAPER") return build("UNAVAILABLE", "Manual feed not confirmed", "The server is not in PAPER mode. Do not assume automated execution is disabled.");
  if (idea.status === "CLOSED") return build("CLOSED", "Setup finished", "The strategy has exited. No fresh entry from this setup.");
  if (idea.status === "TOO_LATE") return build("TOO_LATE", "Entry window closed", "The strategy no longer permits a new entry this session.");
  if (idea.status === "NO_TRADE") return build("NO_TRADE", "No trade", "The strategy has no qualifying setup for this session.");
  if (idea.status === "UNAVAILABLE") return build("UNAVAILABLE", "Setup unavailable", "No validated plan is available.");
  if (!validLevels) return build("UNAVAILABLE", "Waiting for valid levels", "The contract or strategy prices are incomplete.");
  if (tracking && (!pos || (pos.side === "LONG" ? side !== "BUY" : pos.side === "SHORT" ? side !== "SELL" : true))) {
    return build("UNAVAILABLE", "Tracking data incomplete", "The strategy entry cannot be verified.");
  }
  if (session > today) return build("UPCOMING", "Upcoming session", "Plan only. Wait for the session and a confirmed 15-minute close.", !tracking);
  if (!isMcxWorkerFresh(status, now)) {
    return build("STALE", "Awaiting fresh data", "Reference plan only. Do not treat an old snapshot as an active signal.", !tracking);
  }
  if (idea.status === "NO_DATA" || idea.status === "NOT_STARTED") {
    return build("WAITING", "Waiting for session data", "Plan only. The server has not reported a completed trading candle.", true);
  }
  if (idea.status === "TRIGGERED") {
    // The server's "triggered" state is a completed candle beyond the
    // threshold, but the next candle open and risk check are still pending.
    const ist = new Date(now + 330 * 60_000);
    if (ist.getUTCHours() * 60 + ist.getUTCMinutes() > 21 * 60 + 1) {
      return build("TOO_LATE", "Entry window closed", "The strategy's latest next-candle entry is 21:00 IST.");
    }
    return build("CONFIRMED", "Breakout confirmed", "Next 15-minute candle open is the entry reference. Check the alert time and current broker quote; the actual entry and risk check are not yet verified.", true);
  }
  if (tracking) {
    if (pos?.be_locked || idea.status === "BE_LOCKED") {
      return build("BREAKEVEN", "Breakeven signalled", "Strategy stop moved to its reference entry. Only manage your own position if you actually entered; use your own fill for breakeven.", true);
    }
    return build("TRACKING", "Strategy tracking", "Reference entry from the strategy, not your broker fill. Do not treat this as a fresh entry alert.", true);
  }
  const direction = side === "BUY" ? "above" : "below";
  return build("WAITING", "Awaiting confirmation", `Wait for a completed 15-minute candle to close ${direction} the breakout level. A price touch is not confirmation.`, true);
}

export type McxAlertEvent = "PLAN_ARMED" | "ENTRY_TRIGGERED" | "MOVE_SL_BREAKEVEN" | "EXIT_SIGNAL";
export interface McxAlert {
  id: string;
  event: McxAlertEvent;
  symbol: McxSymbol | null;
  timestamp: string | null;
  message: string | null;
}

export function normalizeMcxAlerts(raw: unknown): McxAlert[] {
  const row = asRecord(raw);
  const data = asRecord(row?.data);
  const list = Array.isArray(raw) ? raw : Array.isArray(row?.alerts) ? row.alerts : Array.isArray(data?.alerts) ? data.alerts : Array.isArray(row?.data) ? row.data : [];
  const alerts: McxAlert[] = [];
  const seen = new Set<string>();
  for (const [index, item] of list.entries()) {
    const entry = asRecord(item);
    if (!entry) continue;
    const payload = asRecord(entry.data) ?? asRecord(entry.payload) ?? {};
    const event = String(entry.event_type ?? payload.event_type ?? entry.event ?? entry.type ?? "").toUpperCase();
    if (!["PLAN_ARMED", "ENTRY_TRIGGERED", "MOVE_SL_BREAKEVEN", "EXIT_SIGNAL"].includes(event)) continue;
    const symbol = asSymbol(entry.symbol ?? payload.symbol);
    const timestamp = asString(entry.created_at ?? entry.timestamp ?? entry.sent_at ?? entry.ts ?? payload.timestamp);
    const message = asString(entry.body ?? entry.message ?? payload.body ?? payload.message ?? entry.title);
    const id = String(entry.id ?? entry.alert_id ?? `${event}-${symbol}-${timestamp ?? index}`);
    if (seen.has(id)) continue;
    seen.add(id);
    alerts.push({ id, event: event as McxAlertEvent, symbol, timestamp, message });
  }
  return alerts.slice(0, 20);
}

export function mcxAlertLabel(event: McxAlertEvent): string {
  switch (event) {
    case "PLAN_ARMED": return "Plan ready · not an entry";
    case "ENTRY_TRIGGERED": return "Entry signal · verify current setup";
    case "MOVE_SL_BREAKEVEN": return "Breakeven signal";
    case "EXIT_SIGNAL": return "Exit signal";
  }
}

/** Calculator from a user-entered broker quote, not a market data source or order. */
export function manualMcxQuoteLevels(
  call: McxManualCall, atr: number | null, entry: number,
): { risk: number; target: number; breakeven: number } | null {
  if (call.stage !== "CONFIRMED" || !call.side || !positive(call.stop) || !positive(atr) ||
      !Number.isFinite(entry) || entry <= 0) return null;
  const direction = call.side === "BUY" ? 1 : -1;
  const risk = (entry - call.stop) * direction;
  if (risk <= 0 || risk > atr) return null;
  const target = entry + direction * 2.5 * risk;
  const breakeven = entry + direction * 1.5 * risk;
  if (target <= 0 || breakeven <= 0) return null;
  return { risk, target, breakeven };
}


/** The status summary follows engine mode; the manual comparison must always
 * come from explicit PAPER ledger rows, even after automation is enabled. */
export function normalizePaperLedger(raw: unknown): McxTrade[] {
  const row = asRecord(raw);
  const list = Array.isArray(raw) ? raw : Array.isArray(row?.trades) ? row.trades : null;
  if (!list) throw new Error("Paper ledger response is unavailable.");
  const result: McxTrade[] = [];
  const seen = new Set<string>();
  for (const [index, item] of list.entries()) {
    const trade = asRecord(item);
    const mode = String(trade?.mode ?? "").toUpperCase();
    if (mode === "LIVE") continue;
    if (mode !== "PAPER" || !asSymbol(trade?.symbol)) {
      throw new Error("Paper ledger contains an unverified trade record.");
    }
    const normalized = normalizeTrade(item, index);
    if (!normalized) throw new Error("Paper ledger contains an invalid trade record.");
    if (!seen.has(normalized.id)) {
      seen.add(normalized.id);
      result.push(normalized);
    }
  }
  return result;
}

export interface McxPaperPerformance {
  closed: McxTrade[];
  total: number;
  wins: number;
  losses: number;
  flat: number;
  winRate: number | null;
  netPnl: number | null;
  todayPnl: number | null;
  missingPnl: number;
  missingSessionDate: number;
}

export function paperMcxPerformance(trades: McxTrade[], now: number): McxPaperPerformance {
  const today = mcxSessionDate(now);
  const closed = trades.filter((t) => t.mode === "PAPER" && t.exit_price != null);
  const scored = closed.filter((t) => t.net_pnl != null);
  const missingPnl = closed.length - scored.length;
  const missingSessionDate = closed.filter((t) => !t.session_date || !/^\d{4}-\d{2}-\d{2}$/.test(t.session_date)).length;
  const todayTrades = closed.filter((t) => t.session_date === today);
  const wins = scored.filter((t) => t.net_pnl! > 0).length;
  const losses = scored.filter((t) => t.net_pnl! < 0).length;
  const flat = scored.length - wins - losses;
  const sum = (rows: McxTrade[]) => Math.round(rows.reduce((acc, t) => acc + (t.net_pnl ?? 0), 0) * 100) / 100;
  return {
    closed, total: closed.length, wins, losses, flat,
    winRate: scored.length ? wins / scored.length * 100 : null,
    netPnl: missingPnl ? null : sum(closed),
    todayPnl: missingSessionDate || todayTrades.some((t) => t.net_pnl == null) ? null : sum(todayTrades),
    missingPnl, missingSessionDate,
  };
}

/** Kill is reserved for an explicitly reported live engine. In PAPER it
 * would stop the simulator, and in OFF the backend may not flatten orders. */
export function canRequestMcxKill(status: McxStatusView): boolean {
  return status.connected && status.mode === "LIVE";
}
