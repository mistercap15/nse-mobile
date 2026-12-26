import React from "react";
import { Pressable, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { PulseLabel } from "@/lib/today";
import { Radius, Spacing, Type, deltaColor, elevation, useColors, useIsDark } from "@/lib/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

function Pill({
  icon,
  pulse,
  tone,
  onPress,
}: {
  icon: IconName;
  pulse: PulseLabel;
  tone?: number | null;
  onPress: () => void;
}) {
  const c = useColors();
  const isDark = useIsDark();
  const valueColor = tone == null ? c.text : deltaColor(c, tone);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${pulse.value} ${pulse.label}`}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.72 : 1 })}
    >
      <View
        style={{
          backgroundColor: c.card,
          borderRadius: Radius.lg,
          borderWidth: 1,
          borderColor: c.border,
          paddingVertical: 12,
          paddingHorizontal: 8,
          alignItems: "center",
          minHeight: 74,
          ...elevation(isDark, 1),
        }}
      >
        <View
          pointerEvents="none"
          style={{ position: "absolute", top: 0, left: 12, right: 12, height: 1, backgroundColor: c.specular }}
        />
        <Ionicons name={icon} size={14} color={c.accent} />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ color: valueColor, fontSize: 18, fontWeight: "800", marginTop: 4, ...Type.numeric }}
        >
          {pulse.value}
        </Text>
        <Text numberOfLines={1} style={{ color: c.dim, fontSize: 10, fontWeight: "700", marginTop: 2 }}>
          {pulse.label}
        </Text>
      </View>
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
  return (
    <View style={{ flexDirection: "row", gap: Spacing.sm, marginTop: Spacing.md }}>
      <Pill icon="pulse" pulse={live} tone={liveTone} onPress={onLive} />
      <Pill icon="flash" pulse={setups} onPress={onSetups} />
      <Pill icon="calendar" pulse={expiry} onPress={onSeason} />
    </View>
  );
}
