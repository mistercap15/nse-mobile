import { useEffect, useState } from "react";
import { AppState } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";
import { flowPollIntervalMs, pollIntervalMs, type FlowPath } from "./boardGeometry";

// Live Board is a separate host from the NSE dashboard. The PIN session is
// not a board key, and a board key is not a session — they never share a header.

const DEFAULT_BOARD_URL = "https://168-144-220-111.sslip.io";
const STORE_KEY = "nserank.boardKey";

export const BOARD_URL = (process.env.EXPO_PUBLIC_BOARD_URL || DEFAULT_BOARD_URL).replace(/\/+$/, "");

export function envBoardKey(): string {
  return (process.env.EXPO_PUBLIC_BOARD_KEY || "").trim();
}

let memory: string | null = null;
let memoryLoaded = false;

export async function loadBoardKey(): Promise<string> {
  const env = envBoardKey();
  if (env) return env;
  if (!memoryLoaded) {
    try {
      memory = (await SecureStore.getItemAsync(STORE_KEY))?.trim() || null;
    } catch {
      memory = null;
    }
    memoryLoaded = true;
  }
  return memory ?? "";
}

export async function saveBoardKey(key: string): Promise<void> {
  const trimmed = key.trim();
  memory = trimmed || null;
  memoryLoaded = true;
  if (envBoardKey()) return;
  if (!trimmed) {
    await clearBoardKey();
    return;
  }
  await SecureStore.setItemAsync(STORE_KEY, trimmed);
}

export async function clearBoardKey(): Promise<void> {
  memory = null;
  memoryLoaded = true;
  if (envBoardKey()) return;
  try {
    await SecureStore.deleteItemAsync(STORE_KEY);
  } catch {
    // Already gone.
  }
}

export class BoardError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "BoardError";
    this.status = status;
  }
}

export type BoardErrorKind = "auth" | "offline" | "empty" | "other";

export function boardErrorInfo(error: unknown): { kind: BoardErrorKind; message: string } {
  if (error instanceof BoardError) {
    if (error.status === 401) return { kind: "auth", message: "That board key was rejected." };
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
  const key = await loadBoardKey();
  if (!key) throw new BoardError("Enter a board key.", 401);
  const url = new URL(path, BOARD_URL);
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v) url.searchParams.set(k, v);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      headers: { Accept: "application/json", "X-Board-Key": key },
      signal: controller.signal,
    });
  } catch (err) {
    const message = err instanceof Error && err.name === "AbortError" ? "The request timed out." : "Network request failed";
    throw new BoardError(message, 0);
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) throw new BoardError("That board key was rejected.", 401);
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

export function fetchBoard(): Promise<BoardPayload> {
  return boardFetch<BoardPayload>("/api/board");
}

export function fetchFlow(): Promise<FlowPayload> {
  return boardFetch<FlowPayload>("/api/board/flow", { step: "2" });
}

export function fetchSymbol(symbol: string): Promise<SymbolPayload> {
  return boardFetch<SymbolPayload>(`/api/symbol/${encodeURIComponent(symbol)}`);
}

function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => setActive(next === "active"));
    return () => sub.remove();
  }, []);
  return active;
}

export function useBoardKey(): UseQueryResult<string> {
  return useQuery({
    queryKey: ["live-board", "key"],
    queryFn: loadBoardKey,
    staleTime: Infinity,
  });
}

function useBoardPolling(enabled: boolean) {
  const board = useQuery({
    queryKey: ["live-board", "snapshot"],
    queryFn: fetchBoard,
    enabled,
    staleTime: 4_000,
    refetchInterval: enabled ? (q) => pollIntervalMs(q.state.data?.market_state) : false,
  });
  const flow = useQuery({
    queryKey: ["live-board", "flow"],
    queryFn: fetchFlow,
    enabled,
    staleTime: 10_000,
    refetchInterval: enabled ? (q) => flowPollIntervalMs(q.state.data?.market_state) : false,
  });
  return { board, flow };
}

/** Polls only while this screen is focused and the app is in the foreground. */
export function useLiveBoard() {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const keyQ = useBoardKey();
  const key = keyQ.data ?? "";
  const enabled = keyQ.isSuccess && key.length > 0 && focused && appActive;
  const { board, flow } = useBoardPolling(enabled);
  return { keyQ, key, board, flow, polling: enabled };
}

export function useBoardSymbol(symbol: string) {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const keyQ = useBoardKey();
  const key = keyQ.data ?? "";
  const enabled = keyQ.isSuccess && key.length > 0 && focused && appActive && symbol.length > 0;
  const query = useQuery({
    queryKey: ["live-board", "symbol", symbol],
    queryFn: () => fetchSymbol(symbol),
    enabled,
    staleTime: 4_000,
    refetchInterval: enabled ? (q) => pollIntervalMs(q.state.data?.market_state) : false,
  });
  return { keyQ, key, query };
}
