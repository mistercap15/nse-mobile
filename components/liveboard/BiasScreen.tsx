import React, { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { EmptyState, ErrorState, SkeletonScreen, UnderlineTabBar } from "@/components/ui";
import { SwipePager } from "@/components/SwipePager";
import { ACTION_STATE_LABEL, normalizeActions } from "@/lib/actions";
import {
  BIAS_SIDES,
  biasRows,
  biasSideFromIndex,
  biasSideIndex,
  biasTabLabel,
  filterBiasRows,
  parseBiasSide,
  type BiasSide,
} from "@/lib/bias";
import {
  boardErrorInfo,
  cachedActions,
  cachedBoard,
  useActions,
  useLiveBoard,
  type BoardRow,
} from "@/lib/board";
import { boardSymbolHref, shouldShowBoardLoader, vwapBadge } from "@/lib/boardGeometry";
import { num, pct } from "@/lib/format";
import { Spacing, Type, deltaColor, useColors } from "@/lib/theme";

function metaLine(row: BoardRow, actionLabel: string | null): string {
  return [row.sector, vwapBadge(row.vwap_pos), row.oi_tag, actionLabel].filter(Boolean).join(" · ");
}

function BiasRow({
  row,
  actionLabel,
  onOpen,
}: {
  row: BoardRow;
  actionLabel: string | null;
  onOpen: (symbol: string) => void;
}) {
  const c = useColors();
  const change = row.change_pct ?? row.day_change_pct;
  const rank = row.rank != null && Number.isFinite(row.rank) ? String(row.rank).padStart(2, "0") : "—";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${row.symbol}`}
      onPress={() => onOpen(row.symbol)}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: Spacing.sm,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: c.border,
        opacity: pressed ? 0.72 : 1,
      })}
    >
      <Text style={{ width: 24, color: c.dim, fontSize: 11, fontWeight: "800", ...Type.numeric }}>{rank}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: "800" }} numberOfLines={1}>
          {row.symbol}
        </Text>
        <Text style={{ color: c.dim, fontSize: 11, marginTop: 3 }} numberOfLines={1}>
          {metaLine(row, actionLabel) || "—"}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={{ color: c.text, fontSize: 15, fontWeight: "800", ...Type.numeric }}>
          {row.ltp == null ? "—" : num(row.ltp, 2)}
        </Text>
        <Text style={{ color: deltaColor(c, change), fontSize: 12, fontWeight: "700", marginTop: 3, ...Type.numeric }}>
          {pct(change, 2)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={14} color={c.dim} />
    </Pressable>
  );
}

function BiasList({
  rows,
  query,
  emptyTitle,
  emptyHint,
  actionLabelFor,
  onOpen,
  refreshing,
  onRefresh,
}: {
  rows: BoardRow[];
  query: string;
  emptyTitle: string;
  emptyHint: string;
  actionLabelFor: (symbol: string) => string | null;
  onOpen: (symbol: string) => void;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const c = useColors();
  const visible = filterBiasRows(rows, query);
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      style={{ flex: 1 }}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingHorizontal: Spacing.md, paddingBottom: Spacing.xxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} />}
    >
      {visible.length ? (
        visible.map((row) => (
          <BiasRow
            key={row.symbol}
            row={row}
            actionLabel={actionLabelFor(row.symbol)}
            onOpen={onOpen}
          />
        ))
      ) : (
        <EmptyState
          title={query.trim() ? "No match" : emptyTitle}
          hint={query.trim() ? `Nothing on this side matches “${query.trim()}”.` : emptyHint}
        />
      )}
    </ScrollView>
  );
}

export function BiasScreen() {
  const c = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ side?: string | string[] }>();
  const [side, setSide] = useState<BiasSide>(() => parseBiasSide(params.side));
  const [query, setQuery] = useState("");
  const [pulling, setPulling] = useState(false);
  const { board } = useLiveBoard(true);
  const actionsQuery = useActions(true);

  useEffect(() => {
    setSide(parseBiasSide(params.side));
  }, [params.side]);

  const snapshot = board.data ?? cachedBoard();
  const actions = actionsQuery.data ?? cachedActions();
  const actionRows = useMemo(() => normalizeActions(actions), [actions]);
  const bullish = biasRows(snapshot, "bull");
  const bearish = biasRows(snapshot, "bear");

  const onRefresh = () => {
    setPulling(true);
    void Promise.all([board.refetch(), actionsQuery.refetch()]).finally(() => setPulling(false));
  };

  const openChart = (symbol: string) => {
    router.push(boardSymbolHref(symbol) as never);
  };

  const actionLabelFor = (symbol: string) => {
    const name = symbol.trim().toUpperCase();
    const action = actionRows.find((row) => row.symbol === name);
    return action ? ACTION_STATE_LABEL[action.state] : null;
  };

  if (shouldShowBoardLoader(snapshot != null, board.isPending)) {
    return <SkeletonScreen />;
  }
  if (board.isError && !snapshot) {
    const info = boardErrorInfo(board.error);
    return info.kind === "empty" ? (
      <EmptyState title="Market closed" hint={info.message} />
    ) : (
      <ErrorState message={info.message} onRetry={() => void board.refetch()} />
    );
  }
  if (!snapshot) {
    return <EmptyState title="Market closed" hint="No session to show yet." />;
  }

  const options = BIAS_SIDES.map((value) => ({
    value,
    label: biasTabLabel(value, value === "bear" ? bearish.length : bullish.length),
  }));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.sm }}>
        <UnderlineTabBar<BiasSide> value={side} onChange={setSide} options={options} />
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            borderBottomWidth: 1.5,
            borderBottomColor: c.borderStrong,
            paddingVertical: 12,
          }}
        >
          <Ionicons name="search" size={15} color={c.dim} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Filter by symbol or sector"
            placeholderTextColor={c.dim}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="search"
            style={{ flex: 1, color: c.text, fontSize: 13, paddingVertical: 2 }}
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityLabel="Clear filter">
              <Ionicons name="close-circle" size={16} color={c.dim} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <SwipePager
        index={biasSideIndex(side)}
        count={BIAS_SIDES.length}
        onIndex={(next) => setSide(biasSideFromIndex(next))}
        pages={[
          <BiasList
            key="bull"
            rows={bullish}
            query={query}
            emptyTitle="No bull names"
            emptyHint="The board has no bullish shortlist right now."
            actionLabelFor={actionLabelFor}
            onOpen={openChart}
            refreshing={pulling}
            onRefresh={onRefresh}
          />,
          <BiasList
            key="bear"
            rows={bearish}
            query={query}
            emptyTitle="No bear names"
            emptyHint="The board has no bearish shortlist right now."
            actionLabelFor={actionLabelFor}
            onOpen={openChart}
            refreshing={pulling}
            onRefresh={onRefresh}
          />,
        ]}
      />
    </View>
  );
}
