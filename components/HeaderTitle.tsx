import React from "react";
import { Text, View } from "react-native";
import { BullMark } from "@/components/BullMark";
import { APP_TITLE, DEVELOPER } from "@/lib/developer";
import { useColors } from "@/lib/theme";

export function HomeHeaderTitle() {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }} accessibilityRole="header">
      <BullMark size={27} />
      <View>
        <Text style={{ color: c.text, fontSize: 15, fontWeight: "800", letterSpacing: -0.35 }}>
          {APP_TITLE}
        </Text>
        <Text style={{ fontSize: 9.5, fontWeight: "600", marginTop: 1 }}>
          <Text style={{ color: c.dim }}>by </Text>
          <Text style={{ color: c.accent }}>{DEVELOPER.name}</Text>
        </Text>
      </View>
    </View>
  );
}
