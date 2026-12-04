import React from "react";
import { Pressable, View } from "react-native";
import { Stack } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LiveBoardScreen } from "@/components/liveboard/LiveBoardScreen";
import { LiveHeaderTitle } from "@/components/liveboard/LiveHeaderTitle";
import { useAppStore } from "@/lib/store";
import { useColors, useIsDark } from "@/lib/theme";

// Pushed from Research, so the stack supplies the back button and the tab bar
// stays on the five screens it had before.
export default function LiveBoardRoute() {
  const c = useColors();
  const isDark = useIsDark();
  const setExplicitTheme = useAppStore((s) => s.setExplicitTheme);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen
        options={{
          headerTitle: () => <LiveHeaderTitle />,
          headerTitleAlign: "center",
          headerRight: () => (
            <Pressable
              onPress={() => setExplicitTheme(!isDark)}
              hitSlop={12}
              style={{ marginRight: 16, padding: 6 }}
              accessibilityLabel="Toggle light and dark theme"
            >
              <Ionicons name={isDark ? "sunny-outline" : "moon-outline"} size={18} color={c.soft} />
            </Pressable>
          ),
        }}
      />
      <LiveBoardScreen />
    </View>
  );
}
