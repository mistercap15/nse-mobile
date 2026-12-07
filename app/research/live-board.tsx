import React from "react";
import { Pressable, Text, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LiveBoardScreen } from "@/components/liveboard/LiveBoardScreen";
import { LiveHeaderTitle } from "@/components/liveboard/LiveHeaderTitle";
import { cachedSignals, useTradeIdeas } from "@/lib/board";
import { activeSignalCount } from "@/lib/signals";
import { useAppStore } from "@/lib/store";
import { useColors, useIsDark } from "@/lib/theme";

function TradeIdeasHeaderButton() {
  const c = useColors();
  const router = useRouter();
  const { signals } = useTradeIdeas();
  const payload = signals.data ?? cachedSignals();
  const count = payload ? activeSignalCount(payload.signals) : null;
  const label = count == null ? "Trade ideas" : `Trade ideas, ${count} active`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push("/research/trade-ideas" as never)}
      hitSlop={8}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        minHeight: 32,
        paddingHorizontal: 10,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
      }}
    >
      <Text style={{ color: c.text, fontSize: 12, fontWeight: "800" }}>Ideas</Text>
      {count != null ? (
        <Text style={{ color: count > 0 ? c.accent : c.dim, fontSize: 12, fontWeight: "800" }}>{count}</Text>
      ) : null}
    </Pressable>
  );
}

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
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginRight: 12 }}>
              <TradeIdeasHeaderButton />
              <Pressable
                onPress={() => setExplicitTheme(!isDark)}
                hitSlop={12}
                style={{ padding: 6 }}
                accessibilityLabel="Toggle light and dark theme"
              >
                <Ionicons name={isDark ? "sunny-outline" : "moon-outline"} size={18} color={c.soft} />
              </Pressable>
            </View>
          ),
        }}
      />
      <LiveBoardScreen />
    </View>
  );
}
