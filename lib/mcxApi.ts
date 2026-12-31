import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, request } from "./client";
import {
  emptyStatus,
  isUnconfiguredStatus,
  normalizeStatus,
  normalizeMcxAlerts,
  normalizeTrades,
  normalizePaperLedger,
  type McxMode,
  type McxAlert,
  type McxStatusView,
  type McxTrade,
  type McxTradesResponse,
} from "./mcxModel";

// ─────────────────────────────────────────────────────────────────────────────
// Auto MCX talks to NSE-Dashboard `/api/mcx/*`. A Droplet URL can override that
// origin when EXPO_PUBLIC_MCX_URL is set. Until either host answers, the screen
// stays up with a waiting banner instead of throwing.
// ─────────────────────────────────────────────────────────────────────────────

export const MCX_BASE = (process.env.EXPO_PUBLIC_MCX_URL || "").replace(/\/+$/, "");

export const mcxKeys = {
  status: ["mcx", "status"] as const,
  trades: ["mcx", "trades"] as const,
  paperTrades: ["mcx", "paper-trades"] as const,
  alerts: ["mcx", "alerts"] as const,
};

function waitingReason(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return "Waiting for Droplet connection";
    if (isUnconfiguredStatus(error.status, error.message)) return "Waiting for Droplet connection";
    return error.message || "Waiting for Droplet connection";
  }
  if (error instanceof Error && error.message) return error.message;
  return "Waiting for Droplet connection";
}

async function mcxRequest<T>(
  path: string,
  opts: { params?: Record<string, unknown>; method?: "GET" | "POST"; body?: unknown; timeoutMs?: number } = {},
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 15_000;
  if (MCX_BASE) {
    try {
      return await request<T>(path, { ...opts, timeoutMs, base: MCX_BASE, sendAuth: true });
    } catch (dropletError) {
      try {
        return await request<T>(path, { ...opts, timeoutMs });
      } catch {
        throw dropletError;
      }
    }
  }
  return request<T>(path, { ...opts, timeoutMs });
}

// Push uses the authenticated Vercel proxy explicitly. Do not forward device
// tokens to the optional Droplet override or repeat a broadcast on fallback.
export async function registerMcxPushToken(body: { token: string; platform: "android"; device_name: string }): Promise<void> {
  const result = await request<{ ok: boolean; token_count: number }>("/api/mcx/push-token", {
    method: "POST", body, timeoutMs: 15_000,
  });
  if (result?.ok !== true) throw new Error("The server did not confirm push registration.");
}

export async function sendMcxTestPush(): Promise<void> {
  const result = await request<{ ok?: boolean }>("/api/mcx/push-test", { method: "POST", timeoutMs: 15_000 });
  if (result?.ok === false) throw new Error("The server rejected the test push.");
}

export async function fetchMcxStatus(): Promise<McxStatusView> {
  try {
    const body = await mcxRequest<unknown>("/api/mcx/status");
    return normalizeStatus(body);
  } catch (error) {
    return emptyStatus(waitingReason(error));
  }
}

export async function fetchMcxTrades(): Promise<McxTrade[]> {
  try {
    const body = await mcxRequest<McxTradesResponse | unknown>("/api/mcx/trades", {
      params: { symbol: "ALL" },
    });
    return normalizeTrades(body);
  } catch {
    return [];
  }
}

/** Read-only history of notifications already emitted by the server. */
export async function fetchMcxAlerts(): Promise<McxAlert[]> {
  const body = await request<unknown>("/api/mcx/alerts", { params: { limit: 20 }, timeoutMs: 15_000 });
  return normalizeMcxAlerts(body);
}

export function useMcxAlerts(enabled = true) {
  return useQuery({
    queryKey: mcxKeys.alerts,
    queryFn: fetchMcxAlerts,
    enabled,
    retry: false,
    staleTime: 8_000,
    refetchInterval: enabled ? 15_000 : false,
  });
}

export async function setMcxMode(mode: McxMode, confirmLive = false): Promise<unknown> {
  return mcxRequest("/api/mcx/mode", {
    method: "POST",
    body: mode === "LIVE" ? { mode, confirm_live: true } : { mode, confirm_live: confirmLive || undefined },
  });
}

export async function setMcxArmed(armed: boolean): Promise<unknown> {
  return mcxRequest("/api/mcx/arm", { method: "POST", body: { armed } });
}

export async function killMcx(): Promise<void> {
  // A timeout can mean the command actually reached the broker. Never
  // retry this write through the fallback origin, or implicitly repeat it.
  const result = await request<{ ok?: boolean }>("/api/mcx/kill", {
    method: "POST", body: { confirm: true }, timeoutMs: 15_000,
    ...(MCX_BASE ? { base: MCX_BASE, sendAuth: true } : {}),
  });
  if (result?.ok !== true) throw new Error("The server did not confirm receipt of the kill request.");
}

export function useMcxStatus(enabled = true) {
  return useQuery({
    queryKey: mcxKeys.status,
    queryFn: fetchMcxStatus,
    enabled,
    retry: false,
    staleTime: 8_000,
    refetchInterval: enabled ? 12_000 : false,
  });
}

export async function fetchMcxPaperTrades(): Promise<McxTrade[]> {
  const body = await mcxRequest<unknown>("/api/mcx/trades", {
    params: { symbol: "ALL", mode: "PAPER" },
  });
  return normalizePaperLedger(body);
}

export function useMcxPaperTrades(enabled = true) {
  return useQuery({
    queryKey: mcxKeys.paperTrades,
    queryFn: fetchMcxPaperTrades,
    enabled,
    retry: false,
    staleTime: 15_000,
    refetchInterval: enabled ? 20_000 : false,
  });
}

export function useMcxTrades(enabled = true) {
  return useQuery({
    queryKey: mcxKeys.trades,
    queryFn: fetchMcxTrades,
    enabled,
    retry: false,
    staleTime: 15_000,
    refetchInterval: enabled ? 20_000 : false,
  });
}

function useInvalidateMcx() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: mcxKeys.status }),
      qc.invalidateQueries({ queryKey: mcxKeys.trades }),
      qc.invalidateQueries({ queryKey: mcxKeys.paperTrades }),
    ]);
}

export function useMcxMode() {
  const invalidate = useInvalidateMcx();
  return useMutation({
    mutationFn: ({ mode, confirmLive }: { mode: McxMode; confirmLive?: boolean }) =>
      setMcxMode(mode, Boolean(confirmLive)),
    onSuccess: () => invalidate(),
  });
}

export function useMcxArm() {
  const invalidate = useInvalidateMcx();
  return useMutation({
    mutationFn: (armed: boolean) => setMcxArmed(armed),
    onSuccess: () => invalidate(),
  });
}

export function useMcxKill() {
  const invalidate = useInvalidateMcx();
  return useMutation({
    mutationFn: () => killMcx(),
    retry: false,
    onSettled: () => invalidate(),
  });
}
