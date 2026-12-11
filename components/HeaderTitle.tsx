import React from "react";
import { Text, View } from "react-native";
import { BullMark } from "@/components/BullMark";
import { APP_TITLE, DEVELOPER } from "@/lib/developer";
import { useColors } from "@/lib/theme";

// Home's navigation-bar title: the bull mark beside the wordmark, with the
// developer byline under the word. Compact so Search and Settings keep a gap.
export function HomeHeaderTitle() {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }} accessibilityRole="header">
      <BullMark size={22} />
      <View>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: "800", letterSpacing: -0.3 }}>
          {APP_TITLE}
        </Text>
        <Text style={{ fontSize: 10, fontWeight: "700", marginTop: 1 }}>
          <Text style={{ color: c.dim }}>by </Text>
          <Text style={{ color: c.accent }}>{DEVELOPER.name}</Text>
        </Text>
      </View>
    </View>
  );
}
