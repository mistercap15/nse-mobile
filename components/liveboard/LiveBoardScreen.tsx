import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  BOARD_ROW_H,
  choppyFooter,
  oiTagTone,
  rankShifts,
  sparklinePath,
  strengthBarPct,
  vwapBadge,
  type OiTone,
} from "@/lib/boardGeometry";
import {
  boardErrorInfo,
  clearBoardKey,
  envBoardKey,
  saveBoardKey,
  useLiveBoard,
  type BoardRow,
} from "@/lib/board";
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
import { Badge, Button, Card, EmptyState, ErrorState, FadingScrollRow, Label, Loading, Segmented, SkeletonScreen } from "@/components/ui";
import Svg, { Path } from "react-native-svg";
import { FlowFunnel } from "./FlowFunnel";
import { publishBoardStatus } from "./LiveHeaderTitle";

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

function PickCard({ row, side }: { row: BoardRow; side: "bullish" | "bearish" }) {
  const c = useColors();
  const color = side === "bullish" ? c.green : c.red;
  const tone = oiTagTone(row.oi_tag);
  return (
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
        {row.oi_tag ? (
          <View style={{ marginTop: 8, alignSelf: "flex-start" }}>
            <Badge text={row.oi_tag} color={toneColor(c, tone)} small />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

function PickStrip({ title, rows, side }: { title: string; rows: BoardRow[]; side: "bullish" | "bearish" }) {
  const c = useColors();
  if (!rows.length) return null;
  return (
    <View style={{ marginTop: Spacing.md }}>
      <Label>{title}</Label>
      <View style={{ height: Spacing.sm }} />
      <FadingScrollRow background={c.bg}>
        <View style={{ flexDirection: "row", gap: 10, paddingRight: 4 }}>
          {rows.slice(0, 3).map((row) => (
            <PickCard key={row.symbol} row={row} side={side} />
          ))}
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
}: {
  row: BoardRow;
  shift: number;
  spark: (number | null)[] | undefined;
  side: "bullish" | "bearish";
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const router = useRouter();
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
        accessibilityLabel={`${row.symbol}, rank ${row.rank ?? ""}`}
        onPress={() => router.push(`/board/${row.symbol}` as never)}
        style={{ height: BOARD_ROW_H - 8 }}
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

function KeyGate({ message }: { message?: string | null }) {
  const c = useColors();
  const isDark = useIsDark();
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const onSave = async () => {
    const next = draft.trim();
    if (!next) {
      setLocalError("Enter the board key.");
      return;
    }
    setSaving(true);
    setLocalError(null);
    try {
      await saveBoardKey(next);
      qc.setQueryData(["live-board", "key"], next);
      await qc.invalidateQueries({ queryKey: ["live-board"] });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Couldn't store the key on this device.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ marginTop: Spacing.lg }}>
      <Label>Board key</Label>
      <Text style={{ color: c.soft, fontSize: 13, lineHeight: 18, marginTop: 8 }}>
        Enter the board key once. It stays on this device and is sent only as the X-Board-Key header.
      </Text>
      {message ? (
        <Text style={{ color: c.red, fontSize: 12, fontWeight: "700", marginTop: Spacing.sm }}>{message}</Text>
      ) : null}
      <TextInput
        value={draft}
        onChangeText={setDraft}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Enter board key"
        placeholderTextColor={c.dim}
        accessibilityLabel="Enter board key"
        style={[
          styles.input,
          {
            color: c.text,
            backgroundColor: c.card,
            borderColor: isDark ? "rgba(255,255,255,0.1)" : c.border,
          },
        ]}
      />
      {localError ? (
        <Text style={{ color: c.red, fontSize: 12, marginTop: 6 }}>{localError}</Text>
      ) : null}
      <Button label="Save key" onPress={() => void onSave()} loading={saving} style={{ marginTop: Spacing.md, alignSelf: "flex-start" }} />
    </View>
  );
}

export function LiveBoardScreen() {
  const c = useColors();
  const qc = useQueryClient();
  const { keyQ, key, board, flow, polling } = useLiveBoard();
  const fromEnv = envBoardKey().length > 0;
  const [side, setSide] = useState<Side>("bullish");
  const [sector, setSector] = useState("All");

  useEffect(() => {
    publishBoardStatus(board.data);
  }, [board.data]);

  useEffect(() => {
    if (fromEnv || !key) return;
    if (!board.isError) return;
    if (boardErrorInfo(board.error).kind !== "auth") return;
    let alive = true;
    clearBoardKey().then(() => {
      if (alive) qc.setQueryData(["live-board", "key"], "");
    });
    return () => {
      alive = false;
    };
  }, [board.error, board.isError, fromEnv, key, qc]);

  const paths = useMemo(() => {
    const map = new Map<string, (number | null)[]>();
    for (const series of flow.data?.series ?? []) map.set(series.s, series.p);
    return map;
  }, [flow.data]);

  const sectors = useMemo(() => {
    const names = new Set<string>();
    for (const row of [...(board.data?.bullish ?? []), ...(board.data?.bearish ?? [])]) {
      if (row.sector) names.add(row.sector);
    }
    return ["All", ...Array.from(names).sort((a, b) => a.localeCompare(b))];
  }, [board.data]);

  const rows = useMemo(() => {
    const data = board.data;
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
  }, [board.data, sector, side]);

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

  const refreshing = board.isRefetching || flow.isRefetching;
  const onRefresh = () => {
    void board.refetch();
    void flow.refetch();
  };

  const authMessage =
    board.isError && boardErrorInfo(board.error).kind === "auth" ? boardErrorInfo(board.error).message : null;

  let body: React.ReactNode;
  if (keyQ.isLoading) {
    body = <Loading text="Loading Live Board" />;
  } else if (!key && !fromEnv) {
    body = <KeyGate message={authMessage} />;
  } else if (board.isPending && !board.data) {
    body = <SkeletonScreen />;
  } else if (board.isError && !board.data) {
    const info = boardErrorInfo(board.error);
    if (info.kind === "auth" && !fromEnv) body = <KeyGate message={info.message} />;
    else if (info.kind === "auth") {
      body = <ErrorState message="The configured board key was rejected." onRetry={() => void board.refetch()} />;
    } else if (info.kind === "empty") {
      body = <EmptyState title="Market closed" hint={info.message} emoji="🌙" />;
    } else {
      body = <ErrorState message={info.message} onRetry={() => void board.refetch()} />;
    }
  } else if (board.data) {
    const data = board.data;
    const universe = flow.data?.funnel.universe ?? data.counts.universe;
    const shortlist = flow.data?.funnel.shortlist ?? data.counts.bullish + data.counts.bearish;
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
            series={flow.data?.series ?? []}
            universe={universe}
            shortlist={shortlist}
            bullish={data.bullish.map((row) => row.symbol)}
            bearish={data.bearish.map((row) => row.symbol)}
            active={polling}
          />
        </View>

        <PickStrip title="Bullish picks" rows={data.picks.bullish} side="bullish" />
        <PickStrip title="Bearish picks" rows={data.picks.bearish} side="bearish" />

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
              />
            ))
          ) : (
            <EmptyState title="Nothing in this filter" hint="Try another sector or side." />
          )}
        </View>

        <Text style={{ color: c.dim, fontSize: 12, fontWeight: "600", textAlign: "center", marginTop: Spacing.sm }}>
          {choppyFooter(data.choppy_count)}
        </Text>
        {!fromEnv ? (
          <Pressable
            onPress={() => {
              void clearBoardKey().then(() => qc.setQueryData(["live-board", "key"], ""));
            }}
            style={{ alignSelf: "center", marginTop: Spacing.md, padding: 6 }}
          >
            <Text style={{ color: c.dim, fontSize: 11, fontWeight: "700" }}>Change key</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: Spacing.md, paddingBottom: TAB_BAR_CLEARANCE }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing && !!board.data} onRefresh={onRefresh} tintColor={c.accent} />
      }
    >
      {body}
    </ScrollView>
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
  pick: { width: 210 },
  pickHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  track: { flex: 1, height: 6, borderRadius: 3, overflow: "hidden" },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  filters: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 2 },
  sector: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  input: {
    marginTop: Spacing.md,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
});
