import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { PAPER_NOTE, isPaperTest } from "@/lib/actions";
import { boardErrorInfo, cachedActions, cachedBoard, cachedFlow, cachedPaperTest, cachedSignals, useActions, useLiveBoard, usePaperTest, useTradeIdeas, useZonesBoard } from "@/lib/board";
import { biasHref } from "@/lib/bias";
import { funnelSummaryLine, shouldShowBoardLoader } from "@/lib/boardGeometry";
import type { SignalFilter } from "@/lib/signals";
import { num, pct } from "@/lib/format";
import { Radius, Spacing, TAB_BAR_CLEARANCE, Type, deltaColor, useColors } from "@/lib/theme";
import { Badge, EmptyState, ErrorState, Loading, SkeletonScreen, TrackSelector, UnderlineTabBar } from "@/components/ui";
import { SwipePager } from "@/components/SwipePager";
import { FlowFunnel } from "./FlowFunnel";
import { publishBoardStatus } from "./LiveHeaderTitle";
import { SymbolChartModal } from "./SymbolChartModal";
import { ActionBoard } from "./ActionBoard";
import { PaperScorecard } from "./PaperScorecard";
import { TradeIdeas } from "./TradeIdeas";

type LiveSegment = "actions" | "ideas" | "paper";

const SEGMENTS: { value: LiveSegment; label: string }[] = [
  { value: "actions", label: "Actions" },
  { value: "ideas", label: "Ideas" },
  { value: "paper", label: "Paper test" },
];

const IDEA_FILTERS: { value: SignalFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "finished", label: "Finished" },
];

function explicitSegment(value: string | string[] | undefined): LiveSegment | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "actions" || raw === "ideas" || raw === "paper") return raw;
  return null;
}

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
  return (
    <View style={styles.chip}>
      <Text style={{ color: c.dim, fontSize: 9, fontWeight: "800", letterSpacing: 0.8 }}>{name}</Text>
      <Text style={{ color: c.text, fontSize: 16, fontWeight: "800", marginTop: 2, ...Type.numeric }} numberOfLines={1}>
        {num(ltp, 2)}
      </Text>
      <Text style={{ color: deltaColor(c, changePct), fontSize: 11, fontWeight: "700", ...Type.numeric }}>
        {pct(changePct, 2)}
      </Text>
    </View>
  );
}

export function LiveBoardScreen() {
  const c = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ segment?: string | string[] }>();
  const [segment, setSegment] = useState<LiveSegment>(() => explicitSegment(params.segment) ?? "actions");
  const [ideaFilter, setIdeaFilter] = useState<SignalFilter>("all");
  const [chartSymbol, setChartSymbol] = useState<string | null>(null);
  const boardEngaged = chartSymbol == null;
  const { board, flow } = useLiveBoard(boardEngaged);
  const actionsQuery = useActions(boardEngaged);
  const zonesQuery = useZonesBoard(boardEngaged);
  const { signals } = useTradeIdeas(boardEngaged);
  const paper = usePaperTest(boardEngaged);
  const openChart = (symbol: string) => {
    setChartSymbol(symbol);
  };

  useEffect(() => {
    const next = explicitSegment(params.segment);
    if (next) setSegment(next);
  }, [params.segment]);

  const snapshot = board.data ?? cachedBoard();
  const flowSnapshot = flow.data ?? cachedFlow();
  const actions = actionsQuery.data ?? cachedActions();
  const ideaPayload = signals.data ?? cachedSignals();
  const scorecard = paper.data === undefined ? cachedPaperTest() : paper.data;

  useEffect(() => {
    publishBoardStatus(snapshot);
  }, [snapshot]);

  const [pulling, setPulling] = useState(false);
  const onRefresh = () => {
    setPulling(true);
    void Promise.all([
      board.refetch(),
      flow.refetch(),
      actionsQuery.refetch(),
      zonesQuery.refetch(),
      signals.refetch(),
      paper.refetch(),
    ]).finally(() => setPulling(false));
  };

  const syncing = !!(snapshot && (board.isFetching || flow.isFetching) && !pulling);
  const universe = flowSnapshot?.funnel.universe ?? snapshot?.counts.universe;
  const shortlist =
    flowSnapshot?.funnel.shortlist ??
    (snapshot ? snapshot.counts.bullish + snapshot.counts.bearish : undefined);

  let actionsBody: React.ReactNode;
  if (shouldShowBoardLoader(snapshot != null, board.isPending)) {
    actionsBody = <SkeletonScreen />;
  } else if (board.isError && !snapshot) {
    const info = boardErrorInfo(board.error);
    actionsBody = info.kind === "empty"
      ? <EmptyState title="Market closed" hint={info.message} emoji="🌙" />
      : <ErrorState message={info.message} onRetry={() => void board.refetch()} />;
  } else if (snapshot) {
    const data = snapshot;
    actionsBody = (
      <View>
        <View style={{ marginTop: Spacing.md }}>
          <FlowFunnel
            universe={universe ?? data.counts.universe}
            shortlist={shortlist ?? data.counts.bullish + data.counts.bearish}
            bullish={data.counts.bullish}
            bearish={data.counts.bearish}
            onShortlist={() => router.push(biasHref("bull") as never)}
            onBull={() => router.push(biasHref("bull") as never)}
            onBear={() => router.push(biasHref("bear") as never)}
          />
        </View>
        {actions?.updated_at ? (
          <Text style={{ color: c.dim, fontSize: 11, fontWeight: "700", marginTop: Spacing.sm }}>
            {`Updated ${actions.updated_at}`}
          </Text>
        ) : null}
        <ActionBoard payload={actions} onOpen={openChart} />
      </View>
    );
  } else {
    actionsBody = <EmptyState title="Market closed" hint="No session to show yet." emoji="🌙" />;
  }

  let ideasBody: React.ReactNode;
  if (!ideaPayload && signals.isPending) {
    ideasBody = <Loading text="Loading trade ideas" />;
  } else if (signals.isError && !ideaPayload) {
    ideasBody = <ErrorState message={boardErrorInfo(signals.error).message} onRetry={() => void signals.refetch()} />;
  } else {
    ideasBody = (
      <View style={{ marginTop: Spacing.md }}>
        {isPaperTest(ideaPayload) ? (
          <View style={{ marginBottom: Spacing.sm }}>
            <Badge text="On test" color={c.amber} small />
            <Text style={{ color: c.soft, fontSize: 12, lineHeight: 16, marginTop: 6 }}>{PAPER_NOTE}</Text>
          </View>
        ) : null}
        <TrackSelector<SignalFilter> value={ideaFilter} onChange={setIdeaFilter} options={IDEA_FILTERS} />
        {ideaPayload?.updated_at ? (
          <Text style={{ color: c.dim, fontSize: 11, fontWeight: "700", marginTop: Spacing.sm }}>
            {`Updated ${ideaPayload.updated_at}`}
          </Text>
        ) : null}
        <TradeIdeas payload={ideaPayload} filter={ideaFilter} onOpen={openChart} />
      </View>
    );
  }

  let paperBody: React.ReactNode;
  if (paper.isPending && scorecard === undefined) {
    paperBody = <Loading text="Loading paper test" />;
  } else if (paper.isError && scorecard == null) {
    paperBody = <ErrorState message={boardErrorInfo(paper.error).message} onRetry={() => void paper.refetch()} />;
  } else if (scorecard) {
    paperBody = <PaperScorecard payload={scorecard} startOpen />;
  } else {
    paperBody = (
      <EmptyState
        emoji="🧪"
        title="No paper test yet"
        hint="The scorecard shows up here once the server publishes a record."
      />
    );
  }

  const segmentIndex = SEGMENTS.findIndex((item) => item.value === segment);
  const page = (body: React.ReactNode) => (
    <ScrollView
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      style={{ flex: 1 }}
      nestedScrollEnabled
      contentContainerStyle={{ paddingHorizontal: Spacing.md, paddingBottom: TAB_BAR_CLEARANCE }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={c.accent} />}
    >
      {body}
    </ScrollView>
  );

  return (
    <>
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.md }}>
        {syncing ? (
          <ActivityIndicator pointerEvents="none" size="small" color={c.accent} style={styles.sync} />
        ) : null}
        {snapshot ? (
          <View style={[styles.chips, { borderBottomColor: c.border }]}>
            <IndexChip name="NIFTY" ltp={snapshot.indices.nifty?.ltp} changePct={snapshot.indices.nifty?.change_pct} />
            <View style={{ width: 1, backgroundColor: c.border, marginVertical: 4 }} />
            <IndexChip
              name="BANKNIFTY"
              ltp={snapshot.indices.banknifty?.ltp}
              changePct={snapshot.indices.banknifty?.change_pct}
            />
          </View>
        ) : null}
        <Text
          numberOfLines={1}
          style={{ color: c.soft, fontSize: 12, fontWeight: "700", marginTop: snapshot ? Spacing.sm : 0 }}
        >
          {funnelSummaryLine({
            universe,
            shortlist,
            bullish: snapshot?.counts.bullish,
            bearish: snapshot?.counts.bearish,
          })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open MCX trade calls"
          onPress={() => router.push("/mcx" as never)}
          style={({ pressed }) => [
            styles.mcxLink,
            { opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Ionicons name="diamond-outline" size={16} color={c.amber} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 13, fontWeight: "800" }}>MCX trade calls</Text>
            <Text style={{ color: c.dim, fontSize: 11, marginTop: 2 }}>Gold Mini · Silver Mini · manual signals</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={c.dim} />
        </Pressable>
        <View style={{ marginTop: Spacing.sm }}>
          <UnderlineTabBar<LiveSegment> value={segment} onChange={setSegment} options={SEGMENTS} />
        </View>
      </View>
      <SwipePager
        index={Math.max(0, segmentIndex)}
        count={SEGMENTS.length}
        onIndex={(next) => setSegment(SEGMENTS[next].value)}
        pages={[page(actionsBody), page(ideasBody), page(paperBody)]}
      />
    </View>
    <SymbolChartModal symbol={chartSymbol} visible={chartSymbol != null} onClose={() => setChartSymbol(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", borderBottomWidth: 1, paddingBottom: 10 },
  mcxLink: {
    marginTop: Spacing.md,
    paddingVertical: 14,
    paddingHorizontal: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  chip: { flex: 1, paddingVertical: 4, paddingHorizontal: 10 },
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
