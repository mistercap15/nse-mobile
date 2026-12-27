import React, { useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { Badge, ErrorState, Loading, TrackSelector } from "@/components/ui";
import { PAPER_NOTE, isPaperTest } from "@/lib/actions";
import { boardErrorInfo, cachedPaperTest, cachedSignals, usePaperTest, useTradeIdeas } from "@/lib/board";
import type { SignalFilter } from "@/lib/signals";
import { Spacing, TAB_BAR_CLEARANCE, useColors } from "@/lib/theme";
import { PaperScorecard } from "./PaperScorecard";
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
  const engaged = chartSymbol == null;
  const { signals } = useTradeIdeas(engaged);
  const paper = usePaperTest(engaged);
  const [filter, setFilter] = useState<SignalFilter>("all");
  const [pulling, setPulling] = useState(false);
  const payload = signals.data ?? cachedSignals();
  const scorecard = paper.data === undefined ? cachedPaperTest() : paper.data;

  const onRefresh = () => {
    setPulling(true);
    void Promise.all([signals.refetch(), paper.refetch()]).finally(() => setPulling(false));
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
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ padding: Spacing.md, paddingBottom: TAB_BAR_CLEARANCE }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={c.accent} />}
      >
        {isPaperTest(payload) ? (
          <View style={{ marginBottom: Spacing.sm }}>
            <Badge text="On test" color={c.amber} small />
            <Text style={{ color: c.soft, fontSize: 12, lineHeight: 16, marginTop: 6 }}>{PAPER_NOTE}</Text>
          </View>
        ) : null}
        <PaperScorecard payload={scorecard} />
        <TrackSelector<SignalFilter> value={filter} onChange={setFilter} options={FILTERS} />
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
