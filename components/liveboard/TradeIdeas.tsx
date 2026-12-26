import React from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Badge, Card } from "@/components/ui";
import { RiskRewardBar } from "@/components/visuals";
import { cachedSignals, useTradeIdeas } from "@/lib/board";
import { num } from "@/lib/format";
import {
  EMPTY_SIGNALS,
  filledTradeSummary,
  filterSignals,
  isSignalFinished,
  signalSideLabel,
  signalStatusLabel,
  signalsSummaryLine,
  tradeIdeasCardLine,
  type SignalFilter,
  type SignalsPayload,
  type TradeSignal,
} from "@/lib/signals";
import { Radius, Spacing, Type, useColors, type AppColors } from "@/lib/theme";

function statusColor(c: AppColors, status: string): string {
  if (status === "target hit" || status === "triggered" || status === "win" || status === "filled") return c.green;
  if (status === "stop hit" || status === "loss") return c.red;
  if (status === "pending" || status === "waiting_fill" || status === "confirming") return c.amber;
  return c.dim;
}

function SignalCard({ signal, onOpen }: { signal: TradeSignal; onOpen: (symbol: string) => void }) {
  const c = useColors();
  const long = signal.side !== "bearish";
  const sideColor = long ? c.green : c.red;
  const finished = isSignalFinished(signal.status);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${signal.symbol}`}
      onPress={() => onOpen(signal.symbol)}
      style={{ opacity: finished ? 0.5 : 1, marginTop: 8 }}
    >
      <Card stripe={sideColor} style={{ padding: Spacing.sm + 2, paddingLeft: Spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={{ color: c.text, fontSize: 15, fontWeight: "800", flex: 1 }} numberOfLines={1}>
            {signal.symbol}
          </Text>
          <Badge text={signalSideLabel(signal.side)} color={sideColor} small />
          <Badge text={signal.grade || "—"} color={c.accent} small />
          <Badge text={signalStatusLabel(signal.status)} color={statusColor(c, signal.status)} small />
        </View>
        <View style={{ marginTop: 10 }}>
          <RiskRewardBar
            sl={signal.stop}
            entry={signal.entry}
            t1={signal.target}
            rr={Number.isFinite(signal.rr) ? `${signal.rr.toFixed(2)}R` : null}
            side={long ? "LONG" : "SHORT"}
          />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 }}>
          <Level label="Entry" value={num(signal.entry, 2)} />
          <Level label="Stop" value={num(signal.stop, 2)} />
          <Level label="Target" value={num(signal.target, 2)} />
          <Level label="R:R" value={Number.isFinite(signal.rr) ? signal.rr.toFixed(2) : "—"} />
        </View>
        {signal.reason ? (
          <Text style={{ color: c.soft, fontSize: 12, lineHeight: 16, marginTop: 8 }} numberOfLines={2}>
            {signal.reason}
          </Text>
        ) : null}
      </Card>
    </Pressable>
  );
}

function Level({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={{ minWidth: 72 }}>
      <Text style={{ color: c.dim, fontSize: 9, fontWeight: "700", letterSpacing: 0.3 }}>{label.toUpperCase()}</Text>
      <Text style={{ color: c.text, fontSize: 13, fontWeight: "800", marginTop: 2, ...Type.numeric }}>{value}</Text>
    </View>
  );
}

/** Entry on the Live Board. Same card as the Research rows, not a header chip. */
export function TradeIdeasCard({ engaged = true }: { engaged?: boolean }) {
  const c = useColors();
  const router = useRouter();
  const { signals } = useTradeIdeas(engaged);
  const payload = signals.data ?? cachedSignals();
  const summary = payload ? tradeIdeasCardLine(payload.signals) : "Today's pullback setups";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Trade ideas"
      onPress={() => router.push("/research/trade-ideas" as never)}
      style={{ marginTop: Spacing.md }}
    >
      {({ pressed }) => (
        <Card style={{ padding: Spacing.md, opacity: pressed ? 0.7 : 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.md }}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: Radius.md,
                backgroundColor: c.accentBg,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="flash-outline" size={18} color={c.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 14, fontWeight: "700" }}>Trade ideas</Text>
              <Text style={{ color: c.dim, fontSize: 11, marginTop: 3, lineHeight: 15 }} numberOfLines={2}>
                {summary}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.dim} />
          </View>
        </Card>
      )}
    </Pressable>
  );
}

export function TradeIdeas({
  payload,
  filter = "all",
  onOpen,
}: {
  payload: SignalsPayload | undefined;
  filter?: SignalFilter;
  onOpen: (symbol: string) => void;
}) {
  const c = useColors();
  if (!payload) return null;
  const list = filterSignals(payload.signals ?? [], filter);
  const empty = (payload.signals ?? []).length === 0;
  return (
    <View style={{ marginTop: Spacing.md }}>
      <Text style={{ color: c.dim, fontSize: 12, fontWeight: "600" }}>
        {signalsSummaryLine(filledTradeSummary(payload.signals ?? [], payload.summary))}
      </Text>
      {list.length === 0 ? (
        <Text style={{ color: c.soft, fontSize: 13, lineHeight: 18, marginTop: Spacing.md }}>
          {empty ? EMPTY_SIGNALS : "Nothing in this filter."}
        </Text>
      ) : (
        list.map((signal) => (
          <SignalCard key={signal.id || `${signal.symbol}-${signal.time}`} signal={signal} onOpen={onOpen} />
        ))
      )}
    </View>
  );
}
