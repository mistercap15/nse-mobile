import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Spacing, Type, deltaColor, signalColor, useColors } from "@/lib/theme";
import { num, pct } from "@/lib/format";
import type { RankedStock } from "@/lib/types";
import { SigMark } from "./ui";
import { WinRateRing } from "./visuals";

export function StockRow({
  stock,
  rank,
  onPress,
}: {
  stock: RankedStock;
  rank?: number;
  onPress?: () => void;
}) {
  const c = useColors();
  const router = useRouter();
  const go = onPress ?? (() => router.push(`/stock/${stock.symbol}` as never));
  const wrColor = signalColor(c, stock.win_rate);

  return (
    <Pressable
      onPress={go}
      style={({ pressed }) => [styles.row, { borderBottomColor: c.border, opacity: pressed ? 0.7 : 1 }]}
    >
      {rank !== undefined ? (
        <Text style={[styles.rank, { color: rank <= 3 ? c.accent : c.dim }]}>{String(rank).padStart(2, "0")}</Text>
      ) : null}

      <View style={styles.main}>
        <View style={styles.symbolLine}>
          <Text numberOfLines={1} style={[styles.symbol, { color: c.text }]}>
            {stock.symbol}
          </Text>
          <SigMark significant={stock.sig?.significant} />
        </View>
        <Text numberOfLines={1} style={[styles.sector, { color: c.dim }]}>
          {stock.sector || "—"} · {num(stock.data_points)} pts · lot {num(stock.lot_size)}
        </Text>
      </View>

      <WinRateRing pct={Number.isFinite(stock.win_rate) ? stock.win_rate : null} color={wrColor} size={34} />

      <View style={styles.stat}>
        <Text style={[styles.statValue, { color: deltaColor(c, stock.median_return) }]}>
          {pct(stock.median_return)}
        </Text>
        <Text style={[styles.statLabel, { color: c.dim }]}>median</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: Spacing.sm,
    borderBottomWidth: 1,
  },
  rank: { width: 24, fontSize: 11, fontWeight: "800", ...Type.numeric },
  main: { flex: 1, minWidth: 0 },
  symbolLine: { flexDirection: "row", alignItems: "center", gap: 5 },
  symbol: { fontSize: 15, fontWeight: "800", letterSpacing: -0.2 },
  sector: { fontSize: 10, marginTop: 2 },
  stat: { alignItems: "flex-end", minWidth: 58 },
  statValue: { fontSize: 14, fontWeight: "800", letterSpacing: -0.2, ...Type.numeric },
  statLabel: { fontSize: 9, marginTop: 1, textTransform: "uppercase", letterSpacing: 0.5 },
});
