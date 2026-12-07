import React from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { TradeIdeasScreen } from "@/components/liveboard/TradeIdeasScreen";
import { useColors } from "@/lib/theme";

// Pushed from Research, beside Live Board. The stack keeps the back button
// and the tab bar, so the list clears the bottom nav the same way Playbook does.
export default function TradeIdeasRoute() {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: "Trade ideas" }} />
      <TradeIdeasScreen />
    </View>
  );
}
