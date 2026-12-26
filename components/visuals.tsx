import React from "react";
import { Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Polygon, Polyline, Stop, Text as SvgText } from "react-native-svg";
import { Type, useColors, useIsDark } from "@/lib/theme";

/** Circular win-rate progress ring used on rankings and the paper scorecard. */
export function WinRateRing({
  pct,
  color,
  size = 36,
}: {
  pct: number | null | undefined;
  color: string;
  size?: number;
}) {
  const c = useColors();
  const known = pct != null && Number.isFinite(pct);
  const value = known ? Math.max(0, Math.min(100, pct as number)) : 0;
  const r = 14;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - value / 100);
  const label = known ? `${Math.round(value)}%` : "—";
  return (
    <Svg width={size} height={size} viewBox="0 0 36 36" accessibilityLabel={known ? `${Math.round(value)}% win rate` : "Win rate unavailable"}>
      <Circle cx="18" cy="18" r={r} fill="none" stroke={c.surface} strokeWidth="3.2" />
      {known ? (
        <Circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeDasharray={`${circ.toFixed(1)}`}
          strokeDashoffset={offset.toFixed(1)}
          transform="rotate(-90 18 18)"
        />
      ) : null}
      <SvgText
        x="18"
        y="21"
        textAnchor="middle"
        fill={c.text}
        fontSize="9.5"
        fontWeight="800"
      >
        {label}
      </SvgText>
    </Svg>
  );
}

/** Area sparkline. Renders nothing useful unless at least two real points exist. */
export function AreaSparkline({
  values,
  color,
  id,
  width = 68,
  height = 24,
}: {
  values: number[];
  color: string;
  id: string;
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 0.001);
  const coords = values.map((v, i) => ({
    x: (i / Math.max(values.length - 1, 1)) * width,
    y: height - 3 - ((v - min) / span) * (height - 6),
  }));
  const line = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `0,${height} ${line} ${width},${height}`;
  const gid = `sp-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <Stop offset="100%" stopColor={color} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Polygon points={area} fill={`url(#${gid})`} />
      <Polyline fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" points={line} />
    </Svg>
  );
}

function finite(n: number | null | undefined): n is number {
  return n != null && Number.isFinite(n);
}

/** Stop · Entry · Targets proportion bar. Hidden when the plan is incomplete. */
export function RiskRewardBar({
  sl,
  entry,
  t1,
  t2,
  rr,
  side,
}: {
  sl: number | null | undefined;
  entry: number | null | undefined;
  t1: number | null | undefined;
  t2?: number | null;
  rr?: string | null;
  side: "LONG" | "SHORT";
}) {
  const c = useColors();
  if (!finite(sl) || !finite(entry) || !finite(t1)) return null;
  const long = side === "LONG";
  const far = finite(t2) ? t2 : t1;
  const lo = Math.min(sl, entry, t1, far);
  const hi = Math.max(sl, entry, t1, far);
  const span = Math.max(hi - lo, 0.0001);
  const pct = (n: number) => ((n - lo) / span) * 100;
  const slPct = pct(sl);
  const entryPct = pct(entry);
  const t1Pct = pct(t1);
  const riskW = Math.max(8, Math.abs(entryPct - slPct));
  const rewardW = Math.max(8, Math.abs(t1Pct - entryPct));
  const extraW = finite(t2) ? Math.max(6, Math.abs(pct(t2) - t1Pct)) : 0;
  const tone = long ? c.bullBright : c.bearBright;
  const fill = long ? c.bullBg : c.bearBg;
  const border = long ? c.bullBorder : c.bearBorder;

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: c.dim, fontSize: 10.5, fontWeight: "600" }}>Stop · Entry · Targets</Text>
        {rr ? (
          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: fill, borderWidth: 1, borderColor: border }}>
            <Text style={{ color: tone, fontSize: 10, fontWeight: "700", ...Type.numeric }}>{side} · {rr}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ height: 14, justifyContent: "center" }}>
        <View style={{ height: 6, borderRadius: 999, backgroundColor: c.surface, flexDirection: "row", overflow: "hidden", gap: 2 }}>
          <View style={{ width: `${riskW}%`, backgroundColor: c.red, opacity: 0.85 }} />
          <View style={{ width: `${rewardW}%`, backgroundColor: c.green, opacity: 0.65 }} />
          {extraW > 0 ? <View style={{ width: `${extraW}%`, backgroundColor: c.bullBright }} /> : null}
        </View>
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: `${Math.max(4, Math.min(96, entryPct))}%`,
            marginLeft: -5,
            width: 10,
            height: 10,
            borderRadius: 999,
            backgroundColor: c.text,
            borderWidth: 2,
            borderColor: c.card,
          }}
        />
      </View>
      <View style={{ flexDirection: "row" }}>
        <Level label="SL" value={fmt(sl)} color={c.bearBright} />
        <Level label="ENTRY" value={fmt(entry)} color={c.text} strong />
        <Level label="T1" value={fmt(t1)} color={c.bullBright} />
        <Level label="T2" value={finite(t2) ? fmt(t2) : "—"} color={c.bullBright} align="right" strong />
      </View>
    </View>
  );
}

function Level({
  label,
  value,
  color,
  strong,
  align,
}: {
  label: string;
  value: string;
  color: string;
  strong?: boolean;
  align?: "right";
}) {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: align === "right" ? "flex-end" : "flex-start" }}>
      <Text style={{ color: c.dim, fontSize: 9 }}>{label}</Text>
      <Text style={{ color, fontSize: 11, fontWeight: strong ? "800" : "700", ...Type.numeric }}>{value}</Text>
    </View>
  );
}

function fmt(n: number): string {
  return n >= 1000 ? n.toLocaleString("en-IN", { maximumFractionDigits: 1 }) : n.toFixed(n >= 100 ? 1 : 2);
}

/** Demand / supply order-block strip with a glowing live LTP pin. */
export function ObZoneStrip({
  low,
  high,
  ltp,
  side,
}: {
  low: number | null | undefined;
  high: number | null | undefined;
  ltp: number | null | undefined;
  side: "BUY" | "SELL";
}) {
  const c = useColors();
  const isDark = useIsDark();
  if (!finite(low) || !finite(high) || !(high > low)) return null;
  const tone = side === "BUY" ? c.bullBright : c.bearBright;
  const fill = side === "BUY" ? c.bullBg : c.bearBg;
  const pad = (high - low) * 0.45;
  const rangeLo = low - pad;
  const rangeHi = high + pad;
  const span = Math.max(rangeHi - rangeLo, 0.0001);
  const zoneLeft = ((low - rangeLo) / span) * 100;
  const zoneWidth = ((high - low) / span) * 100;
  const pin = finite(ltp) ? Math.max(8, Math.min(92, ((ltp - rangeLo) / span) * 100)) : null;

  return (
    <View style={{ gap: 5 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: c.dim, fontSize: 10.5, ...Type.numeric }}>
          {side === "BUY" ? "Demand" : "Supply"} OB{" "}
          <Text style={{ color: c.soft, fontWeight: "700" }}>{fmt(low)}–{fmt(high)}</Text>
        </Text>
        <Text style={{ color: c.text, fontSize: 10.5, fontWeight: "800", ...Type.numeric }}>
          LTP {finite(ltp) ? fmt(ltp) : "—"}
        </Text>
      </View>
      <View
        style={{
          height: 12,
          borderRadius: 999,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          justifyContent: "center",
        }}
      >
        <View
          style={{
            position: "absolute",
            left: `${zoneLeft}%`,
            width: `${zoneWidth}%`,
            top: 1,
            bottom: 1,
            borderRadius: 999,
            backgroundColor: fill,
            borderWidth: 1,
            borderColor: tone,
          }}
        />
        {pin != null ? (
          <View
            style={{
              position: "absolute",
              left: `${pin}%`,
              marginLeft: -6,
              width: 12,
              height: 12,
              borderRadius: 999,
              backgroundColor: "#FFFFFF",
              borderWidth: 3,
              borderColor: tone,
              shadowColor: tone,
              shadowOpacity: isDark ? 0.7 : 0.35,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 0 },
              elevation: 4,
            }}
          />
        ) : null}
      </View>
    </View>
  );
}

/** Progress toward a trigger. `pct` is 0–100 from real prices only. */
export function TriggerBar({
  pct,
  from,
  to,
}: {
  pct: number;
  from: string;
  to: string;
}) {
  const c = useColors();
  const width = Math.max(0, Math.min(100, pct));
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: c.dim, fontSize: 10, ...Type.numeric }}>{from}</Text>
        <Text style={{ color: c.dim, fontSize: 10, ...Type.numeric }}>{to}</Text>
      </View>
      <View style={{ height: 5, borderRadius: 999, backgroundColor: c.surface, overflow: "hidden" }}>
        <View style={{ width: `${width}%`, height: "100%", borderRadius: 999, backgroundColor: c.amber }} />
      </View>
    </View>
  );
}
