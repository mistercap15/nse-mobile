import React from "react";
import { Text, View } from "react-native";
import { Type, useColors } from "@/lib/theme";

// Compact counts for the Actions tab. Same board numbers the old funnel used,
// shown as a single KPI strip.

function countLabel(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value) ? "—" : String(value);
}

function Kpi({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: "center", paddingVertical: 4 }}>
      <Text
        style={{
          color: accent ? c.bullBright : c.text,
          fontSize: 18,
          fontWeight: "800",
          ...Type.numeric,
        }}
      >
        {value}
      </Text>
      <Text
        style={{
          color: c.dim,
          fontSize: 9,
          fontWeight: "800",
          letterSpacing: 0.7,
          marginTop: 4,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

export function FlowFunnel({
  universe,
  shortlist,
  bullish,
  bearish,
}: {
  universe: number;
  shortlist: number;
  bullish: number;
  bearish: number;
}) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "stretch",
        paddingVertical: 12,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: c.border,
      }}
    >
      <Kpi label="TRACKED" value={countLabel(universe)} />
      <View style={{ width: 1, backgroundColor: c.border, marginVertical: 4 }} />
      <Kpi label="SHORTLIST" value={countLabel(shortlist)} accent />
      <View style={{ width: 1, backgroundColor: c.border, marginVertical: 4 }} />
      <Kpi label="BULL" value={countLabel(bullish)} />
      <View style={{ width: 1, backgroundColor: c.border, marginVertical: 4 }} />
      <Kpi label="BEAR" value={countLabel(bearish)} />
    </View>
  );
}
