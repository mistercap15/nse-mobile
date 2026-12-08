import React, { useState } from "react";
import { RefreshControl, ScrollView, Text } from "react-native";
import { ErrorState, Loading, Segmented } from "@/components/ui";
import { boardErrorInfo, cachedSignals, useTradeIdeas } from "@/lib/board";
import type { SignalFilter } from "@/lib/signals";
import { Spacing, TAB_BAR_CLEARANCE, useColors } from "@/lib/theme";
import { SymbolChartModal } from "./SymbolChartModal";
import { TradeIdeas } from "./TradeIdeas";

const FILTERS: { value: SignalFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "finished", label: "Finished" },
];

export function TradeIdeasScreen() {
  const c = useColors();
  const [chartSymbol, setChartSymbol] = useState<string | null>(null);
  const { signals } = useTradeIdeas(chartSymbol == null);
  const [filter, setFilter] = useState<SignalFilter>("all");
  const [pulling, setPulling] = useState(false);
  const payload = signals.data ?? cachedSignals();

  const onRefresh = () => {
    setPulling(true);
    void signals.refetch().finally(() => setPulling(false));
  };

  let body: React.ReactNode;
  if (!payload && signals.isPending) {
    body = <Loading text="Loading trade ideas" />;
  } else if (signals.isError && !payload) {
    body = <ErrorState message={boardErrorInfo(signals.error).message} onRetry={() => void signals.refetch()} />;
  } else {
    body = <TradeIdeas payload={payload} filter={filter} onOpen={setChartSymbol} />;
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={{ padding: Spacing.md, paddingBottom: TAB_BAR_CLEARANCE }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={c.accent} />}
      >
        <Segmented<SignalFilter> scroll value={filter} onChange={setFilter} options={FILTERS} />
        {payload?.updated_at ? (
          <Text style={{ color: c.dim, fontSize: 11, fontWeight: "700", marginTop: Spacing.sm }}>
            {`Updated ${payload.updated_at}`}
          </Text>
        ) : null}
        {body}
      </ScrollView>
      <SymbolChartModal symbol={chartSymbol} visible={chartSymbol != null} onClose={() => setChartSymbol(null)} />
    </>
  );
}
