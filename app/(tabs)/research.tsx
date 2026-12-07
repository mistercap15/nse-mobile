import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { StockSearch } from "@/components/StockSearch";
import { LiveDot } from "@/components/liveboard/LiveHeaderTitle";
import { Card, Label, SectionHeader } from "@/components/ui";
import { useBoardMarket } from "@/lib/board";
import { marketLabel } from "@/lib/boardGeometry";
import { Radius, Spacing, TAB_BAR_CLEARANCE, useColors } from "@/lib/theme";

// The web sidebar's Research group. Analysis is reached by searching a symbol
// (which pushes the same stock detail screen every list links to); the rest are
// pushed screens so each keeps its own scroll position and query state.
const LINKS: {
  href: string;
  title: string;
  desc: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
}[] = [
  {
    href: "/research/screener",
    title: "Screener",
    desc: "Filter the universe by win rate, median return, sector and sample size",
    icon: "funnel-outline",
  },
  {
    href: "/research/sector-rotation",
    title: "Sector Rotation",
    desc: "Month-by-month strategy calendar, filtered for 10+ years of data",
    icon: "sync-outline",
  },
  {
    href: "/research/calendar",
    title: "Seasonal Calendar",
    desc: "Best and worst names across all twelve months at a glance",
    icon: "calendar-outline",
  },
  {
    href: "/research/backtest",
    title: "Backtest",
    desc: "Run the seasonal system over the snapshot and compare it to the benchmark",
    icon: "trending-up-outline",
  },
];

function TradeIdeasEntry() {
  const c = useColors();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Trade ideas, today's pullback setups"
      onPress={() => router.push("/research/trade-ideas" as never)}
    >
      {({ pressed }) => (
        <Card style={{ padding: Spacing.md, opacity: pressed ? 0.7 : 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.md }}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: Radius.md,
                backgroundColor: c.accentBg,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="flash-outline" size={18} color={c.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 14, fontWeight: "700" }}>Trade ideas</Text>
              <Text style={{ color: c.dim, fontSize: 11, marginTop: 3, lineHeight: 15 }}>
                {"Today's pullback setups"}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.dim} />
          </View>
        </Card>
      )}
    </Pressable>
  );
}

function LiveBoardEntry() {
  const c = useColors();
  const router = useRouter();
  const health = useBoardMarket();
  const state = health.data?.market_state;
  const live = marketLabel(state).live;
  const color = live ? c.green : state === "pre_open" ? c.amber : c.dim;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Live Board, live F&O strength funnel"
      onPress={() => router.push("/research/live-board" as never)}
    >
      {({ pressed }) => (
        <Card style={{ padding: Spacing.md, opacity: pressed ? 0.7 : 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.md }}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: Radius.md,
                backgroundColor: live ? c.greenBg : c.surface,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <LiveDot live={live} color={color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 14, fontWeight: "700" }}>Live Board</Text>
              <Text style={{ color: c.dim, fontSize: 11, marginTop: 3, lineHeight: 15 }}>
                Live F&O strength funnel
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.dim} />
          </View>
        </Card>
      )}
    </Pressable>
  );
}

export default function ResearchScreen() {
  const c = useColors();
  const router = useRouter();

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: Spacing.md, paddingBottom: TAB_BAR_CLEARANCE }}
        keyboardShouldPersistTaps="handled"
      >
        <LiveBoardEntry />
        <View style={{ height: Spacing.sm }} />
        <TradeIdeasEntry />

        <View style={{ height: Spacing.lg }} />
        <Label>Stock analysis</Label>
        <View style={{ height: Spacing.sm }} />
        <StockSearch onSelect={(symbol) => router.push(`/stock/${symbol}` as never)} />

        <SectionHeader title="Tools" icon="construct" />
        <View style={{ gap: Spacing.sm }}>
          {LINKS.map((l) => (
            <Pressable key={l.href} onPress={() => router.push(l.href as never)}>
              {({ pressed }) => (
                <Card style={{ padding: Spacing.md, opacity: pressed ? 0.7 : 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.md }}>
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: Radius.md,
                        backgroundColor: c.accentBg,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Ionicons name={l.icon} size={18} color={c.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.text, fontSize: 14, fontWeight: "700" }}>{l.title}</Text>
                      <Text style={{ color: c.dim, fontSize: 11, marginTop: 3, lineHeight: 15 }}>
                        {l.desc}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={c.dim} />
                  </View>
                </Card>
              )}
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
