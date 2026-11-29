import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Segmented } from "@/components/ui";
import { PlaybookPanel } from "@/components/setups/Playbook";
import { SwingLowPanel } from "@/components/setups/SwingLow";
import { EarlyEntryPanel } from "@/components/setups/EarlyEntry";
import { CapitalPanel } from "@/components/setups/Capital";
import { SmcPanel, type SmcRefresh } from "@/components/setups/Smc";
import { Spacing, TAB_BAR_CLEARANCE, useColors } from "@/lib/theme";

// The web's "Trade Setups" group, plus SMC long setups. Every segment shares
// this one scroll view — the segment control scrolls away with the panel, the
// way Playbook already does. Each panel owns its own fetching, so switching
// tabs never re-triggers a scan. SMC's pull-to-refresh hangs off this same
// scroller rather than a nested list.
type Panel = "smc" | "playbook" | "swing" | "early" | "capital";

export default function SetupsScreen() {
  const c = useColors();
  const [panel, setPanel] = useState<Panel>("smc");
  const [smcRefresh, setSmcRefresh] = useState<SmcRefresh | null>(null);
  const bindSmcRefresh = useCallback((next: SmcRefresh | null) => {
    setSmcRefresh(next);
  }, []);

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: Spacing.md, paddingBottom: TAB_BAR_CLEARANCE }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          panel === "smc" && smcRefresh ? (
            <RefreshControl
              refreshing={smcRefresh.refreshing}
              onRefresh={smcRefresh.onRefresh}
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
            { value: "playbook", label: "Playbook" },
            { value: "swing", label: "Swing Low" },
            { value: "early", label: "Early Entry" },
            { value: "capital", label: "Capital" },
          ]}
        />

        <View style={{ marginTop: Spacing.md }}>
          {panel === "smc" ? (
            <SmcPanel onRefreshChange={bindSmcRefresh} />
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
