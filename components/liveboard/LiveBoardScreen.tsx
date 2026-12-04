import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  BOARD_ROW_H,
  FUNNEL_HEIGHT,
  choppyFooter,
  oiTagTone,
  rankShifts,
  shouldShowBoardLoader,
  sparklinePath,
  strengthBarPct,
  vwapBadge,
  type OiTone,
} from "@/lib/boardGeometry";
import { boardErrorInfo, cachedBoard, cachedFlow, cachedZonesBoard, useLiveBoard, useZonesBoard, type BoardRow } from "@/lib/board";
import { zoneChipText } from "@/lib/zones";
import { num, pct } from "@/lib/format";
import {
  Radius,
  Spacing,
  TAB_BAR_CLEARANCE,
  Type,
  deltaColor,
  useColors,
  useIsDark,
  useReducedMotion,
  type AppColors,
} from "@/lib/theme";
import { Badge, Card, EmptyState, ErrorState, FadingScrollRow, Label, Segmented, SkeletonScreen } from "@/components/ui";
import Svg, { Path } from "react-native-svg";
import { FlowFunnel, pauseFunnelNow } from "./FlowFunnel";
import { publishBoardStatus } from "./LiveHeaderTitle";
import { SymbolChartModal } from "./SymbolChartModal";

type Side = "bullish" | "bearish" | "all";

function toneColor(c: AppColors, tone: OiTone): string {
  if (tone === "up") return c.green;
  if (tone === "down") return c.red;
  return c.dim;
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

function Spark({ values, up }: { values: (number | null)[] | undefined; up: boolean }) {
  const c = useColors();
  const d = useMemo(() => sparklinePath(values, 56, 18), [values]);
  if (!d) return <View style={{ width: 56, height: 18 }} />;
  return (
    <Svg width={56} height={18}>
      <Path d={d} stroke={up ? c.green : c.red} strokeWidth={1.3} fill="none" />
    </Svg>
  );
}

function StrengthBar({ strength, color }: { strength: number | null; color: string }) {
  const c = useColors();
  const pctWidth = strengthBarPct(strength);
  return (
    <View style={styles.barRow}>
      <View style={[styles.track, { backgroundColor: c.surface }]}>
        <View style={{ width: `${pctWidth}%`, height: "100%", borderRadius: 3, backgroundColor: color }} />
      </View>
      <Text style={{ color: c.soft, fontSize: 10, fontWeight: "700", width: 42, textAlign: "right", ...Type.numeric }}>
        {strength == null ? "—" : strength.toFixed(2)}
      </Text>
    </View>
  );
}

function PickCard({
  row,
  side,
  onOpen,
  zoneText,
  setup,
}: {
  row: BoardRow;
  side: "bullish" | "bearish";
  onOpen: (symbol: string) => void;
  zoneText?: string | null;
  setup?: boolean;
}) {
  const c = useColors();
  const color = side === "bullish" ? c.green : c.red;
  const tone = oiTagTone(row.oi_tag);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${row.symbol}`}
      onPress={() => onOpen(row.symbol)}
      style={({ pressed }) => [
        styles.pickPress,
        pressed ? { opacity: 0.72, transform: [{ scale: 0.98 }] } : null,
      ]}
    >
    <Card stripe={color} style={styles.pick}>
      <View style={{ padding: Spacing.sm + 2, paddingLeft: Spacing.md }}>
        <View style={styles.pickHead}>
          <Text style={{ color: c.text, fontSize: 15, fontWeight: "800" }} numberOfLines={1}>
            {row.symbol}
          </Text>
          <Text style={{ color, fontSize: 13, fontWeight: "800", ...Type.numeric }}>{pct(row.change_pct, 2)}</Text>
        </View>
        <Text style={{ color: c.dim, fontSize: 10, marginTop: 2 }} numberOfLines={1}>
          {row.sector ?? "—"}
        </Text>
        <View style={{ marginTop: 8 }}>
          <StrengthBar strength={row.strength} color={color} />
        </View>
        <View style={[styles.tags, { marginTop: 8 }]}>
          {row.oi_tag ? <Badge text={row.oi_tag} color={toneColor(c, tone)} small /> : null}
          {zoneText ? <Badge text={zoneText} color={c.accent} small /> : null}
          {setup ? <Badge text="Setup" color={c.amber} small /> : null}
        </View>
      </View>
    </Card>
    </Pressable>
  );
}

function PickStrip({
  title,
  rows,
  side,
  onOpen,
  zoneFor,
}: {
  title: string;
  rows: BoardRow[];
  side: "bullish" | "bearish";
  onOpen: (symbol: string) => void;
  zoneFor: (symbol: string) => { text: string | null; setup: boolean };
}) {
  const c = useColors();
  if (!rows.length) return null;
  return (
    <View style={{ marginTop: Spacing.md }}>
      <Label>{title}</Label>
      <View style={{ height: Spacing.sm }} />
      <FadingScrollRow background={c.bg}>
        <View style={{ flexDirection: "row", gap: 10, paddingRight: 4 }}>
          {rows.slice(0, 3).map((row) => {
            const zone = zoneFor(row.symbol);
            return (
              <PickCard
                key={row.symbol}
                row={row}
                side={side}
                onOpen={onOpen}
                zoneText={zone.text}
                setup={zone.setup}
              />
            );
          })}
        </View>
      </FadingScrollRow>
    </View>
  );
}

function BoardRowCard({
  row,
  shift,
  spark,
  side,
  onOpen,
  zoneText,
  setup,
}: {
  row: BoardRow;
  shift: number;
  spark: (number | null)[] | undefined;
  side: "bullish" | "bearish";
  onOpen: (symbol: string) => void;
  zoneText?: string | null;
  setup?: boolean;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const color = side === "bullish" ? c.green : c.red;
  const upMove = (row.change_pct ?? 0) >= 0;
  const ty = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const prevLtp = useRef(row.ltp);
  const rising = (row.ltp ?? 0) >= (prevLtp.current ?? 0);
  const applied = useRef<number | null>(null);

  if (applied.current !== shift) {
    if (shift !== 0 && !reduced) ty.setValue(shift);
    applied.current = shift;
  }

  useEffect(() => {
    if (!shift || reduced) {
      ty.setValue(0);
      return;
    }
    const anim = Animated.spring(ty, {
      toValue: 0,
      useNativeDriver: true,
      friction: 9,
      tension: 80,
    });
    anim.start();
    return () => anim.stop();
  }, [reduced, shift, ty]);

  useEffect(() => {
    if (prevLtp.current === row.ltp) return;
    prevLtp.current = row.ltp;
    if (reduced) return;
    flash.setValue(0);
    const anim = Animated.sequence([
      Animated.timing(flash, { toValue: 0.32, duration: 90, useNativeDriver: true }),
      Animated.timing(flash, { toValue: 0, duration: 460, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [flash, reduced, row.ltp]);

  const vwap = vwapBadge(row.vwap_pos);
  const tone = oiTagTone(row.oi_tag);

  return (
    <Animated.View style={{ height: BOARD_ROW_H, transform: [{ translateY: ty }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${row.symbol}`}
        onPress={() => onOpen(row.symbol)}
        style={({ pressed }) => ({ height: BOARD_ROW_H - 8, opacity: pressed ? 0.72 : 1 })}
      >
        <Card stripe={color} style={{ flex: 1 }}>
          <View style={{ flex: 1, paddingVertical: 8, paddingRight: 10, paddingLeft: 12 }}>
            <View style={styles.rowTop}>
              <Text style={{ color, width: 18, fontSize: 12, fontWeight: "800", ...Type.numeric }}>
                {row.rank ?? ""}
              </Text>
              <Text style={{ color: c.text, fontSize: 14, fontWeight: "800", flex: 1 }} numberOfLines={1}>
                {row.symbol}
              </Text>
              <Spark values={spark} up={upMove} />
              <Text style={{ color: c.text, fontSize: 13, fontWeight: "800", marginLeft: 8, ...Type.numeric }}>
                {num(row.ltp, 2)}
              </Text>
            </View>
            <View style={[styles.rowTop, { marginTop: 4 }]}>
              <Text style={{ color: c.dim, fontSize: 10, flex: 1 }} numberOfLines={1}>
                {row.sector ?? "—"}
              </Text>
              <Text style={{ color: deltaColor(c, row.change_pct), fontSize: 12, fontWeight: "800", ...Type.numeric }}>
                {pct(row.change_pct, 2)}
              </Text>
            </View>
            <View style={{ marginTop: 6 }}>
              <StrengthBar strength={row.strength} color={color} />
            </View>
            <View style={[styles.tags, { marginTop: 6 }]}>
              {row.oi_tag ? <Badge text={row.oi_tag} color={toneColor(c, tone)} small /> : null}
              {zoneText ? <Badge text={zoneText} color={c.accent} small /> : null}
              {setup ? <Badge text="Setup" color={c.amber} small /> : null}
              {vwap ? (
                <Badge text={vwap} color={row.vwap_pos === "above" ? c.green : row.vwap_pos === "below" ? c.red : c.dim} small />
              ) : null}
            </View>
          </View>
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: rising ? c.green : c.red,
                opacity: flash,
                borderRadius: Radius.lg,
              },
            ]}
          />
        </Card>
      </Pressable>
    </Animated.View>
  );
}

export function LiveBoardScreen() {
  const c = useColors();
  const [chartSymbol, setChartSymbol] = useState<string | null>(null);
  const boardEngaged = chartSymbol == null;
  const { board, flow, polling } = useLiveBoard(boardEngaged);
  const zonesQuery = useZonesBoard(boardEngaged);
  const openChart = (symbol: string) => {
    pauseFunnelNow();
    setChartSymbol(symbol);
  };
  const [side, setSide] = useState<Side>("bullish");
  const [sector, setSector] = useState("All");

  const snapshot = board.data ?? cachedBoard();
  const zonesSnapshot = zonesQuery.data ?? cachedZonesBoard();
  const zoneBySymbol = useMemo(() => {
    const map = new Map<string, { text: string | null; setup: boolean }>();
    for (const row of zonesSnapshot?.symbols ?? []) {
      map.set(row.symbol, { text: zoneChipText(row.nearest_zone), setup: row.entry_flag });
    }
    return map;
  }, [zonesSnapshot]);
  const zoneFor = (symbol: string) => zoneBySymbol.get(symbol) ?? { text: null, setup: false };
  const flowSnapshot = flow.data ?? cachedFlow();

  useEffect(() => {
    publishBoardStatus(snapshot);
  }, [snapshot]);

  const paths = useMemo(() => {
    const map = new Map<string, (number | null)[]>();
    for (const series of flowSnapshot?.series ?? []) map.set(series.s, series.p);
    return map;
  }, [flowSnapshot]);

  const sectors = useMemo(() => {
    const names = new Set<string>();
    for (const row of [...(snapshot?.bullish ?? []), ...(snapshot?.bearish ?? [])]) {
      if (row.sector) names.add(row.sector);
    }
    return ["All", ...Array.from(names).sort((a, b) => a.localeCompare(b))];
  }, [snapshot]);

  const rows = useMemo(() => {
    const data = snapshot;
    if (!data) return [];
    let list: BoardRow[];
    if (side === "bullish") list = data.bullish;
    else if (side === "bearish") list = data.bearish;
    else {
      list = [...data.bullish, ...data.bearish].sort(
        (a, b) => Math.abs(b.strength ?? 0) - Math.abs(a.strength ?? 0),
      );
    }
    if (sector !== "All") list = list.filter((row) => row.sector === sector);
    return list;
  }, [snapshot, sector, side]);

  const orderKey = rows.map((row) => row.symbol).join("|");
  const filterKey = `${side}|${sector}`;
  const prevOrder = useRef<string[]>([]);
  const prevFilter = useRef(filterKey);
  if (prevFilter.current !== filterKey) {
    prevFilter.current = filterKey;
    prevOrder.current = [];
  }
  const shifts = useMemo(() => {
    // filterKey is read so a sector/side change drops the cached offsets even
    // when the symbol string happens to match the previous list.
    void filterKey;
    // prevOrder is updated after commit, so this render still sees the previous ranking.
    return rankShifts(prevOrder.current, orderKey ? orderKey.split("|") : [], BOARD_ROW_H);
  }, [orderKey, filterKey]);
  useEffect(() => {
    prevOrder.current = orderKey ? orderKey.split("|") : [];
  }, [orderKey]);

  const [pulling, setPulling] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const [funnelOnScreen, setFunnelOnScreen] = useState(true);
  const resumeScroll = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pauseMotion = () => {
    if (resumeScroll.current) clearTimeout(resumeScroll.current);
    setScrolling(true);
  };
  const resumeMotion = () => {
    if (resumeScroll.current) clearTimeout(resumeScroll.current);
    resumeScroll.current = setTimeout(() => setScrolling(false), 90);
  };
  useEffect(() => () => {
    if (resumeScroll.current) clearTimeout(resumeScroll.current);
  }, []);
  const onRefresh = () => {
    setPulling(true);
    void Promise.all([board.refetch(), flow.refetch()]).finally(() => setPulling(false));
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
            active={polling && !scrolling && funnelOnScreen && chartSymbol == null}
          />
        </View>

        <PickStrip title="Bullish picks" rows={data.picks.bullish} side="bullish" onOpen={openChart} zoneFor={zoneFor} />
        <PickStrip title="Bearish picks" rows={data.picks.bearish} side="bearish" onOpen={openChart} zoneFor={zoneFor} />

        <View style={{ marginTop: Spacing.lg }}>
          <FadingScrollRow background={c.bg}>
            <View style={styles.filters}>
              <Segmented<Side>
                value={side}
                onChange={setSide}
                options={[
                  { value: "bullish", label: "Bullish" },
                  { value: "bearish", label: "Bearish" },
                  { value: "all", label: "All" },
                ]}
              />
              {sectors.map((name) => {
                const on = name === sector;
                return (
                  <Pressable
                    key={name}
                    onPress={() => setSector(name)}
                    style={[
                      styles.sector,
                      {
                        backgroundColor: on ? c.accent : c.surface,
                        borderColor: on ? c.accent : c.border,
                      },
                    ]}
                  >
                    <Text style={{ color: on ? c.bg : c.soft, fontSize: 12, fontWeight: on ? "800" : "600" }}>
                      {name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </FadingScrollRow>
        </View>

        <View style={{ marginTop: Spacing.md }}>
          {rows.length ? (
            rows.map((row) => (
              <BoardRowCard
                key={row.symbol}
                row={row}
                shift={shifts.get(row.symbol) ?? 0}
                spark={paths.get(row.symbol)}
                side={side === "all" ? ((row.strength ?? 0) >= 0 ? "bullish" : "bearish") : side}
                onOpen={openChart}
                zoneText={zoneFor(row.symbol).text}
                setup={zoneFor(row.symbol).setup}
              />
            ))
          ) : (
            <EmptyState title="Nothing in this filter" hint="Try another sector or side." />
          )}
        </View>

        <Text style={{ color: c.dim, fontSize: 12, fontWeight: "600", textAlign: "center", marginTop: Spacing.md }}>
          {choppyFooter(data.choppy_count)}
        </Text>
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
      scrollEventThrottle={32}
      onScrollBeginDrag={pauseMotion}
      onMomentumScrollBegin={pauseMotion}
      onMomentumScrollEnd={resumeMotion}
      onScrollEndDrag={resumeMotion}
      onScroll={(e) => {
        const on = e.nativeEvent.contentOffset.y < FUNNEL_HEIGHT + 160;
        setFunnelOnScreen((prev) => (prev === on ? prev : on));
      }}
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
