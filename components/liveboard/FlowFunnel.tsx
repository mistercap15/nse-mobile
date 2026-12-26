import React from "react";
import { Pressable, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Type, useColors } from "@/lib/theme";

// Compact counts for the Actions tab. Same board numbers the old funnel used,
// shown as a single KPI strip. Bull and Bear open the ranked name lists.

function countLabel(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value) ? "—" : String(value);
}

function Kpi({
  label,
  value,
  accent,
  onPress,
  hint,
}: {
  label: string;
  value: string;
  accent?: boolean;
  onPress?: () => void;
  hint?: string;
}) {
  const c = useColors();
  const body = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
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
        {onPress ? <Ionicons name="chevron-forward" size={12} color={c.dim} /> : null}
      </View>
      <Text
        style={{
          color: onPress ? c.soft : c.dim,
          fontSize: 9,
          fontWeight: "800",
          letterSpacing: 0.7,
          marginTop: 4,
          textDecorationLine: onPress ? "underline" : "none",
        }}
      >
        {label}
      </Text>
    </>
  );

  if (!onPress) {
    return <View style={{ flex: 1, alignItems: "center", paddingVertical: 4 }}>{body}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ?? label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        alignItems: "center",
        paddingVertical: 4,
        minHeight: 44,
        justifyContent: "center",
        opacity: pressed ? 0.72 : 1,
      })}
    >
      {body}
    </Pressable>
  );
}

export function FlowFunnel({
  universe,
  shortlist,
  bullish,
  bearish,
  onShortlist,
  onBull,
  onBear,
}: {
  universe: number;
  shortlist: number;
  bullish: number;
  bearish: number;
  onShortlist?: () => void;
  onBull?: () => void;
  onBear?: () => void;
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
      <Kpi
        label="SHORTLIST"
        value={countLabel(shortlist)}
        accent
        onPress={onShortlist}
        hint="Open shortlist stocks"
      />
      <View style={{ width: 1, backgroundColor: c.border, marginVertical: 4 }} />
      <Kpi label="BULL" value={countLabel(bullish)} onPress={onBull} hint="Open bull stocks" />
      <View style={{ width: 1, backgroundColor: c.border, marginVertical: 4 }} />
      <Kpi label="BEAR" value={countLabel(bearish)} onPress={onBear} hint="Open bear stocks" />
    </View>
  );
}
