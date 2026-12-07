import React from "react";
import { Pressable, Text, View } from "react-native";
import { Badge, Card, Label } from "@/components/ui";
import { num } from "@/lib/format";
import {
  EMPTY_SIGNALS,
  isSignalFinished,
  signalSideLabel,
  signalStatusLabel,
  signalsSummaryLine,
  sortSignals,
  type SignalsPayload,
  type TradeSignal,
} from "@/lib/signals";
import { Spacing, Type, useColors, type AppColors } from "@/lib/theme";

function statusColor(c: AppColors, status: string): string {
  if (status === "target hit" || status === "triggered") return c.green;
  if (status === "stop hit") return c.red;
  if (status === "pending") return c.amber;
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
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 }}>
          <Level label="Entry" value={num(signal.entry, 2)} />
          <Level label="Stop" value={num(signal.stop, 2)} />
          <Level label="Target" value={num(signal.target, 2)} />
          <Level label="R:R" value={Number.isFinite(signal.rr) ? signal.rr.toFixed(2) : "—"} />
        </View>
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

export function TradeIdeas({
  payload,
  onOpen,
}: {
  payload: SignalsPayload | undefined;
  onOpen: (symbol: string) => void;
}) {
  const c = useColors();
  if (!payload) return null;
  const list = sortSignals(payload.signals ?? []);
  return (
    <View style={{ marginBottom: Spacing.md }}>
      <Label>Trade ideas</Label>
      <Text style={{ color: c.dim, fontSize: 12, fontWeight: "600", marginTop: 4 }}>
        {signalsSummaryLine(payload.summary)}
      </Text>
      {list.length === 0 ? (
        <Text style={{ color: c.soft, fontSize: 13, lineHeight: 18, marginTop: 8 }}>{EMPTY_SIGNALS}</Text>
      ) : (
        list.map((signal) => <SignalCard key={signal.id || `${signal.symbol}-${signal.time}`} signal={signal} onOpen={onOpen} />)
      )}
    </View>
  );
}
