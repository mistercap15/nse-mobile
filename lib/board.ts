import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";
import { flowPollIntervalMs, pollIntervalMs, type FlowPath } from "./boardGeometry";
import type { ActionsPayload } from "./actions";
import { normalizePaperTest, type PaperTestPayload } from "./papertest";
import { msUntilMinuteMark } from "./schedule";
import type { SignalsPayload } from "./signals";
import type { LiquidityLevel, NearestZone, PriceZone, StructureMark, ZoneEntry } from "./zones";

// Live Board is a separate host from the NSE dashboard. The board is public;
// the PIN session is only for the dashboard and is never sent here.

const DEFAULT_BOARD_URL = "https://168-144-220-111.sslip.io";

export const BOARD_URL = (process.env.EXPO_PUBLIC_BOARD_URL || DEFAULT_BOARD_URL).replace(/\/+$/, "");

export class BoardError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "BoardError";
    this.status = status;
  }
}

export type BoardErrorKind = "offline" | "empty" | "other";

export function boardErrorInfo(error: unknown): { kind: BoardErrorKind; message: string } {
  if (error instanceof BoardError) {
    if (error.status === 0) {
      return { kind: "offline", message: "Can't reach the Live Board. Check the connection and try again." };
    }
    if (error.status === 503) {
      return { kind: "empty", message: "No session yet. The market may be closed." };
    }
    return { kind: "other", message: error.message || "Live Board request failed." };
  }
  if (error instanceof Error && /abort|network|fetch|internet|offline/i.test(error.message)) {
    return { kind: "offline", message: "Can't reach the Live Board. Check the connection and try again." };
  }
  return { kind: "offline", message: "Can't reach the Live Board. Check the connection and try again." };
}

export interface BoardRow {
  symbol: string;
  sector: string | null;
  ltp: number | null;
  open: number | null;
  prev_close: number | null;
  change_pct: number | null;
  day_change_pct: number | null;
  strength: number | null;
  efficiency: number | null;
  choppy: boolean;
  day_high: number | null;
  day_low: number | null;
  vwap: number | null;
  vwap_pos: "above" | "below" | "at" | null;
  oi: number | null;
  prev_oi: number | null;
  oi_chg: number | null;
  oi_chg_pct: number | null;
  oi_tag: string | null;
  fut_ltp: number | null;
  fut_premium: number | null;
  rank?: number;
}

export interface IndexQuote {
  ltp: number | null;
  prev_close: number | null;
  change: number | null;
  change_pct: number | null;
}

export interface BoardPayload {
  asof: string;
  session: string;
  mode: string;
  market_state: string;
  replay_time: string | null;
  indices: { nifty: IndexQuote | null; banknifty: IndexQuote | null };
  counts: {
    universe: number;
    ranked: number;
    bullish: number;
    bearish: number;
    choppy: number;
    skipped: number;
  };
  picks: { bullish: BoardRow[]; bearish: BoardRow[] };
  bullish: BoardRow[];
  bearish: BoardRow[];
  choppy_count: number;
}

export interface FlowPayload {
  asof: string;
  session: string;
  mode: string;
  market_state: string;
  unit: string;
  step_minutes: number;
  minutes: string[];
  funnel: { universe: number; shortlist: number };
  series: FlowPath[];
}

export interface Candle5m {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  oi: number | null;
}

export interface SymbolPayload {
  symbol: string;
  sector: string | null;
  asof: string;
  session: string;
  mode: string;
  market_state: string;
  replay_time: string | null;
  quote: BoardRow | null;
  board_side: "bullish" | "bearish" | null;
  board_rank: number | null;
  vwap: number | null;
  day_high: number | null;
  day_low: number | null;
  day_open: number | null;
  prev_close: number | null;
  oi: number | null;
  prev_oi: number | null;
  oi_chg: number | null;
  fut_ltp: number | null;
  fut_premium: number | null;
  candles_5m: Candle5m[];
  tradingview: string;
}

async function boardFetch<T>(path: string, params?: Record<string, string>): Promise<T> {
  const url = new URL(path, BOARD_URL);
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v) url.searchParams.set(k, v);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
  } catch (err) {
    const message = err instanceof Error && err.name === "AbortError" ? "The request timed out." : "Network request failed";
    throw new BoardError(message, 0);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    let detail = "";
    try {
      const body = (await res.json()) as { detail?: string; error?: string };
      detail = body.detail || body.error || "";
    } catch {
      detail = "";
    }
    throw new BoardError(detail || `Live Board request failed (${res.status}).`, res.status);
  }
  return (await res.json()) as T;
}

export function fetchHealth(): Promise<{ ok: boolean; market_state: string; time: string }> {
  return boardFetch("/api/health");
}

export function fetchBoard(): Promise<BoardPayload> {
  return boardFetch<BoardPayload>("/api/board");
}

export function fetchFlow(): Promise<FlowPayload> {
  return boardFetch<FlowPayload>("/api/board/flow", { step: "2" });
}

export function fetchSymbol(symbol: string): Promise<SymbolPayload> {
  return boardFetch<SymbolPayload>(`/api/symbol/${encodeURIComponent(symbol)}`);
}

export interface ZonesBoardRow {
  symbol: string;
  side: string;
  rank: number;
  ltp: number | null;
  nearest_zone: NearestZone | null;
  entry_flag: boolean;
  entry: ZoneEntry | null;
}

export interface ZonesBoardPayload {
  asof?: string;
  symbols: ZonesBoardRow[];
}

export interface SymbolZonesPayload {
  symbol: string;
  ltp: number | null;
  /** Deepest untouched zones. Absent on an older server; null when none was found. */
  buy_zone?: { kind?: string; t?: string; top: number; bottom: number; mid?: number; members?: number } | null;
  sell_zone?: { kind?: string; t?: string; top: number; bottom: number; mid?: number; members?: number } | null;
  candles_5m: { t: string; o: number; h: number; l: number; c: number }[];
  order_blocks: PriceZone[];
  fvgs: PriceZone[];
  liquidity: LiquidityLevel[];
  structure: StructureMark[];
  entry_flag: boolean;
  entry: ZoneEntry | null;
}

export function fetchZonesBoard(): Promise<ZonesBoardPayload> {
  return boardFetch<ZonesBoardPayload>("/api/zones/board", { tf: "5m" });
}

export function fetchSymbolZones(symbol: string): Promise<SymbolZonesPayload> {
  return boardFetch<SymbolZonesPayload>(`/api/zones/${encodeURIComponent(symbol)}`, { tf: "5m" });
}

export function fetchSignals(): Promise<SignalsPayload> {
  return boardFetch<SignalsPayload>("/api/signals");
}

export function fetchActions(): Promise<ActionsPayload> {
  return boardFetch<ActionsPayload>("/api/actions");
}

/** Missing on an older server. A 404 is an empty scorecard, not a failed screen. */
export async function fetchPaperTest(): Promise<PaperTestPayload | null> {
  try {
    return normalizePaperTest(await boardFetch<unknown>("/api/papertest"));
  } catch (err) {
    if (err instanceof BoardError && (err.status === 404 || err.status === 501)) return null;
    throw err;
  }
}

let memorySignals: SignalsPayload | undefined;
let memoryActions: ActionsPayload | undefined;
let memoryPaper: PaperTestPayload | null | undefined;

export function cachedSignals(): SignalsPayload | undefined {
  return memorySignals;
}

export function cachedActions(): ActionsPayload | undefined {
  return memoryActions;
}

export function cachedPaperTest(): PaperTestPayload | null | undefined {
  return memoryPaper;
}

const ZONES_POLL_MS = 60_000;
let memoryZones: ZonesBoardPayload | undefined;
const memorySymbolZones = new Map<string, SymbolZonesPayload>();

export function cachedZonesBoard(): ZonesBoardPayload | undefined {
  return memoryZones;
}

function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => setActive(next === "active"));
    return () => sub.remove();
  }, []);
  return active;
}

/** Just the open/closed flag, for the Research entry's live dot. */
export function useBoardMarket() {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const enabled = focused && appActive;
  return useQuery({
    queryKey: ["live-board", "health"],
    queryFn: fetchHealth,
    enabled,
    staleTime: 30_000,
    refetchInterval: enabled ? (q) => pollIntervalMs(q.state.data?.market_state) : false,
  });
}

const BOARD_GC_MS = 30 * 60_000;

// Survives leaving the screen. The query cache does too; this covers the
// first paint if the observer remounts before it has read the cache.
let memoryBoard: BoardPayload | undefined;
let memoryFlow: FlowPayload | undefined;

export function cachedBoard(): BoardPayload | undefined {
  return memoryBoard;
}

export function cachedFlow(): FlowPayload | undefined {
  return memoryFlow;
}

function useBoardPolling(polling: boolean) {
  const board = useQuery({
    queryKey: ["live-board", "snapshot"],
    queryFn: async () => {
      const next = await fetchBoard();
      memoryBoard = next;
      return next;
    },
    enabled: true,
    staleTime: 4_000,
    gcTime: BOARD_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: () => memoryBoard,
    refetchInterval: polling ? (q) => pollIntervalMs(q.state.data?.market_state) : false,
  });
  const flow = useQuery({
    queryKey: ["live-board", "flow"],
    queryFn: async () => {
      const next = await fetchFlow();
      memoryFlow = next;
      return next;
    },
    enabled: true,
    staleTime: 10_000,
    gcTime: BOARD_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: () => memoryFlow,
    refetchInterval: polling ? (q) => flowPollIntervalMs(q.state.data?.market_state) : false,
  });
  return { board, flow };
}

/** The day's trade ideas. Shared with the stock chart, and cached like the board. */
export function useBoardSignals(polling: boolean) {
  return useQuery({
    queryKey: ["live-board", "signals"],
    queryFn: async () => {
      const next = await fetchSignals();
      memorySignals = next;
      return next;
    },
    enabled: true,
    staleTime: 4_000,
    gcTime: BOARD_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: () => memorySignals,
    refetchInterval: polling ? () => msUntilMinuteMark() : false,
  });
}

/** Polls only while this screen is focused, the app is in front, and no chart is covering it. */
export function useLiveBoard(engaged = true) {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const enabled = focused && appActive && engaged;
  const { board, flow } = useBoardPolling(enabled);
  return { board, flow, polling: enabled };
}

/** Actions, signals and zones share one clock: about five seconds after each minute. */
export function useActions(engaged = true) {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const polling = focused && appActive && engaged;
  return useQuery({
    queryKey: ["live-board", "actions"],
    queryFn: async () => {
      const next = await fetchActions();
      memoryActions = next;
      return next;
    },
    enabled: true,
    staleTime: 50_000,
    gcTime: BOARD_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: () => memoryActions,
    refetchInterval: polling ? () => msUntilMinuteMark() : false,
  });
}

/** Scorecard for the paper test. Hidden when the route is not deployed yet. */
export function usePaperTest(engaged = true) {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const polling = focused && appActive && engaged;
  return useQuery({
    queryKey: ["live-board", "papertest"],
    queryFn: async () => {
      const next = await fetchPaperTest();
      memoryPaper = next;
      return next;
    },
    enabled: true,
    staleTime: 50_000,
    gcTime: BOARD_GC_MS,
    retry: (count, err) => !(err instanceof BoardError && (err.status === 404 || err.status === 501)) && count < 1,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: () => memoryPaper,
    refetchInterval: polling ? () => msUntilMinuteMark() : false,
  });
}

/** Trade ideas. Same minute clock as actions, while this screen is in front. */
export function useTradeIdeas(engaged = true) {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const polling = focused && appActive && engaged;
  const signals = useBoardSignals(polling);
  return { signals, polling };
}

/** Zone chips for the ranked names. At most once a minute, and never a fresh loader. */
export function useZonesBoard(engaged = true) {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const polling = focused && appActive && engaged;
  return useQuery({
    queryKey: ["live-board", "zones-board"],
    queryFn: async () => {
      const next = await fetchZonesBoard();
      memoryZones = next;
      return next;
    },
    enabled: true,
    staleTime: ZONES_POLL_MS,
    gcTime: BOARD_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: () => memoryZones,
    refetchInterval: polling ? () => msUntilMinuteMark() : false,
  });
}

export function useSymbolZones(symbol: string) {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const enabled = focused && appActive && symbol.length > 0;
  return useQuery({
    queryKey: ["live-board", "zones", symbol],
    queryFn: async () => {
      const next = await fetchSymbolZones(symbol);
      memorySymbolZones.set(symbol, next);
      return next;
    },
    enabled,
    staleTime: ZONES_POLL_MS,
    gcTime: BOARD_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: () => memorySymbolZones.get(symbol),
    refetchInterval: enabled ? () => msUntilMinuteMark() : false,
  });
}

export function useBoardSymbol(symbol: string) {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const enabled = focused && appActive && symbol.length > 0;
  const query = useQuery({
    queryKey: ["live-board", "symbol", symbol],
    queryFn: () => fetchSymbol(symbol),
    enabled,
    staleTime: 4_000,
    refetchInterval: enabled ? (q) => pollIntervalMs(q.state.data?.market_state) : false,
  });
  return { query };
}
