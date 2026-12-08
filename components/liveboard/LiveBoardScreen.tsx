import React, { useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { shouldShowBoardLoader } from "@/lib/boardGeometry";
import { boardErrorInfo, cachedActions, cachedBoard, cachedFlow, useActions, useLiveBoard, useZonesBoard } from "@/lib/board";
import { num, pct } from "@/lib/format";
import { Radius, Spacing, TAB_BAR_CLEARANCE, Type, deltaColor, useColors, useIsDark } from "@/lib/theme";
import { EmptyState, ErrorState, SkeletonScreen } from "@/components/ui";
import { FlowFunnel } from "./FlowFunnel";
import { publishBoardStatus } from "./LiveHeaderTitle";
import { SymbolChartModal } from "./SymbolChartModal";
import { ActionBoard } from "./ActionBoard";
import { TradeIdeasCard } from "./TradeIdeas";

function IndexChip({
  name,
  ltp,
  changePct,
}: {
  name: string;
  ltp: number | null | undefined;
  changePct: number | null | undefined;
}) {
  const c = useColors();
  const isDark = useIsDark();
  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: c.card, borderColor: isDark ? "rgba(255,255,255,0.08)" : c.border },
      ]}
    >
      <Text style={{ color: c.dim, fontSize: 9, fontWeight: "800", letterSpacing: 0.6 }}>{name}</Text>
      <Text style={{ color: c.text, fontSize: 13, fontWeight: "800", marginTop: 2, ...Type.numeric }} numberOfLines={1}>
        {num(ltp, 2)}
      </Text>
      <Text style={{ color: deltaColor(c, changePct), fontSize: 11, fontWeight: "700", ...Type.numeric }}>
        {pct(changePct, 2)}
      </Text>
    </View>
  );
}

function CountPill({ label, n, color }: { label: string; n: number; color: string }) {
  const c = useColors();
  return (
    <View style={[styles.count, { borderColor: `${color}55`, backgroundColor: c.card }]}>
      <Text style={{ color, fontSize: 14, fontWeight: "800", ...Type.numeric }}>{n}</Text>
      <Text style={{ color: c.dim, fontSize: 10, fontWeight: "700" }}>{label}</Text>
    </View>
  );
}


export function LiveBoardScreen() {
  const c = useColors();
  const [chartSymbol, setChartSymbol] = useState<string | null>(null);
  const boardEngaged = chartSymbol == null;
  const { board, flow } = useLiveBoard(boardEngaged);
  const actionsQuery = useActions(boardEngaged);
  const zonesQuery = useZonesBoard(boardEngaged);
  const openChart = (symbol: string) => {
    setChartSymbol(symbol);
  };

  const snapshot = board.data ?? cachedBoard();
  const flowSnapshot = flow.data ?? cachedFlow();
  const actions = actionsQuery.data ?? cachedActions();

  useEffect(() => {
    publishBoardStatus(snapshot);
  }, [snapshot]);

  const [pulling, setPulling] = useState(false);
  const onRefresh = () => {
    setPulling(true);
    void Promise.all([board.refetch(), flow.refetch(), actionsQuery.refetch(), zonesQuery.refetch()]).finally(() => setPulling(false));
  };

  const syncing = !!(snapshot && (board.isFetching || flow.isFetching) && !pulling);

  let body: React.ReactNode;
  if (shouldShowBoardLoader(snapshot != null, board.isPending)) {
    body = <SkeletonScreen />;
  } else if (board.isError && !snapshot) {
    const info = boardErrorInfo(board.error);
    body = info.kind === "empty"
      ? <EmptyState title="Market closed" hint={info.message} emoji="🌙" />
      : <ErrorState message={info.message} onRetry={() => void board.refetch()} />;
  } else if (snapshot) {
    const data = snapshot;
    const universe = flowSnapshot?.funnel.universe ?? data.counts.universe;
    const shortlist = flowSnapshot?.funnel.shortlist ?? data.counts.bullish + data.counts.bearish;
    body = (
      <View>
        <View style={styles.chips}>
          <IndexChip name="NIFTY" ltp={data.indices.nifty?.ltp} changePct={data.indices.nifty?.change_pct} />
          <IndexChip
            name="BANKNIFTY"
            ltp={data.indices.banknifty?.ltp}
            changePct={data.indices.banknifty?.change_pct}
          />
        </View>
        <View style={[styles.chips, { marginTop: Spacing.sm }]}>
          <CountPill label="Bullish" n={data.counts.bullish} color={c.green} />
          <CountPill label="Bearish" n={data.counts.bearish} color={c.red} />
        </View>

        <View style={{ marginTop: Spacing.md }}>
          <FlowFunnel
            series={flowSnapshot?.series ?? []}
            universe={universe}
            shortlist={shortlist}
            bullish={data.bullish.map((row) => row.symbol)}
            bearish={data.bearish.map((row) => row.symbol)}
          />
        </View>

        <TradeIdeasCard engaged={chartSymbol == null} />
        {actions?.updated_at ? (
          <Text style={{ color: c.dim, fontSize: 11, fontWeight: "700", marginTop: Spacing.sm }}>
            {`Updated ${actions.updated_at}`}
          </Text>
        ) : null}

        <ActionBoard payload={actions} onOpen={openChart} />
      </View>
    );
  } else {
    body = <EmptyState title="Market closed" hint="No session to show yet." emoji="🌙" />;
  }

  return (
    <>
    <ScrollView
      contentContainerStyle={{ padding: Spacing.md, paddingBottom: TAB_BAR_CLEARANCE }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={c.accent} />
      }
    >
      {syncing ? (
        <ActivityIndicator pointerEvents="none" size="small" color={c.accent} style={styles.sync} />
      ) : null}
      {body}
    </ScrollView>
    <SymbolChartModal symbol={chartSymbol} visible={chartSymbol != null} onClose={() => setChartSymbol(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", gap: Spacing.sm },
  chip: { flex: 1, borderWidth: 1, borderRadius: Radius.md, paddingVertical: 8, paddingHorizontal: 10 },
  count: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  pickPress: { width: 210, minHeight: 44 },
  pick: { width: 210, minHeight: 44 },
  pickHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  track: { flex: 1, height: 6, borderRadius: 3, overflow: "hidden" },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  filters: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 2 },
  sector: {
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: 1,
    justifyContent: "center",
  },
  sync: {
    position: "absolute",
    top: 10,
    right: 10,
    zIndex: 2,
  },
});
