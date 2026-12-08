import React, { useMemo, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import Svg, { Line, Rect, Text as SvgText } from "react-native-svg";
import { OpenTradingViewButton } from "@/components/OpenTradingViewButton";
import { Badge, Card, ErrorState, KV, Label, Loading, StatCard, StatRow } from "@/components/ui";
import { actionForSymbol, normalizeActions, type ActionRow } from "@/lib/actions";
import { boardErrorInfo, cachedActions, useActions, useBoardSignals, useBoardSymbol, useSymbolZones } from "@/lib/board";
import { activeSignal, chartPlan, type ChartPlan, type MarkSignal } from "@/lib/chartMarks";
import { layoutIntradayCandles, oiTagTone, statusLine, vwapBadge } from "@/lib/boardGeometry";
import { spreadLabels, zoneChartHeight } from "@/lib/zones";
import { num, pct } from "@/lib/format";
import { Spacing, Type, deltaColor, hairline, useColors, useIsDark, type AppColors } from "@/lib/theme";

function toneColor(c: AppColors, tag: string | null | undefined): string {
  const tone = oiTagTone(tag);
  if (tone === "up") return c.green;
  if (tone === "down") return c.red;
  return c.dim;
}

function chartIdea(action: ActionRow | null, signal: MarkSignal | null): MarkSignal | null {
  const plan = action?.plan;
  if (!plan || action.state === "WAIT" || action.state === "AVOID") return signal;
  return {
    symbol: action.symbol,
    side: action.side === "short" ? "bearish" : "bullish",
    status: "triggered",
    time: action.updated_at ?? "",
    entry: plan.entry,
    stop: plan.stop,
    target: plan.target,
  };
}

function signed(n: number | null | undefined, decimals = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const sign = n > 0 ? "+" : "";
  return `${sign}${num(n, decimals)}`;
}

function CandleChart({
  candles,
  plan,
}: {
  candles: { t: string; o: number; h: number; l: number; c: number }[];
  plan: ChartPlan;
}) {
  const c = useColors();
  const isDark = useIsDark();
  const screenH = useWindowDimensions().height;
  const chartH = zoneChartHeight(screenH);
  const [width, setWidth] = useState(0);
  const extraPrices = useMemo(() => {
    const prices = plan.bands.flatMap((band) => [band.top, band.bottom]);
    if (plan.entry != null) prices.push(plan.entry);
    if (plan.stop != null) prices.push(plan.stop);
    if (plan.target != null) prices.push(plan.target);
    return prices;
  }, [plan]);
  const laid = useMemo(
    () => (width > 0 ? layoutIntradayCandles(candles, width, chartH, { extraPrices }) : null),
    [candles, chartH, extraPrices, width],
  );
  const labels = useMemo(() => {
    if (!laid) return [];
    const marks: { id: string; y: number; text: string; fill: string }[] = [];
    for (const band of plan.bands) {
      const y = (laid.yAt(band.top) + laid.yAt(band.bottom)) / 2;
      const fill = band.label === "Sell zone" ? c.red : c.green;
      marks.push({ id: band.id, y, text: plan.active ? band.label : `${band.label}  ${band.range}`, fill });
    }
    if (plan.entry != null) marks.push({ id: "entry", y: laid.yAt(plan.entry), text: `Entry ${num(plan.entry, 2)}`, fill: c.accent });
    if (plan.stop != null) marks.push({ id: "stop", y: laid.yAt(plan.stop), text: `Stop ${num(plan.stop, 2)}`, fill: c.red });
    if (plan.target != null) marks.push({ id: "target", y: laid.yAt(plan.target), text: `Target ${num(plan.target, 2)}`, fill: c.green });
    return spreadLabels(
      marks.filter((item) => item.y >= laid.plotTop - 8 && item.y <= laid.plotBot + 8),
      14,
      laid.plotTop + 8,
      laid.plotBot - 6,
    );
  }, [c.accent, c.green, c.red, laid, plan]);
  const grid = isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.08)";

  return (
    <View
      onLayout={(e) => {
        const next = Math.round(e.nativeEvent.layout.width);
        setWidth((prev) => (prev === next ? prev : next));
      }}
      style={{
        height: chartH,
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
          {plan.bands.map((band) => {
            const y = laid.yAt(band.top);
            const bot = laid.yAt(band.bottom);
            const color = band.label === "Sell zone" ? c.red : c.green;
            const width = Math.max(0, laid.plotRight - laid.plotLeft);
            return (
              <React.Fragment key={band.id}>
                <Rect x={laid.plotLeft} y={y} width={width} height={Math.max(2, bot - y)} fill={color} fillOpacity={0.16} />
                <Line x1={laid.plotLeft} x2={laid.plotRight} y1={y} y2={y} stroke={color} strokeWidth={1} />
                <Line x1={laid.plotLeft} x2={laid.plotRight} y1={bot} y2={bot} stroke={color} strokeWidth={1} />
              </React.Fragment>
            );
          })}
          {plan.entry != null ? (
            <Line
              x1={laid.plotLeft}
              x2={laid.plotRight}
              y1={laid.yAt(plan.entry)}
              y2={laid.yAt(plan.entry)}
              stroke={c.accent}
              strokeWidth={1}
            />
          ) : null}
          {plan.stop != null ? (
            <Line
              x1={laid.plotLeft}
              x2={laid.plotRight}
              y1={laid.yAt(plan.stop)}
              y2={laid.yAt(plan.stop)}
              stroke={c.red}
              strokeWidth={1}
              strokeDasharray="4 3"
            />
          ) : null}
          {plan.target != null ? (
            <Line
              x1={laid.plotLeft}
              x2={laid.plotRight}
              y1={laid.yAt(plan.target)}
              y2={laid.yAt(plan.target)}
              stroke={c.green}
              strokeWidth={1}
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
            <SvgText key={`a-${mark.text}`} x={laid.width - 4} y={mark.y + 3} fontSize={9} fill={c.dim} textAnchor="end">
              {mark.text}
            </SvgText>
          ))}
          {labels.map((label) => (
            <SvgText key={label.id} x={laid.plotRight - 6} y={label.y + 3} fontSize={10} fill={label.fill} textAnchor="end">
              {label.text}
            </SvgText>
          ))}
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

export function SymbolDetail({ symbol }: { symbol: string }) {
  const c = useColors();
  const { query } = useBoardSymbol(symbol);
  const zonesQuery = useSymbolZones(symbol);
  const signalsQuery = useBoardSignals(false);
  const actionsQuery = useActions(true);
  const zones = zonesQuery.data;
  const idea = chartIdea(
    actionForSymbol(normalizeActions(actionsQuery.data ?? cachedActions()), symbol),
    activeSignal(signalsQuery.data?.signals, symbol),
  );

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
        <CandleChart
          candles={zones?.candles_5m?.length ? zones.candles_5m : data.candles_5m}
          plan={chartPlan(
            [...(zones?.order_blocks ?? []), ...(zones?.fvgs ?? [])],
            zones?.ltp ?? quote?.ltp ?? data.candles_5m.at(-1)?.c ?? 0,
            idea,
            zones,
          )}
        />
      </View>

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
