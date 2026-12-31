import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Card, Skeleton, StatCard, TrackSelector } from "@/components/ui";
import { exitReasonLabel, filterTrades, paperMcxPerformance, symbolLabel, type McxTrade } from "@/lib/mcxModel";
import { DASH, rupees } from "@/lib/format";
import { deltaColor, Type, useColors } from "@/lib/theme";

type Filter = "all" | "gold" | "silver";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "gold", label: "Gold Mini" },
  { value: "silver", label: "Silver Mini" },
];

function tradePrice(value: number | null): string {
  return value == null ? DASH : value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function PaperTradeRow({ trade }: { trade: McxTrade }) {
  const c = useColors();
  const side = trade.side === "LONG" ? "BUY" : trade.side === "SHORT" ? "SELL" : trade.side;
  return (
    <View style={{ paddingVertical: 12, gap: 5 }}>
      <View style={styles.row}>
        <Text style={{ color: c.text, fontSize: 14, fontWeight: "800", flex: 1 }}>{symbolLabel(trade.symbol)} · {side}</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={{ color: deltaColor(c, trade.net_pnl), fontSize: 15, fontWeight: "800", ...Type.numeric }}>
          {trade.net_pnl == null ? DASH : rupees(trade.net_pnl, 2)}
        </Text>
      </View>
      <View style={styles.row}>
        <Text style={{ flex: 1, color: c.dim, fontSize: 11 }}>{trade.session_date ?? "Session unknown"} · {exitReasonLabel(trade.exit_reason)}</Text>
        <Text style={{ color: c.dim, fontSize: 11 }}>Net after costs</Text>
      </View>
      <View style={styles.row}>
        <Text style={{ flex: 1, color: c.soft, fontSize: 12, ...Type.numeric }}>{tradePrice(trade.entry_price)} → {tradePrice(trade.exit_price)}</Text>
        <Text style={{ color: c.soft, fontSize: 11 }}>{trade.costs == null ? "Costs unavailable" : `Costs ${rupees(trade.costs, 2)}`}</Text>
      </View>
      {trade.contract ? <Text style={{ color: c.dim, fontSize: 11 }}>{trade.contract}{trade.lots == null ? "" : ` · ${trade.lots} lot${trade.lots === 1 ? "" : "s"}`}</Text> : null}
    </View>
  );
}

export function McxPaperPerformance({
  trades, pending, failed, updatedAt, now,
}: {
  trades: McxTrade[] | undefined;
  pending: boolean;
  failed: boolean;
  updatedAt: number;
  now: number;
}) {
  const c = useColors();
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(5);
  const summary = useMemo(() => paperMcxPerformance(filterTrades(trades ?? [], filter), now), [trades, filter, now]);
  const available = trades !== undefined;
  const lastUpdated = updatedAt ? new Date(updatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : null;
  return (
    <Card flat style={{ padding: 16, gap: 12 }}>
      <View style={styles.row}>
        <Ionicons name="stats-chart-outline" color={c.accent} size={19} />
        <Text style={{ color: c.text, fontSize: 16, fontWeight: "800", flex: 1 }}>Paper strategy performance</Text>
        <Text style={{ color: c.amber, fontSize: 10, fontWeight: "800" }}>SIMULATED</Text>
      </View>
      <Text style={{ color: c.soft, fontSize: 12, lineHeight: 17 }}>Closed paper trades only, after modelled costs and slippage. Compare these results with your actual broker trades.</Text>
      {pending && !available ? <Skeleton height={84} /> : !available ? (
        <Text style={{ color: c.amber, fontSize: 12, lineHeight: 18 }}>Paper ledger unavailable. Pull to refresh; no P&L has been estimated.</Text>
      ) : (
        <>
          {failed ? <Text style={{ color: c.amber, fontSize: 12 }}>Showing last retrieved ledger{lastUpdated ? ` · ${lastUpdated} IST` : ""}. Refresh failed.</Text> : lastUpdated ? (
            <Text style={{ color: c.dim, fontSize: 11 }}>Updated {lastUpdated} IST</Text>
          ) : null}
          <TrackSelector<Filter> value={filter} options={FILTERS} onChange={(value) => { setFilter(value); setLimit(5); }} />
          <View style={[styles.metrics, { backgroundColor: c.surface }]}>
            <View style={styles.row}>
              <StatCard label="Today · net P&L" value={rupees(summary.todayPnl, 2)} color={deltaColor(c, summary.todayPnl)} />
              <StatCard label="All-time net P&L" value={rupees(summary.netPnl, 2)} color={deltaColor(c, summary.netPnl)} />
            </View>
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }} />
            <View style={styles.row}>
              <StatCard label="Closed trades" value={String(summary.total)} sub={`${summary.wins}W · ${summary.losses}L · ${summary.flat} flat`} />
              <StatCard label="Win rate" value={summary.winRate == null ? DASH : `${summary.winRate.toFixed(1)}%`} sub="Trades with known P&L" />
            </View>
          </View>
          {summary.missingPnl || summary.missingSessionDate ? (
            <Text style={{ color: c.amber, fontSize: 12, lineHeight: 17 }}>
              Some closed trades have missing P&L or session dates. Affected totals are unavailable rather than estimated.
            </Text>
          ) : null}
          <View style={styles.row}>
            <Text style={{ flex: 1, color: c.text, fontSize: 14, fontWeight: "800" }}>Paper trade history</Text>
            <Text style={{ color: c.dim, fontSize: 11 }}>{summary.total} closed</Text>
          </View>
          {summary.closed.length ? (
            <View>
              {summary.closed.slice(0, limit).map((trade, index) => (
                <View key={trade.id} style={{ borderTopWidth: index ? StyleSheet.hairlineWidth : 0, borderTopColor: c.border }}>
                  <PaperTradeRow trade={trade} />
                </View>
              ))}
              {summary.closed.length > limit ? (
                <Pressable accessibilityRole="button" onPress={() => setLimit((value) => value + 10)} style={{ alignItems: "center", paddingVertical: 12 }}>
                  <Text style={{ color: c.accent, fontSize: 12, fontWeight: "700" }}>Show more trades</Text>
                </Pressable>
              ) : null}
              {limit > 5 ? (
                <Pressable accessibilityRole="button" onPress={() => setLimit(5)} style={{ alignItems: "center", paddingVertical: 12 }}>
                  <Text style={{ color: c.accent, fontSize: 12, fontWeight: "700" }}>Show fewer</Text>
                </Pressable>
              ) : null}
            </View>
          ) : <Text style={{ color: c.dim, fontSize: 12 }}>No closed paper trades for this filter yet.</Text>}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  metrics: { padding: 12, gap: 9, borderRadius: 10 },
});
