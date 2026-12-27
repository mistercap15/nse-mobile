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

function PageScroll({
  children,
  refresh,
}: {
  children: React.ReactNode;
  refresh?: PullRefresh | null;
}) {
  const c = useColors();
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      style={{ flex: 1 }}
      nestedScrollEnabled
      contentContainerStyle={{ padding: Spacing.md, paddingBottom: TAB_BAR_CLEARANCE }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        refresh ? (
          <RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} tintColor={c.accent} />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

export default function SetupsScreen() {
  const c = useColors();
  const [panel, setPanel] = useState<Panel>("smc");
  const [tf, setTf] = useState<ScanTf>("15m");
  const [smcRefresh, setSmcRefresh] = useState<PullRefresh | null>(null);
  const [patternsRefresh, setPatternsRefresh] = useState<PullRefresh | null>(null);
  const bindSmcRefresh = useCallback((next: PullRefresh | null) => {
    setSmcRefresh(next);
  }, []);
  const bindPatternsRefresh = useCallback((next: PullRefresh | null) => {
    setPatternsRefresh(next);
  }, []);

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.sm }}>
        <UnderlineTabBar<Panel> scroll value={panel} onChange={setPanel} options={OPTIONS} />
      </View>
      <SwipePager
        index={PANELS.indexOf(panel)}
        count={PANELS.length}
        onIndex={(next) => setPanel(PANELS[next])}
        pages={[
          <PageScroll key="smc" refresh={smcRefresh}>
            <TrackSelector<ScanTf> value={tf} onChange={setTf} options={TIMEFRAMES} />
            <View style={{ marginTop: Spacing.md }}>
              <SmcPanel timeframe={tf} onRefreshChange={bindSmcRefresh} />
            </View>
          </PageScroll>,
          <PageScroll key="patterns" refresh={patternsRefresh}>
            <TrackSelector<ScanTf> value={tf} onChange={setTf} options={TIMEFRAMES} />
            <View style={{ marginTop: Spacing.md }}>
              <PatternsPanel timeframe={tf} onRefreshChange={bindPatternsRefresh} />
            </View>
          </PageScroll>,
          <PageScroll key="swing">
            <SwingLowPanel />
          </PageScroll>,
          <PageScroll key="early">
            <EarlyEntryPanel />
          </PageScroll>,
        ]}
      />
    </SafeAreaView>
  );
}
