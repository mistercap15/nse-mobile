import React from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { TradeIdeasScreen } from "@/components/liveboard/TradeIdeasScreen";
import { useColors } from "@/lib/theme";

// Pushed from the Live Board. One stack header, titled here, and the back
// button returns to the board. The list itself clears the tab bar.
export default function TradeIdeasRoute() {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: "Trade ideas" }} />
      <TradeIdeasScreen />
    </View>
  );
}
