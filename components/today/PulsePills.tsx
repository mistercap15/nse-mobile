import React from "react";
import { Pressable, Text, View } from "react-native";
import type { PulseLabel } from "@/lib/today";
import { Spacing, Type, deltaColor, useColors } from "@/lib/theme";

function Cell({
  pulse,
  tone,
  onPress,
  split,
}: {
  pulse: PulseLabel;
  tone?: number | null;
  onPress: () => void;
  split?: boolean;
}) {
  const c = useColors();
  const valueColor = tone == null ? c.text : deltaColor(c, tone);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${pulse.value} ${pulse.label}`}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        opacity: pressed ? 0.72 : 1,
        paddingVertical: 10,
        paddingHorizontal: 10,
        borderLeftWidth: split ? 1 : 0,
        borderLeftColor: c.border,
      })}
    >
      <Text numberOfLines={1} style={{ color: c.dim, fontSize: 9, fontWeight: "700", letterSpacing: 0.7, textTransform: "uppercase" }}>
        {pulse.label}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: valueColor, fontSize: 18, fontWeight: "800", marginTop: 3, ...Type.numeric }}>
        {pulse.value}
      </Text>
    </Pressable>
  );
}

export function PulsePills({
  live,
  liveTone,
  setups,
  expiry,
  onLive,
  onSetups,
  onSeason,
}: {
  live: PulseLabel;
  liveTone?: number | null;
  setups: PulseLabel;
  expiry: PulseLabel;
  onLive: () => void;
  onSetups: () => void;
  onSeason: () => void;
}) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        marginTop: Spacing.md,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: c.border,
      }}
    >
      <Cell pulse={live} tone={liveTone} onPress={onLive} />
      <Cell pulse={setups} onPress={onSetups} split />
      <Cell pulse={expiry} onPress={onSeason} split />
    </View>
  );
}
