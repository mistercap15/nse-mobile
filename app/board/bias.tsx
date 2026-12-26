import React from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { BiasScreen } from "@/components/liveboard/BiasScreen";
import { useColors } from "@/lib/theme";

export default function BoardBiasRoute() {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: "Bull & Bear" }} />
      <BiasScreen />
    </View>
  );
}
