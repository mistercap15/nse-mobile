import React from "react";
import { Text, View } from "react-native";
import { BullMark } from "@/components/BullMark";
import { APP_TITLE } from "@/lib/developer";
import { useColors } from "@/lib/theme";

export function HomeHeaderTitle() {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }} accessibilityRole="header">
      <BullMark size={22} />
      <View>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: "800", letterSpacing: -0.4 }}>{APP_TITLE}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 1 }}>
          <View style={{ width: 5, height: 5, borderRadius: 1, backgroundColor: c.accent }} />
          <Text style={{ color: c.dim, fontSize: 9, fontWeight: "700", letterSpacing: 0.8 }}>DESK</Text>
        </View>
      </View>
    </View>
  );
}
