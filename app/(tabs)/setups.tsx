import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Segmented } from "@/components/ui";
import { PlaybookPanel } from "@/components/setups/Playbook";
import { SwingLowPanel } from "@/components/setups/SwingLow";
import { EarlyEntryPanel } from "@/components/setups/EarlyEntry";
import { CapitalPanel } from "@/components/setups/Capital";
import { SmcPanel } from "@/components/setups/Smc";
import { Spacing, TAB_BAR_CLEARANCE, useColors } from "@/lib/theme";

// The web's "Trade Setups" group, plus SMC long setups. SMC owns its own
// scroll view so pull-to-refresh works. Each of the other panels owns its
// own fetching, so switching tabs never re-triggers a scan.
type Panel = "smc" | "playbook" | "swing" | "early" | "capital";

export default function SetupsScreen() {
  const c = useColors();
  const [panel, setPanel] = useState<Panel>("smc");

  const tabs = (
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
  );

  if (panel === "smc") {
    return (
      <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.md }}>{tabs}</View>
        <SmcPanel />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: Spacing.md, paddingBottom: TAB_BAR_CLEARANCE }}
        keyboardShouldPersistTaps="handled"
      >
        {tabs}

        <View style={{ marginTop: Spacing.md }}>
          {panel === "playbook" ? (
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
