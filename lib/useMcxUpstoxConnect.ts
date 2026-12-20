import { useCallback, useState } from "react";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useQueryClient } from "@tanstack/react-query";
import { API_BASE } from "./config";
import { peekSession, saveSession } from "./session";
import { queryKeys } from "./queries";
import { mcxKeys } from "./mcxApi";
import { useUpstoxConnect } from "./useUpstoxConnect";

const RETURN_URL = Linking.createURL("upstox/connected");

async function resolveLoginUrl(loginUrl: string): Promise<string> {
  const absolute = loginUrl.startsWith("http")
    ? loginUrl
    : `${API_BASE}${loginUrl.startsWith("/") ? "" : "/"}${loginUrl}`;

  // A dashboard login endpoint returns `{ url }`; a ready-made Upstox URL is opened as-is.
  if (/\/api\/upstox\//.test(absolute) || /mobile-login/.test(absolute)) {
    const join = absolute.includes("?") ? "&" : "?";
    const href = /[?&]return=/.test(absolute)
      ? absolute
      : `${absolute}${join}return=${encodeURIComponent(RETURN_URL)}`;
    const res = await fetch(href, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${peekSession() ?? ""}`,
      },
    });
    if (!res.ok) throw new Error(`Couldn't start the Upstox login (${res.status}).`);
    const body = (await res.json()) as { url?: string };
    if (!body.url) throw new Error("Upstox login URL was missing.");
    return body.url;
  }
  return absolute;
}

/**
 * Daily MCX token connect. Prefers the Droplet-provided `login_url`, then the
 * existing dashboard Upstox hand-off.
 */
export function useMcxUpstoxConnect() {
  const fallback = useUpstoxConnect();
  const qc = useQueryClient();
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(
    async (loginUrl?: string | null) => {
      if (!loginUrl) {
        await fallback.connect();
        await qc.invalidateQueries({ queryKey: mcxKeys.status });
        return;
      }

      setConnecting(true);
      setError(null);
      try {
        const url = await resolveLoginUrl(loginUrl);
        const result = await WebBrowser.openAuthSessionAsync(url, RETURN_URL);
        if (result.type === "cancel" || result.type === "dismiss") return;
        if (result.type !== "success") throw new Error("Upstox login didn't complete.");

        const { queryParams } = Linking.parse(result.url);
        const returnedError = queryParams?.error;
        if (typeof returnedError === "string" && returnedError) throw new Error(returnedError);

        const session = queryParams?.session;
        if (typeof session === "string" && session) {
          await saveSession(session);
        }
        await qc.invalidateQueries();
        qc.removeQueries({ queryKey: queryKeys.swingLow(false) });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Upstox connection failed.");
      } finally {
        setConnecting(false);
      }
    },
    [fallback, qc],
  );

  return {
    connect,
    connecting: connecting || fallback.connecting,
    error: error ?? fallback.error,
    clearError: () => {
      setError(null);
      fallback.clearError();
    },
  };
}
