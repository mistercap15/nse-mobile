import React, { useMemo, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Line, Rect, Text as SvgText } from "react-native-svg";
import Ionicons from "@expo/vector-icons/Ionicons";
import { OpenTradingViewButton } from "@/components/OpenTradingViewButton";
import { Badge } from "@/components/ui";
import { rupees } from "@/lib/format";
import {
  CHART_HEIGHT,
  buildPatternOverlay,
  layoutPatternChart,
  type LevelLine,
} from "@/lib/patternGeometry";
import { useCandles } from "@/lib/queries";
import { Spacing, hairline, useColors, useIsDark, type AppColors } from "@/lib/theme";
import { patternChartInterval } from "@/lib/tradingview";
import type { PatternHit } from "@/lib/types";

// In-app chart for one pattern. TradingView's public link cannot take the
// drawing, so the lines live here, on the daily candles the scanner used.
// Calendar span covers the scanner's 252-session lookback plus 40 warmup bars.

export const PATTERN_CANDLE_DAYS = 500;

const TV_LIMIT =
  "TradingView's public chart link can't carry drawings. This is the chart with the pattern marked. Open in TradingView is the same symbol on the daily timeframe, unmarked.";

function px(n: number): string {
  return rupees(n, Math.abs(n) >= 1000 ? 1 : 2);
}

function levelColor(c: AppColors, key: LevelLine["key"]): string {
  if (key === "target") return c.green;
  if (key === "invalidation") return c.red;
  return c.amber;
}

function Legend({ color, label }: { color: string; label: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: color }} />
      <Text style={{ color: c.soft, fontSize: 10, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

function ChartPicture({ hit, asof }: { hit: PatternHit; asof: string | null }) {
  const c = useColors();
  const isDark = useIsDark();
  const [width, setWidth] = useState(0);
  const query = useCandles(hit.symbol, PATTERN_CANDLE_DAYS);
  const candles = query.data?.candles;
  const waiting = query.isLoading && !query.data;

  const built = useMemo(() => buildPatternOverlay(hit, candles ?? [], asof), [hit, candles, asof]);

  const laid = useMemo(
    () => (width > 0 && !waiting ? layoutPatternChart(built.overlay, built.bars, width) : null),
    [built, width, waiting],
  );

  return (
    <View>
      <View
        onLayout={(e) => {
          const next = Math.round(e.nativeEvent.layout.width);
          setWidth((prev) => (prev === next ? prev : next));
        }}
        style={{
          height: CHART_HEIGHT,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: hairline(c, isDark),
          backgroundColor: c.surface,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {waiting ? (
          <ActivityIndicator color={c.accent} />
        ) : laid ? (
          <Svg width={laid.width} height={laid.height}>
            {laid.grid.map((g, i) => (
              <Line
                key={`g-${i}`}
                x1={laid.plotLeft}
                x2={laid.plotRight}
                y1={g.y}
                y2={g.y}
                stroke={isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.08)"}
                strokeWidth={1}
              />
            ))}
            {laid.boxes.map((b, i) => (
              <Rect
                key={`box-${i}`}
                x={b.x}
                y={b.y}
                width={b.width}
                height={b.height}
                fill={c.purple}
                fillOpacity={0.14}
                stroke={c.purple}
                strokeWidth={1}
              />
            ))}
            {laid.candles.map((cd, i) => {
              const color = cd.up ? c.green : c.red;
              return (
                <React.Fragment key={`c-${i}`}>
                  <Line x1={cd.x} x2={cd.x} y1={cd.wickTop} y2={cd.wickBot} stroke={color} strokeWidth={1} />
                  <Rect
                    x={cd.x - laid.bodyWidth / 2}
                    y={cd.bodyTop}
                    width={laid.bodyWidth}
                    height={Math.max(1, cd.bodyBot - cd.bodyTop)}
                    fill={color}
                  />
                </React.Fragment>
              );
            })}
            {laid.levels.map((lv) => (
              <Line
                key={lv.key}
                x1={laid.plotLeft}
                x2={laid.plotRight}
                y1={lv.y}
                y2={lv.y}
                stroke={levelColor(c, lv.key)}
                strokeWidth={1.25}
                strokeDasharray="5 4"
              />
            ))}
            {laid.polylines.map((line, i) =>
              line.slice(1).map((pt, j) => (
                <Line
                  key={`p-${i}-${j}`}
                  x1={line[j].x}
                  y1={line[j].y}
                  x2={pt.x}
                  y2={pt.y}
                  stroke={c.accent}
                  strokeWidth={1.75}
                  strokeLinecap="round"
                />
              )),
            )}
            {laid.dots.map((d, i) => (
              <Circle key={`d-${i}`} cx={d.x} cy={d.y} r={3.2} fill={c.surface} stroke={c.accent} strokeWidth={1.75} />
            ))}
            {laid.axis.map((a, i) => (
              <SvgText key={`a-${i}`} x={laid.plotRight + 6} y={a.y + 3} fontSize={10} fill={c.dim}>
                {a.text}
              </SvgText>
            ))}
            {laid.tags.map((t) => (
              <React.Fragment key={`tag-${t.key}`}>
                <Rect
                  x={t.x}
                  y={t.y - t.height / 2}
                  width={t.width}
                  height={t.height}
                  rx={3}
                  fill={levelColor(c, t.key)}
                />
                <SvgText
                  x={t.x + t.width / 2}
                  y={t.y + 3.5}
                  fontSize={10}
                  fontWeight="700"
                  fill={c.bg}
                  textAnchor="middle"
                >
                  {t.text}
                </SvgText>
              </React.Fragment>
            ))}
            {laid.dates.map((d, i) => (
              <SvgText key={`t-${i}`} x={d.x} y={laid.height - 8} fontSize={10} fill={c.dim} textAnchor={d.anchor}>
                {d.label}
              </SvgText>
            ))}
          </Svg>
        ) : null}
      </View>

      {query.isError ? (
        <Text style={{ color: c.amber, fontSize: 11, lineHeight: 16, marginTop: Spacing.sm }}>
          {(query.error as Error).message || "Daily candles didn't load."}
        </Text>
      ) : null}

      {!waiting && built.overlay.levels.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: Spacing.sm }}>
          {built.overlay.polylines.length ? <Legend color={c.accent} label="Pattern" /> : null}
          {built.overlay.boxes.length ? <Legend color={c.purple} label="Flag" /> : null}
          {built.overlay.levels.map((lv) => (
            <Legend key={lv.key} color={levelColor(c, lv.key)} label={`${lv.label} ${px(lv.price)}`} />
          ))}
        </View>
      ) : null}

      {waiting ? null : (
        <Text style={{ color: c.dim, fontSize: 11, lineHeight: 16, marginTop: Spacing.sm }}>{built.overlay.note}</Text>
      )}
      <Text style={{ color: c.dim, fontSize: 11, lineHeight: 16, marginTop: 6 }}>{TV_LIMIT}</Text>
    </View>
  );
}

export function PatternChartModal({
  hit,
  asof,
  visible,
  onClose,
}: {
  hit: PatternHit | null;
  asof: string | null;
  visible: boolean;
  onClose: () => void;
}) {
  const c = useColors();
  const isDark = useIsDark();
  const open = visible && hit != null;

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
        {hit ? (
          <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: Spacing.md, paddingBottom: Spacing.xxl }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: c.text, fontSize: 22, fontWeight: "800", letterSpacing: -0.3 }}>
                  {hit.symbol}
                </Text>
                <Text style={{ color: c.soft, fontSize: 13, fontWeight: "700", marginTop: 2 }}>{hit.pattern}</Text>
                <View style={{ flexDirection: "row", gap: 6, marginTop: Spacing.sm }}>
                  <Badge
                    text={String(hit.direction).toUpperCase()}
                    color={String(hit.direction).toLowerCase() === "short" ? c.red : c.green}
                    small
                  />
                  <Badge text={String(hit.stage).toUpperCase()} color={c.accent} small />
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close chart"
                onPress={onClose}
                hitSlop={8}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: c.surface,
                  borderWidth: 1,
                  borderColor: hairline(c, isDark),
                }}
              >
                <Ionicons name="close" size={18} color={c.soft} />
              </Pressable>
            </View>

            <View style={{ marginTop: Spacing.md }}>
              <ChartPicture hit={hit} asof={asof} />
            </View>

            <OpenTradingViewButton
              symbol={hit.symbol}
              interval={patternChartInterval(hit.timeframe)}
            />

            {hit.notes ? (
              <Text style={{ color: c.soft, fontSize: 12, lineHeight: 17, marginTop: Spacing.md }}>{hit.notes}</Text>
            ) : null}
          </ScrollView>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}
