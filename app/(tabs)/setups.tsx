import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { TrackSelector, UnderlineTabBar } from "@/components/ui";
import { SwipePager } from "@/components/SwipePager";
import { SwingLowPanel } from "@/components/setups/SwingLow";
import { EarlyEntryPanel } from "@/components/setups/EarlyEntry";
import { SmcPanel } from "@/components/setups/Smc";
import { PatternsPanel } from "@/components/setups/Patterns";
import { type ScanTf } from "@/lib/queries";
import { Spacing, TAB_BAR_CLEARANCE, useColors } from "@/lib/theme";

type Panel = "smc" | "patterns" | "swing" | "early";
type PullRefresh = { refreshing: boolean; onRefresh: () => void };

const PANELS: Panel[] = ["smc", "patterns", "swing", "early"];
const OPTIONS: { value: Panel; label: string }[] = [
  { value: "smc", label: "SMC" },
  { value: "patterns", label: "Patterns" },
  { value: "swing", label: "Swing Low" },
  { value: "early", label: "Early Entry" },
];

const TIMEFRAMES: { value: ScanTf; label: string }[] = [
  { value: "15m", label: "15m" },
  { value: "1h", label: "1h" },
  { value: "1d", label: "1D" },
];

export default function SetupsScreen() {
  const c = useColors();
  const [panel, setPanel] = useState<Panel>("smc");
  const [tf, setTf] = useState<ScanTf>("15m");
  const [pullRefresh, setPullRefresh] = useState<PullRefresh | null>(null);
  const bindPullRefresh = useCallback((next: PullRefresh | null) => {
    setPullRefresh(next);
  }, []);
  const timed = panel === "smc" || panel === "patterns";

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <SwipePager index={PANELS.indexOf(panel)} count={PANELS.length} onIndex={(next) => setPanel(PANELS[next])}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: Spacing.md, paddingBottom: TAB_BAR_CLEARANCE }}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            pullRefresh ? (
              <RefreshControl
                refreshing={pullRefresh.refreshing}
                onRefresh={pullRefresh.onRefresh}
                tintColor={c.accent}
              />
            ) : undefined
          }
        >
          <UnderlineTabBar<Panel> scroll value={panel} onChange={setPanel} options={OPTIONS} />

          {timed ? (
            <View style={{ marginTop: Spacing.sm }}>
              <TrackSelector<ScanTf> value={tf} onChange={setTf} options={TIMEFRAMES} />
            </View>
          ) : null}

          <View style={{ marginTop: Spacing.md }}>
            {panel === "smc" ? (
              <SmcPanel timeframe={tf} onRefreshChange={bindPullRefresh} />
            ) : panel === "patterns" ? (
              <PatternsPanel timeframe={tf} onRefreshChange={bindPullRefresh} />
            ) : panel === "swing" ? (
              <SwingLowPanel />
            ) : (
              <EarlyEntryPanel />
            )}
          </View>
        </ScrollView>
      </SwipePager>
    </SafeAreaView>
  );
}
