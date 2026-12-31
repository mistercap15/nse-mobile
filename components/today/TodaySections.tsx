import React from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { Skeleton } from "@/components/ui";
import { WinRateRing } from "@/components/visuals";
import { ACTION_STATE_LABEL, ZONES_FORMING } from "@/lib/actions";
import { pct } from "@/lib/format";
import { paperProgress, paperR, paperWinRatePct } from "@/lib/papertest";
import { paperFraction, type TodayAction, type TodaySetup } from "@/lib/today";
import { Spacing, Type, useColors, useIsDark, useReducedMotion, type AppColors } from "@/lib/theme";
import { manualMcxCall, symbolLabel, type McxStatusView } from "@/lib/mcxModel";

export interface PlaybookRow {
  symbol: string;
  band: string;
  conviction: number | null;
  detail: string;
  winRate?: number | null;
  medianReturn?: number | null;
}

function stateColor(c: AppColors, state: string): string {
  if (state === "ENTER" || state === "IN_TRADE") return c.green;
  if (state === "WATCH" || state === "CONFIRMING") return c.amber;
  if (state === "AVOID") return c.red;
  return c.dim;
}

function bandColor(c: AppColors, band: string): string {
  if (band === "HIGH") return c.green;
  if (band === "GOOD") return c.accent;
  if (band === "FAIR") return c.amber;
  return c.dim;
}

function actionLabel(state: string): string {
  return state in ACTION_STATE_LABEL ? ACTION_STATE_LABEL[state as keyof typeof ACTION_STATE_LABEL] : state;
}

function Module({
  onPress,
  label,
  children,
}: {
  onPress: () => void;
  label: string;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      layout={reduced ? undefined : LinearTransition.duration(320)}
      entering={reduced ? undefined : FadeInDown.duration(320)}
      style={{ marginTop: Spacing.lg }}
    >
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.86 : 1 })}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

export function AutoMcxSection({
  pending,
  status,
  now,
  onPress,
}: {
  pending: boolean;
  status: McxStatusView | null;
  now: number;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Module onPress={onPress} label="MCX trade calls">
      <View style={{ borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <Text style={{ color: c.text, fontSize: 17, fontWeight: "800", flex: 1 }}>MCX trade calls</Text>
          <Text style={{ color: c.accent, fontSize: 11, fontWeight: "800" }}>MANUAL</Text>
        </View>
        {pending ? <Skeleton height={48} /> : status?.connected ? (
          <>
            {status.mode !== "PAPER" ? (
              <Text style={{ color: status.mode === "LIVE" ? c.red : c.amber, fontSize: 12, fontWeight: "700", marginBottom: 8 }}>
                {status.mode === "LIVE" ? "Warning: backend reports LIVE mode" : "Signal engine is OFF"}
              </Text>
            ) : null}
            {status.ideas.map((idea, i) => {
              const call = manualMcxCall(status, idea, now);
              const tint = call.stage === "CONFIRMED" ? c.green : call.stage === "TRACKING" || call.stage === "BREAKEVEN" ? c.accent : c.soft;
              return (
                <View key={idea.symbol} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                  <Text style={{ color: c.text, fontSize: 13, fontWeight: "700", flex: 1 }}>{symbolLabel(idea.symbol)}</Text>
                  <View style={{ alignItems: "flex-end", flex: 1 }}>
                    <Text style={{ color: tint, fontSize: 12, fontWeight: "700", textAlign: "right" }}>{call.label}</Text>
                    {call.side && call.referenceEntry != null ? (
                      <Text style={{ color: c.dim, fontSize: 11, marginTop: 3, ...Type.numeric }}>{call.side} · {call.referenceEntry.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </>
        ) : <Text style={{ color: c.dim, fontSize: 12 }}>Waiting for the MCX signal feed.</Text>}
        <Text style={{ color: c.accent, fontSize: 12, fontWeight: "700", marginTop: 8 }}>View entry levels & alerts →</Text>
      </View>
    </Module>
  );
}

export function ActNowSection({
  forming,
  pending,
  rows,
  onPress,
}: {
  forming: boolean;
  pending: boolean;
  rows: TodayAction[];
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Module onPress={onPress} label="Act now">
      <Text style={{ color: c.dim, fontSize: 10, fontWeight: "800", letterSpacing: 1.2, marginBottom: 4 }}>ACT NOW</Text>
      {pending ? (
        <View style={{ gap: 8 }}>
          <Skeleton height={44} />
          <Skeleton height={44} />
        </View>
      ) : forming ? (
        <Text style={{ color: c.soft, fontSize: 13, marginTop: 8 }}>{ZONES_FORMING}</Text>
      ) : rows.length === 0 ? (
        <Text style={{ color: c.soft, fontSize: 13, marginTop: 8 }}>Nothing to act on right now.</Text>
      ) : (
        rows.map((row) => {
          const long = row.side !== "short";
          return (
            <View
              key={row.symbol}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderBottomColor: c.border,
                gap: 10,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: c.text, fontSize: 15, fontWeight: "800" }}>{row.symbol}</Text>
                <Text style={{ color: long ? c.bullBright : c.bearBright, fontSize: 11, fontWeight: "800", marginTop: 2 }}>
                  {long ? "LONG" : "SHORT"}
                </Text>
              </View>
              <Text style={{ color: stateColor(c, row.state), fontSize: 11, fontWeight: "800", letterSpacing: 0.5 }}>
                {actionLabel(row.state).toUpperCase()}
              </Text>
            </View>
          );
        })
      )}
    </Module>
  );
}

export function SetupsSection({
  pending,
  setups,
  totalNear,
  patternsPending,
  retests,
  onPress,
}: {
  pending: boolean;
  setups: TodaySetup[];
  totalNear: number;
  patternsPending: boolean;
  retests: number | null;
  onPress: () => void;
}) {
  const c = useColors();
  const patternLine = patternsPending
    ? "Checking chart patterns…"
    : retests == null
      ? "Chart patterns are unavailable."
      : retests === 0
        ? "No chart patterns at retest."
        : retests === 1
          ? "1 chart pattern at retest"
          : `${retests} chart patterns at retest`;
  return (
    <Module onPress={onPress} label="Setups near a zone">
      <View style={{ borderRadius: 10, borderWidth: 1, borderColor: c.accentBg, backgroundColor: c.card, padding: Spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text style={{ color: c.accent, fontSize: 10, fontWeight: "800", letterSpacing: 1.2, flex: 1 }}>TRADE TICKET BLUEPRINT</Text>
          <Text style={{ color: c.dim, fontSize: 10, fontWeight: "700", ...Type.numeric }}>{totalNear} near</Text>
        </View>
        {pending ? (
          <Skeleton height={48} style={{ marginTop: 12 }} />
        ) : setups.length === 0 ? (
          <Text style={{ color: c.soft, fontSize: 13, marginTop: 10 }}>No setups sitting on a zone.</Text>
        ) : (
          setups.map((setup) => {
            const where = setup.in_zone ? "In zone" : setup.approaching ? "Approaching" : setup.status_label;
            return (
              <View key={setup.id || setup.symbol} style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.border }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ color: c.text, fontSize: 14, fontWeight: "800" }}>{setup.symbol}</Text>
                  <Text style={{ color: c.accent, fontSize: 11, fontWeight: "700" }}>{setup.zone_type || "ZONE"}</Text>
                </View>
                <View style={{ flexDirection: "row", marginTop: 8 }}>
                  <Rail label="Status" value={setup.status_label} />
                  <View style={{ width: 1, backgroundColor: c.border }} />
                  <Rail label="Place" value={where} />
                  <View style={{ width: 1, backgroundColor: c.border }} />
                  <Rail label="ATR" value={setup.dist_atr == null ? "—" : setup.dist_atr.toFixed(2)} />
                </View>
              </View>
            );
          })
        )}
        <Text style={{ color: c.dim, fontSize: 11, fontWeight: "600", marginTop: 10 }}>{patternLine}</Text>
      </View>
    </Module>
  );
}

function Rail({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, paddingHorizontal: 8 }}>
      <Text style={{ color: c.dim, fontSize: 9, fontWeight: "700", letterSpacing: 0.5 }}>{label.toUpperCase()}</Text>
      <Text style={{ color: c.text, fontSize: 12, fontWeight: "800", marginTop: 2, ...Type.numeric }} numberOfLines={1}>{value}</Text>
    </View>
  );
}

export function PlaybookSection({
  pending,
  regime,
  expiry,
  rows,
  empty,
  monthLabel,
  onPress,
}: {
  pending: boolean;
  regime: string | null;
  expiry: string;
  rows: PlaybookRow[];
  empty: string | null;
  monthLabel: string;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Module onPress={onPress} label="Monthly playbook">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <View style={{ width: 46, height: 46, borderRadius: 8, backgroundColor: c.bullBg, borderWidth: 1, borderColor: c.bullBorder, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: c.bullBright, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 }}>{monthLabel}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.dim, fontSize: 10, fontWeight: "800", letterSpacing: 1.1 }}>SEASONAL RESEARCH</Text>
          <Text style={{ color: c.soft, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
            {regime ?? "Regime unavailable"} · {expiry}
          </Text>
        </View>
      </View>
      {pending ? (
        <Skeleton height={72} />
      ) : rows.length === 0 ? (
        <Text style={{ color: c.soft, fontSize: 13 }}>{empty ?? "No playbook picks this month."}</Text>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {rows.map((row) => (
            <View key={row.symbol} style={{ width: "48%", flexGrow: 1, borderRadius: 8, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <WinRateRing pct={row.winRate ?? row.conviction} color={bandColor(c, row.band)} size={34} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: c.text, fontSize: 13, fontWeight: "800" }} numberOfLines={1}>{row.symbol}</Text>
                  <Text style={{ color: c.dim, fontSize: 10, marginTop: 2 }} numberOfLines={1}>{row.detail}</Text>
                </View>
              </View>
              {row.medianReturn != null ? (
                <Text style={{ color: c.bullBright, fontSize: 12, fontWeight: "800", marginTop: 8, ...Type.numeric }}>{pct(row.medianReturn)}</Text>
              ) : (
                <Text style={{ color: bandColor(c, row.band), fontSize: 11, fontWeight: "800", marginTop: 8 }}>{row.band}</Text>
              )}
            </View>
          ))}
        </View>
      )}
    </Module>
  );
}

export function SessionRecapSection({
  pending,
  summary,
  breadth,
  onPress,
}: {
  pending: boolean;
  summary: string;
  breadth: string | null;
  onPress: () => void;
}) {
  const c = useColors();
  const isDark = useIsDark();
  return (
    <Module onPress={onPress} label="Session recap">
      <View style={{ borderRadius: 10, padding: Spacing.md, backgroundColor: isDark ? "rgba(148,163,184,0.08)" : "rgba(71,85,105,0.06)", borderWidth: 1, borderColor: c.border }}>
        <Text style={{ color: c.dim, fontSize: 10, fontWeight: "800", letterSpacing: 1.2 }}>SESSION DEBRIEF</Text>
        {pending ? (
          <Skeleton height={16} style={{ marginTop: 10 }} />
        ) : (
          <>
            <Text style={{ color: c.text, fontSize: 14, fontWeight: "700", marginTop: 8, lineHeight: 20 }}>{summary}</Text>
            {breadth ? (
              <View style={{ flexDirection: "row", marginTop: 12, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10 }}>
                <Rail label="Breadth" value={breadth} />
              </View>
            ) : null}
          </>
        )}
      </View>
    </Module>
  );
}

export function PaperTestSection({
  pending,
  fills,
  target,
  missing,
  unavailable = false,
  wins,
  losses,
  winRate,
  netR,
  onPress,
}: {
  pending: boolean;
  fills: number | null;
  target: number | null;
  missing: boolean;
  unavailable?: boolean;
  wins?: number | null;
  losses?: number | null;
  winRate?: number | null;
  netR?: number | null;
  onPress: () => void;
}) {
  const c = useColors();
  const fraction = fills != null && target != null ? paperFraction(fills, target) : 0;
  const rate = paperWinRatePct(winRate);
  const line = unavailable
    ? "Paper test is unavailable. Pull to refresh."
    : fills != null && target != null
      ? paperProgress(fills, target)
      : "Paper test has no record yet.";
  const decided = (wins ?? 0) + (losses ?? 0);
  const winShare = decided > 0 ? ((wins ?? 0) / decided) * 100 : 0;
  return (
    <Module onPress={onPress} label="Paper test">
      <View style={{ borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: Spacing.md }}>
        <Text style={{ color: c.dim, fontSize: 10, fontWeight: "800", letterSpacing: 1.2 }}>PERFORMANCE SCORECARD</Text>
        {pending ? (
          <Skeleton height={48} style={{ marginTop: 10 }} />
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10 }}>
            <WinRateRing pct={rate} color={c.bullBright} size={52} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: missing || unavailable ? c.soft : c.text, fontSize: 16, fontWeight: "800", ...Type.numeric }}>
                {netR == null ? line : paperR(netR)}
              </Text>
              <Text style={{ color: c.soft, fontSize: 12, marginTop: 3, ...Type.numeric }}>
                {wins != null && losses != null ? `${wins}W · ${losses}L · ${line}` : line}
              </Text>
            </View>
          </View>
        )}
        <View style={{ height: 5, borderRadius: 2, backgroundColor: c.surface, overflow: "hidden", marginTop: 12, flexDirection: "row" }}>
          <View style={{ width: `${Math.round(winShare || fraction * 100)}%`, backgroundColor: c.bullBright }} />
          <View style={{ flex: 1, backgroundColor: decided ? c.bearBright : c.muted }} />
        </View>
      </View>
    </Module>
  );
}

export function shortlistDetail(winRate: number | null | undefined, median: number | null | undefined): string {
  const wr = typeof winRate === "number" && Number.isFinite(winRate) ? `${Math.round(winRate)}% win` : null;
  const med = typeof median === "number" && Number.isFinite(median) ? pct(median) : null;
  return [wr, med].filter(Boolean).join(" · ") || "Seasonal shortlist";
}
