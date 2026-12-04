import React, { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Line, Rect, Text as SvgText } from "react-native-svg";
import { OpenTradingViewButton } from "@/components/OpenTradingViewButton";
import { Badge, Card, ErrorState, KV, Label, Loading, StatCard, StatRow } from "@/components/ui";
import { boardErrorInfo, useBoardSymbol, useSymbolZones, type SymbolZonesPayload } from "@/lib/board";
import { CANDLE_CHART_H, layoutIntradayCandles, oiTagTone, statusLine, vwapBadge } from "@/lib/boardGeometry";
import {
  entryBlurb,
  entryTitle,
  liquidityLabel,
  selectLiquidity,
  selectStructure,
  selectZones,
  zoneIsDim,
} from "@/lib/zones";
import { num, pct } from "@/lib/format";
import { Spacing, Type, deltaColor, hairline, useColors, useIsDark, type AppColors } from "@/lib/theme";

function toneColor(c: AppColors, tag: string | null | undefined): string {
  const tone = oiTagTone(tag);
  if (tone === "up") return c.green;
  if (tone === "down") return c.red;
  return c.dim;
}

function signed(n: number | null | undefined, decimals = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const sign = n > 0 ? "+" : "";
  return `${sign}${num(n, decimals)}`;
}

function Legend({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View
        style={{
          width: 14,
          height: dashed ? 0 : 2,
          borderRadius: 1,
          backgroundColor: dashed ? "transparent" : color,
          borderTopWidth: dashed ? 1.5 : 0,
          borderStyle: "dashed",
          borderColor: color,
        }}
      />
      <Text style={{ color: c.soft, fontSize: 10, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

function CandleChart({
  candles,
  vwap,
  high,
  low,
  zones,
  showAll,
}: {
  candles: { t: string; o: number; h: number; l: number; c: number }[];
  vwap: number | null;
  high: number | null;
  low: number | null;
  zones: SymbolZonesPayload | undefined;
  showAll: boolean;
}) {
  const c = useColors();
  const isDark = useIsDark();
  const [width, setWidth] = useState(0);
  const price = zones?.ltp ?? candles[candles.length - 1]?.c ?? 0;
  const drawnZones = useMemo(
    () => selectZones([...(zones?.order_blocks ?? []), ...(zones?.fvgs ?? [])], price, showAll),
    [price, showAll, zones],
  );
  const drawnLevels = useMemo(
    () => selectLiquidity(zones?.liquidity ?? [], price, showAll),
    [price, showAll, zones],
  );
  const drawnStructure = useMemo(
    () => selectStructure(zones?.structure ?? [], showAll),
    [showAll, zones],
  );
  const extraPrices = useMemo(
    () => [
      ...drawnZones.flatMap((zone) => [zone.top, zone.bottom]),
      ...drawnLevels.map((level) => level.price),
    ],
    [drawnLevels, drawnZones],
  );
  const laid = useMemo(
    () =>
      width > 0
        ? layoutIntradayCandles(candles, width, CANDLE_CHART_H, { vwap, high, low, extraPrices })
        : null,
    [candles, extraPrices, high, low, vwap, width],
  );
  const grid = isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.08)";

  return (
    <View
      onLayout={(e) => {
        const next = Math.round(e.nativeEvent.layout.width);
        setWidth((prev) => (prev === next ? prev : next));
      }}
      style={{
        height: CANDLE_CHART_H,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: hairline(c, isDark),
        backgroundColor: c.surface,
        overflow: "hidden",
      }}
    >
      {laid ? (
        <Svg width={laid.width} height={laid.height}>
          {laid.axis.map((mark) => (
            <Line
              key={mark.text}
              x1={laid.plotLeft}
              x2={laid.plotRight}
              y1={mark.y}
              y2={mark.y}
              stroke={grid}
              strokeWidth={1}
            />
          ))}
          {laid.highY != null ? (
            <Line
              x1={laid.plotLeft}
              x2={laid.plotRight}
              y1={laid.highY}
              y2={laid.highY}
              stroke={c.green}
              strokeWidth={1}
              strokeDasharray="4 4"
              strokeOpacity={0.7}
            />
          ) : null}
          {laid.lowY != null ? (
            <Line
              x1={laid.plotLeft}
              x2={laid.plotRight}
              y1={laid.lowY}
              y2={laid.lowY}
              stroke={c.red}
              strokeWidth={1}
              strokeDasharray="4 4"
              strokeOpacity={0.7}
            />
          ) : null}
          {laid.candles.length
            ? drawnZones.map((zone) => {
                const at = candles.findIndex((cd) => cd.t === zone.t);
                const origin = at >= 0 ? laid.candles[at] : null;
                const x = origin ? origin.x - laid.bodyWidth / 2 : laid.plotLeft;
                const y = laid.yAt(zone.top);
                const h = Math.max(2, laid.yAt(zone.bottom) - y);
                const bull = zone.side !== "bearish";
                const color = bull ? c.green : c.red;
                const fvg = zone.kind === "fvg";
                const dim = zoneIsDim(zone);
                return (
                  <Rect
                    key={zone.id}
                    x={x}
                    y={y}
                    width={Math.max(0, laid.plotRight - x)}
                    height={h}
                    fill={color}
                    fillOpacity={fvg ? (dim ? 0.05 : 0.09) : dim ? 0.06 : 0.16}
                    stroke={color}
                    strokeOpacity={fvg ? 0.45 : 0.3}
                    strokeDasharray={fvg ? "3 3" : undefined}
                    strokeWidth={1}
                  />
                );
              })
            : null}
          {drawnLevels.map((level) => {
            const y = laid.yAt(level.price);
            if (y < laid.plotTop - 4 || y > laid.plotBot + 4) return null;
            const label = liquidityLabel(level.kind);
            return (
              <React.Fragment key={level.id}>
                <Line
                  x1={laid.plotLeft}
                  x2={laid.plotRight}
                  y1={y}
                  y2={y}
                  stroke={c.soft}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                  strokeOpacity={level.swept ? 0.35 : 0.7}
                />
                <SvgText x={laid.plotRight + 4} y={y + 3} fontSize={8} fill={c.dim}>
                  {level.swept ? `${label} swept` : label}
                </SvgText>
              </React.Fragment>
            );
          })}
          {laid.vwapY != null ? (
            <Line
              x1={laid.plotLeft}
              x2={laid.plotRight}
              y1={laid.vwapY}
              y2={laid.vwapY}
              stroke={c.accent}
              strokeWidth={1.4}
            />
          ) : null}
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
          {laid.axis.map((mark) => (
            <SvgText key={`a-${mark.text}`} x={laid.plotRight + 6} y={mark.y + 3} fontSize={10} fill={c.dim}>
              {mark.text}
            </SvgText>
          ))}
          {drawnStructure.map((mark) => {
            const at = candles.findIndex((cd) => cd.t === mark.t);
            if (at < 0) return null;
            const x = laid.candles[at]?.x ?? laid.plotLeft;
            const y = Math.max(laid.plotTop + 8, laid.yAt(mark.price) - 8);
            return (
              <SvgText key={mark.id} x={x} y={y} fontSize={8} fontWeight="700" fill={c.soft} textAnchor="middle">
                {mark.kind}
              </SvgText>
            );
          })}
          {laid.dates.map((d) => (
            <SvgText key={d.label + d.anchor} x={d.x} y={laid.height - 6} fontSize={10} fill={c.dim} textAnchor={d.anchor}>
              {d.label}
            </SvgText>
          ))}
        </Svg>
      ) : null}
    </View>
  );
}

function SetupCard({ entry }: { entry: NonNullable<SymbolZonesPayload["entry"]> }) {
  const c = useColors();
  const sideColor = entry.side === "bearish" ? c.red : c.green;
  return (
    <Card stripe={sideColor} style={{ marginTop: Spacing.md, padding: Spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Text style={{ color: c.text, fontSize: 15, fontWeight: "800" }}>{entryTitle(entry)}</Text>
        <Badge text={entry.side === "bearish" ? "Bearish" : "Bullish"} color={sideColor} small />
      </View>
      <Text style={{ color: c.soft, fontSize: 12, lineHeight: 17, marginTop: 8 }}>
        {`Entry ${num(entry.entry, 2)} · Stop ${num(entry.stop, 2)} · Target ${num(entry.target, 2)} · R:R ${entry.rr.toFixed(1)}`}
      </Text>
      <Text style={{ color: c.dim, fontSize: 12, lineHeight: 17, marginTop: 6 }}>{entryBlurb(entry)}</Text>
    </Card>
  );
}

export function SymbolDetail({ symbol }: { symbol: string }) {
  const c = useColors();
  const { query } = useBoardSymbol(symbol);
  const zonesQuery = useSymbolZones(symbol);
  const zones = zonesQuery.data;
  const [showAll, setShowAll] = useState(false);

  if (query.isPending && !query.data) {
    return <Loading text={`Loading ${symbol}`} />;
  }
  if (query.isError && !query.data) {
    const info = boardErrorInfo(query.error);
    return <ErrorState message={info.message} onRetry={() => void query.refetch()} />;
  }
  const data = query.data;
  if (!data) return <Loading text={`Loading ${symbol}`} />;

  const quote = data.quote;
  const sideColor = data.board_side === "bearish" ? c.red : c.green;
  const vwap = vwapBadge(quote?.vwap_pos);
  const oiPct =
    data.oi_chg != null && data.prev_oi
      ? pct((data.oi_chg / data.prev_oi) * 100, 2)
      : quote?.oi_chg_pct != null
        ? pct(quote.oi_chg_pct, 2)
        : null;

  return (
    <View>
      <Text style={{ color: c.dim, fontSize: 12, fontWeight: "700" }}>{statusLine(data)}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
        {data.sector ? <Badge text={data.sector} color={c.accent} small /> : null}
        {data.board_side ? (
          <Badge
            text={`${data.board_side === "bullish" ? "Bullish" : "Bearish"}${data.board_rank ? ` #${data.board_rank}` : ""}`}
            color={sideColor}
            small
          />
        ) : (
          <Badge text="Off the board" color={c.dim} small />
        )}
        {quote?.oi_tag ? <Badge text={quote.oi_tag} color={toneColor(c, quote.oi_tag)} small /> : null}
        {vwap ? <Badge text={vwap} color={quote?.vwap_pos === "below" ? c.red : c.green} small /> : null}
      </View>

      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10, marginTop: Spacing.md }}>
        <Text style={{ color: c.text, fontSize: 28, fontWeight: "800", ...Type.numeric }}>
          {num(quote?.ltp, 2)}
        </Text>
        <Text style={{ color: deltaColor(c, quote?.change_pct), fontSize: 16, fontWeight: "800", ...Type.numeric }}>
          {pct(quote?.change_pct, 2)}
        </Text>
      </View>
      <Text style={{ color: c.dim, fontSize: 11, marginTop: 2 }}>From the open</Text>

      <View style={{ marginTop: Spacing.md }}>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", marginBottom: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showAll ? "Show nearest zones" : "Show all zones"}
            onPress={() => setShowAll((v) => !v)}
            style={{
              minHeight: 44,
              justifyContent: "center",
              paddingHorizontal: 12,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: c.border,
              backgroundColor: showAll ? c.accent : c.surface,
            }}
          >
            <Text style={{ color: showAll ? c.bg : c.soft, fontSize: 12, fontWeight: "800" }}>
              {showAll ? "Nearest zones" : "All zones"}
            </Text>
          </Pressable>
        </View>
        <CandleChart
          candles={zones?.candles_5m?.length ? zones.candles_5m : data.candles_5m}
          vwap={data.vwap}
          high={data.day_high}
          low={data.day_low}
          zones={zones}
          showAll={showAll}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: Spacing.sm }}>
          <Legend color={c.green} label="Up" />
          <Legend color={c.red} label="Down" />
          <Legend color={c.accent} label={`VWAP ${num(data.vwap, 2)}`} />
          <Legend color={c.green} dashed label={`High ${num(data.day_high, 2)}`} />
          <Legend color={c.red} dashed label={`Low ${num(data.day_low, 2)}`} />
        </View>
      </View>

      {zones?.entry_flag && zones.entry ? <SetupCard entry={zones.entry} /> : null}

      <View style={{ marginTop: Spacing.md }}>
        <StatRow>
          <StatCard label="OI change" value={signed(data.oi_chg, 0)} sub={oiPct ?? undefined} color={toneColor(c, quote?.oi_tag)} />
          <StatCard
            label="Futures premium"
            value={signed(data.fut_premium, 2)}
            sub={data.fut_ltp != null ? `Fut ${num(data.fut_ltp, 2)}` : undefined}
            color={deltaColor(c, data.fut_premium)}
          />
        </StatRow>
      </View>

      <Card style={{ marginTop: Spacing.md, padding: Spacing.md }}>
        <Label>Session</Label>
        <View style={{ marginTop: 6 }}>
          <KV k="Day high" v={num(data.day_high, 2)} />
          <KV k="Day low" v={num(data.day_low, 2)} />
          <KV k="VWAP" v={num(data.vwap, 2)} color={c.accent} />
          <KV k="Open" v={num(data.day_open, 2)} />
          <KV k="Prev close" v={num(data.prev_close, 2)} />
          <KV k="Strength" v={quote?.strength != null ? quote.strength.toFixed(2) : "—"} />
          <KV k="Open interest" v={num(data.oi, 0)} />
          <KV k="Previous OI" v={num(data.prev_oi, 0)} />
        </View>
      </Card>

      <OpenTradingViewButton symbol={data.symbol} interval="5" webUrl={data.tradingview} />
    </View>
  );
}
