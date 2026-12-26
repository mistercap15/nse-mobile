import React, { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { UnderlineTabBar } from "@/components/ui";
import { SwipePager } from "@/components/SwipePager";
import { PlaybookPanel } from "@/components/setups/Playbook";
import RankingsScreen from "@/app/rankings";
import CalendarScreen from "@/app/research/calendar";
import SectorRotationScreen from "@/app/research/sector-rotation";
import ScreenerScreen from "@/app/research/screener";
import BacktestScreen from "@/app/research/backtest";
import { Spacing, TAB_BAR_CLEARANCE, useColors } from "@/lib/theme";

const PANELS = ["playbook", "rankings", "calendar", "sectors", "screener", "backtest"] as const;
type Panel = (typeof PANELS)[number];

const OPTIONS: { value: Panel; label: string }[] = [
  { value: "playbook", label: "Playbook" },
  { value: "rankings", label: "Rankings" },
  { value: "calendar", label: "Calendar" },
  { value: "sectors", label: "Sectors" },
  { value: "screener", label: "Screener" },
  { value: "backtest", label: "Backtest" },
];

function parsePanel(value: string | string[] | undefined): Panel | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return (PANELS as readonly string[]).includes(raw ?? "") ? (raw as Panel) : null;
}

export default function SeasonScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ panel?: string | string[] }>();
  const [panel, setPanel] = useState<Panel>(() => parsePanel(params.panel) ?? "playbook");

  useEffect(() => {
    const next = parsePanel(params.panel);
    if (next) setPanel(next);
  }, [params.panel]);

  return (
    <SwipePager
      index={PANELS.indexOf(panel)}
      count={PANELS.length}
      onIndex={(next) => setPanel(PANELS[next])}
      style={{ backgroundColor: c.bg }}
    >
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.sm }}>
          <UnderlineTabBar<Panel> scroll value={panel} onChange={setPanel} options={OPTIONS} />
        </View>
        <View style={{ flex: 1, marginTop: Spacing.sm }}>
          {panel === "playbook" ? (
            <SafeAreaView edges={["bottom"]} style={{ flex: 1 }}>
              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingHorizontal: Spacing.md, paddingBottom: TAB_BAR_CLEARANCE }}
                keyboardShouldPersistTaps="handled"
              >
                <PlaybookPanel />
              </ScrollView>
            </SafeAreaView>
          ) : panel === "rankings" ? (
            <RankingsScreen embedded />
          ) : panel === "calendar" ? (
            <CalendarScreen embedded />
          ) : panel === "sectors" ? (
            <SectorRotationScreen embedded />
          ) : panel === "screener" ? (
            <ScreenerScreen embedded />
          ) : (
            <BacktestScreen embedded />
          )}
        </View>
      </View>
    </SwipePager>
  );
}
