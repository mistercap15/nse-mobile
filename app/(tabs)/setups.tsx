import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Segmented } from "@/components/ui";
import { PlaybookPanel } from "@/components/setups/Playbook";
import { SwingLowPanel } from "@/components/setups/SwingLow";
import { EarlyEntryPanel } from "@/components/setups/EarlyEntry";
import { CapitalPanel } from "@/components/setups/Capital";
import { SmcPanel } from "@/components/setups/Smc";
import { PatternsPanel } from "@/components/setups/Patterns";
import { Spacing, TAB_BAR_CLEARANCE, useColors } from "@/lib/theme";

// The web's "Trade Setups" group, plus the SMC and pattern scanners. Every
// segment shares this one scroll view — the segment control scrolls away with
// the panel, the way Playbook already does. Each panel owns its own fetching,
// so switching tabs never re-triggers a scan. Pull-to-refresh for the scanners
// hangs off this same scroller rather than a nested list.
type Panel = "smc" | "patterns" | "playbook" | "swing" | "early" | "capital";
type PullRefresh = { refreshing: boolean; onRefresh: () => void };

export default function SetupsScreen() {
  const c = useColors();
  const [panel, setPanel] = useState<Panel>("smc");
  const [pullRefresh, setPullRefresh] = useState<PullRefresh | null>(null);
  const bindPullRefresh = useCallback((next: PullRefresh | null) => {
    setPullRefresh(next);
  }, []);

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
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
        <Segmented<Panel>
          scroll
          value={panel}
          onChange={setPanel}
          options={[
            { value: "smc", label: "SMC" },
            { value: "patterns", label: "Patterns" },
            { value: "playbook", label: "Playbook" },
            { value: "swing", label: "Swing Low" },
            { value: "early", label: "Early Entry" },
            { value: "capital", label: "Capital" },
          ]}
        />

        <View style={{ marginTop: Spacing.md }}>
          {panel === "smc" ? (
            <SmcPanel onRefreshChange={bindPullRefresh} />
          ) : panel === "patterns" ? (
            <PatternsPanel onRefreshChange={bindPullRefresh} />
          ) : panel === "playbook" ? (
            <PlaybookPanel />
          ) : panel === "swing" ? (
            <SwingLowPanel />
          ) : panel === "early" ? (
            <EarlyEntryPanel />
          ) : (
            <CapitalPanel />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
