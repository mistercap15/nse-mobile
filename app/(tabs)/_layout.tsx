import React from "react";
import { Pressable, View } from "react-native";
import { Tabs, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { TabBar, type TabMeta } from "@/components/TabBar";
import { HomeHeaderTitle } from "@/components/HeaderTitle";
import { LiveHeaderTitle } from "@/components/liveboard/LiveHeaderTitle";
import { useColors } from "@/lib/theme";
import { useUpstoxForegroundRefresh } from "@/components/ConnectionBanner";

// Four tabs. Today keeps the current overview. Live is the board. Setups is
// chart and price only. Season holds the monthly research tools. Search and
// Settings live in the header, so About is no longer a tab.
const TABS: Record<string, TabMeta & { header: string }> = {
  index:  { label: "Today",  header: "Today",  active: "sunny",     inactive: "sunny-outline" },
  live:   { label: "Live",   header: "Live",   active: "pulse",     inactive: "pulse-outline" },
  setups: { label: "Setups", header: "Setups", active: "flash",     inactive: "flash-outline" },
  season: { label: "Season", header: "Season", active: "calendar",  inactive: "calendar-outline" },
};

const ORDER = ["index", "live", "setups", "season"] as const;

function HeaderActions() {
  const c = useColors();
  const router = useRouter();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginRight: 8 }}>
      <Pressable
        onPress={() => router.push("/search" as never)}
        hitSlop={10}
        style={{ padding: 6 }}
        accessibilityLabel="Search stocks"
      >
        <Ionicons name="search-outline" size={20} color={c.soft} />
      </Pressable>
      <Pressable
        onPress={() => router.push("/settings" as never)}
        hitSlop={10}
        style={{ padding: 6 }}
        accessibilityLabel="Settings"
      >
        <Ionicons name="settings-outline" size={20} color={c.soft} />
      </Pressable>
    </View>
  );
}

export default function TabLayout() {
  const c = useColors();

  useUpstoxForegroundRefresh();

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} tabs={TABS} />}
      screenOptions={{
        headerStyle: { backgroundColor: c.bg, elevation: 0, shadowOpacity: 0 },
        headerTintColor: c.text,
        headerTitleStyle: { fontWeight: "800", fontSize: 17, color: c.text, letterSpacing: 0.3 },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: c.bg },
        headerRight: () => <HeaderActions />,
      }}
    >
      {ORDER.map((name) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: TABS[name].label,
            ...(name === "index"
              ? { headerTitle: () => <HomeHeaderTitle />, headerTitleAlign: "center" as const }
              : name === "live"
                ? { headerTitle: () => <LiveHeaderTitle />, headerTitleAlign: "center" as const }
                : { headerTitle: TABS[name].header }),
          }}
        />
      ))}
    </Tabs>
  );
}
